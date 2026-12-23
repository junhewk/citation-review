// What the chat calls: one call for what needs judging, more text on request, recording
// verdicts, writing the copy, and the occasional management action.
import { existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Link } from '../providers/catalog.js';
import type { Job } from '../storage/jobs.js';
import type { Grant } from '../storage/store.js';
import { parseFacts, publicationStatus, type CitationRow, type Facts } from '../verification/audit.js';
import type { ItemInput, Target } from '../verification/judgments.js';
import type { Manuscript } from '../verification/manuscript.js';
import {
  abstractRanges,
  around,
  choose,
  excerpt,
  inAbstract,
  queryWords,
  search,
  unreadable,
  type Stretch,
} from '../verification/passages.js';
import { oralScience } from '../verification/style.js';
import { ensure, Fault, json, now, refusal } from './common.js';
import { compactObject, targetOf, type Engine } from './engine.js';
import { outputFolder, projectInput, projectPath } from './project.js';

// Hosts give a tool call about a minute; longer work is reported and resumed.
const WAIT = 45_000;
// Characters of claims and passages in one reply.
const REPLY = 9_000;

async function settle(engine: Engine, jobId: string, deadline: number, signal?: AbortSignal) {
  for (;;) {
    const job = engine.jobs.get(jobId);
    if (job.state !== 'queued' && job.state !== 'running') return job;
    if (Date.now() >= deadline || signal?.aborted) return null;
    engine.jobs.kick();
    await sleep(40);
  }
}

const refusedIn = (job: Job) => (JSON.parse(job.summary) as { blocked?: string[] }).blocked ?? [];

/** Said only when the system kept a PDF folder or file from being read. */
function blocked(places: string[]) {
  if (!places.length) return {};
  const named = places.slice(0, 3).map((place) => place || 'the project folder');
  const more = places.length > 3 ? ` and ${places.length - 3} more` : '';
  return { blocked: refusal(named.join(', ') + more) };
}

function working(engine: Engine, jobId: string, state: 'indexing' | 'checking') {
  const status = engine.jobs.status(jobId);
  const summary = status.summary as { checked_markers?: number; total_markers?: number };
  return {
    state,
    done: state === 'indexing' ? status.progress.processed : (summary.checked_markers ?? 0),
    total:
      state === 'indexing'
        ? status.progress.processed + status.progress.remaining
        : (summary.total_markers ?? 0),
    next: 'Call review again.',
  };
}

function recordedRun(engine: Engine, run: string) {
  const row = engine.store.one<{ audit_id: string }>('SELECT audit_id FROM snapshots WHERE run=?', run);
  ensure(row, 'run_unknown', 'Call review again.');
  const audit = engine.audits.audit(row.audit_id);
  ensure(
    engine.audits.project(audit.project_id).current_audit === audit.id,
    'run_superseded',
    'Call review again.'
  );
  return audit;
}

/** The review a run stands for, while nothing it rests on is known to have changed. */
export function runAudit(engine: Engine, run: string, despite: string[] = []) {
  const audit = recordedRun(engine, run);
  // The reason it expired is the error, so the agent knows what changed.
  ensure(!audit.reason || despite.includes(audit.reason), audit.reason ?? 'run_expired', 'Call review again.');
  return audit;
}

// Choosing an edition or a PDF expires a run; further choices before the next review still count.
const choices = ['edition_selection_changed', 'pdf_link_changed'];

const numbered = (engine: Engine, auditId: string) =>
  new Map(engine.audits.citations(auditId).map((row) => [row.ordinal, row]));

function citation(engine: Engine, run: string, c: number, despite: string[] = []) {
  const row = numbered(engine, runAudit(engine, run, despite).id).get(c);
  ensure(row, 'unknown_citation', `c${c}: use a c from this review.`);
  return row;
}

/** Pages and abstract extent of each linked edition, read once per call. */
function reader(engine: Engine) {
  const cache = new Map<string, ReturnType<typeof load>>();
  const load = (link: Link) => {
    const pages = engine.judgments.pages(link);
    return { pages, ranges: abstractRanges(pages) };
  };
  return (link: Link) => {
    const id = [link.hash, link.first_page, link.last_page].join(':');
    if (!cache.has(id)) cache.set(id, load(link));
    return cache.get(id)!;
  };
}

type Passage = [id: number, page: number, text: string, section?: 'abstract'];

/** Claims citing one paper often rest on one sentence. A reply carries it once. */
function repeats() {
  const first = new Map<string, number>();
  return (paper: string, passages: Passage[]) =>
    passages.map(([id, page, text, ...section]): Passage => {
      const key = [paper, page, text].join('\n');
      const earlier = first.get(key);
      if (earlier === undefined) first.set(key, id);
      const sent = earlier === undefined || earlier === id || text.length <= 40 ? text : `same as passage ${earlier}`;
      return [id, page, sent, ...section];
    });
}

/** [passage id, physical page, text, 'abstract'?] */
function issued(engine: Engine, target: Target, found: Stretch[], text: ReturnType<ReturnType<typeof reader>>) {
  const seen = new Set<number>();
  return found.flatMap((at): Passage[] => {
    const page = text.pages.find((item) => item.page === at.page)!;
    const abstract = inAbstract(text.ranges, at);
    const id = engine.judgments.issue(target, page, at, abstract);
    if (seen.has(id)) return [];
    seen.add(id);
    return [abstract ? [id, at.page, at.text, 'abstract'] : [id, at.page, at.text]];
  });
}

async function selectStyle(engine: Engine, projectId: string, style?: string, labRules?: string) {
  const current = engine.audits.project(projectId).current_style;
  const known = current ? engine.audits.style(current) : null;
  const preset = (jos: boolean) => ({
    preset: jos ? ('journal_of_oral_science_2026_06' as const) : ('numbered' as const),
  });
  // Without a new choice the current one is prepared again, so edits to its file apply.
  const selection =
    style === 'jos' || style === 'numbered'
      ? preset(style === 'jos')
      : style
        ? { grantId: await projectInput(engine, 'style', style) }
        : known?.row.grant_id
          ? { grantId: known.row.grant_id }
          : preset(known?.rules.journal === oralScience.journal);
  await engine.prepareStyle({
    ...selection,
    labRulesId: labRules ? await projectInput(engine, 'style', labRules) : undefined,
    projectId,
  });
}

// What became of a check's result: 'shown' once a reply carried it, 'recheck' once an export
// could not confirm what it had found.
const resultKey = (auditId: string) => 'result:' + auditId;

/** The current review, if nothing it depends on changed and no lookup still has to be retried.
 *  Only a result that has been shown is retried, so that slow lookups cannot restart a check
 *  for ever. A further page retries nothing, so that its run stays the one being judged. */
function reusable(engine: Engine, projectId: string, external: boolean, paging: boolean) {
  const project = engine.audits.project(projectId);
  if (!project.current_audit) return null;
  const audit = engine.audits.audit(project.current_audit);
  const snapshot = engine.audits.snapshot(audit.id);
  if (
    !snapshot ||
    audit.reason ||
    !['needs_review', 'approved', 'exported'].includes(audit.state) ||
    audit.revision_id !== project.current_revision ||
    audit.style_id !== project.current_style ||
    snapshot.digest !== engine.audits.inputDigest(audit.revision_id, audit.style_id, external)
  )
    return null;
  const seen = engine.store.one<{ value: string }>('SELECT value FROM settings WHERE key=?', resultKey(audit.id));
  if (!seen || !external || paging) return audit;
  const retry =
    seen.value === json('recheck') ||
    engine.audits.citations(audit.id).some((row) => {
      const facts = parseFacts(row);
      const status = publicationStatus(facts.lookup);
      return (
        facts.ref &&
        !['local', 'note'].includes(facts.ref.type) &&
        (!facts.versions.length ||
          status === 'lookup_failed' ||
          status === 'unconfirmed' ||
          (facts.issue === 'reference_unconfirmed' && status !== 'unchecked'))
      );
    });
  return retry ? null : audit;
}

/** Markdown and text files are reference notes; the others are exchange files. */
async function importFile(engine: Engine, path: string) {
  const role = /\.(md|txt)$/iu.test(path) ? 'note' : 'references';
  return engine.importReferences(await projectInput(engine, role, path));
}

export type ReviewInput = {
  manuscript: string;
  pdf_dir?: string;
  references?: string[];
  style?: string;
  lab_rules?: string;
  from?: number;
};

export async function review(engine: Engine, input: ReviewInput, signal?: AbortSignal, wait = WAIT) {
  const deadline = Date.now() + wait;
  const manuscript = await projectInput(engine, 'manuscript', input.manuscript);
  // Folders chosen before stay the scope. The whole project is only the default when none is left.
  const chosen = engine.index.roots().some((root) => existsSync(engine.store.grant(root.id, 'library').path));
  if (input.pdf_dir !== undefined || !chosen)
    engine.index.register(await projectInput(engine, 'library', input.pdf_dir ?? '.'), true);
  for (const path of input.references ?? []) await importFile(engine, path);
  const unreadableFiles = await engine.refreshImports();
  // Only new or changed PDFs are read again.
  const refused: string[] = [];
  for (const root of engine.index.roots()) {
    const jobId = engine.index.refresh(root.id);
    const job = await settle(engine, jobId, deadline, signal);
    if (!job) return working(engine, jobId, 'indexing');
    refused.push(...refusedIn(job));
  }
  const scanned = await engine.scanManuscript(manuscript);
  await selectStyle(engine, scanned.project_id, input.style, input.lab_rules);
  const external = engine.policy().externalMetadata;
  let audit = reusable(engine, scanned.project_id, external, (input.from ?? 1) > 1);
  if (!audit) {
    const started = engine.audits.start(scanned.project_id, { external });
    const job: Job | null = await settle(engine, started.job_id, deadline, signal);
    if (!job) return working(engine, started.job_id, 'checking');
    if (job.state !== 'complete') {
      const problem = job.error
        ? (JSON.parse(job.error) as { code: string; recovery: string })
        : { code: 'review_interrupted', recovery: 'Call review again.' };
      throw new Fault(problem.code, problem.recovery);
    }
    audit = engine.audits.audit(started.audit_id);
  }
  const reply = {
    ...blocked(refused),
    ...(unreadableFiles.length && { unreadable_references: unreadableFiles }),
    ...summarize(engine, audit.id, input.from),
  };
  engine.store.run('INSERT OR IGNORE INTO settings VALUES (?,?)', resultKey(audit.id), json('shown'));
  return reply;
}

/** An edition worth naming, such as a preprint. */
function editions(engine: Engine, versionId: string) {
  const { edition } = engine.catalog.version(versionId);
  return ['unknown', 'published'].includes(edition) ? [] : [edition];
}

/** What tells candidates apart: edition, its own notices and whether a PDF is linked. */
function candidate(engine: Engine, versionId: string) {
  const { edition } = engine.catalog.version(versionId);
  return [
    ...(edition === 'unknown' ? [] : [edition]),
    ...new Set(engine.catalog.events(versionId).map((event) => event.kind)),
    engine.catalog.activeLinks(versionId).length ? 'pdf' : 'no_pdf',
  ];
}

/** A reference that cannot be judged: why, and what could settle it. */
function unresolved(engine: Engine, row: CitationRow, facts: Facts) {
  const issue = facts.issue ?? facts.availability;
  // Edition, retraction and correction notices are never dropped, whatever else is wrong.
  // Where several editions compete, each notice is listed with its own candidate.
  const reason = [
    issue,
    ...(issue === 'ambiguous_reference' ? [] : facts.publication),
    ...(row.version_id ? editions(engine, row.version_id) : []),
  ].join(' ');
  const name = row.version_id
    ? engine.referenceLabel(row.version_id)
    : facts.ref
      ? facts.ref.type + ':' + facts.ref.value
      : null;
  const choices =
    issue === 'ambiguous_reference'
      ? facts.versions.map((id) => [id, engine.referenceLabel(id), ...candidate(engine, id)])
      : facts.availability === 'ambiguous_pdf' && row.version_id
        ? engine.catalog
            .activeLinks(row.version_id)
            .map((link) => engine.pdfPath(link.hash) + ' p' + link.first_page + '-' + link.last_page)
        : undefined;
  return choices ? [row.ordinal, reason, name, choices] : [row.ordinal, reason, name];
}

/** The claim a row cites, with the markers removed. */
function claimOf(document: Manuscript, row: CitationRow) {
  const marker = document.markers[row.marker_index]!;
  const basis = marker.basis?.[row.claim_index];
  return { basis, claim: basis?.claim ?? marker.claims[row.claim_index]! };
}

/** [label, project-relative PDF (with its page range when partial), notices?] */
function referenceEntry(engine: Engine, target: Target, facts: Facts) {
  const { link } = target;
  const count = engine.store.one<{ page_count: number }>('SELECT page_count FROM blobs WHERE hash=?', link.hash);
  let pdf = engine.pdfPath(link.hash) ?? '';
  if (count && (link.first_page > 1 || link.last_page < count.page_count))
    pdf += ' p' + link.first_page + '-' + link.last_page;
  const notices = [...facts.publication, ...editions(engine, target.version_id)];
  const label = engine.referenceLabel(target.version_id, 40);
  return notices.length ? [label, pdf, notices] : [label, pdf];
}

export function summarize(engine: Engine, auditId: string, from = 1) {
  return engine.store.tx(() => {
    const audit = engine.audits.audit(auditId);
    const snapshot = engine.audits.snapshot(auditId)!;
    const document: Manuscript = engine.audits.revision(audit.revision_id).result;
    const rows = engine.audits.citations(auditId);
    const read = reader(engine);
    const repeat = repeats();
    const refs: unknown[] = [];
    const listed = new Map<string, number>();
    const items: object[] = [];
    const missing: unknown[] = [];
    const flagged: unknown[] = [];
    let kept = 0;
    let open = 0;
    let size = 0;
    let next: number | undefined;
    for (const row of rows) {
      const facts = parseFacts(row);
      if (engine.judgments.latest(row.id)) {
        kept++;
        // A kept judgment does not hide that the paper was corrected or is only a preprint.
        const notices = new Set([
          ...(facts.issue ? [facts.issue] : []),
          ...facts.publication,
          ...(row.version_id ? editions(engine, row.version_id) : []),
        ]);
        if (notices.size) flagged.push([row.ordinal, ...notices]);
        continue;
      }
      const target = targetOf(row);
      if (!target) {
        if (facts.availability !== 'bibliography_only') missing.push(unresolved(engine, row, facts));
        continue;
      }
      open++;
      if (row.ordinal < from || next) continue;
      const { basis, claim } = claimOf(document, row);
      const text = read(target.link);
      const entry = [target.version_id, target.link.hash, target.link.first_page].join(':');
      const item = compactObject({
        c: row.ordinal,
        r: listed.get(entry) ?? refs.length,
        // A clause is judged with its whole sentence, and marked in it.
        claim: basis?.sentence ?? claim,
        part: basis?.sentence ? claim.replace(/[.!?。]+$/u, '') : basis?.part,
        before: basis?.before,
        after: basis?.after,
        p: issued(engine, target, choose(claim, text.pages), text),
        note: text.pages.every(unreadable) ? 'no_text_layer' : (facts.issue ?? undefined),
      });
      const cost = json(item).length;
      if (items.length && size + cost > REPLY) {
        next = row.ordinal;
        continue;
      }
      if (!listed.has(entry)) {
        listed.set(entry, refs.length);
        refs.push(referenceEntry(engine, target, facts));
      }
      items.push({ ...item, p: repeat(target.link.hash, item.p) });
      size += cost;
    }
    const notRechecked = new Set(
      rows.flatMap((row) => {
        const { ref, lookup } = parseFacts(row);
        const failed = ['lookup_failed', 'unconfirmed'].includes(publicationStatus(lookup));
        return ref && row.version_id && failed ? [ref.type + ':' + ref.value] : [];
      })
    );
    return compactObject({
      run: snapshot.run,
      rev: snapshot.generation,
      total: rows.length,
      kept: kept || undefined,
      open,
      lookups: engine.policy().externalMetadata ? undefined : 'off',
      refs: refs.length ? refs : undefined,
      items,
      unresolved: missing.length ? missing : undefined,
      flagged: flagged.length ? flagged : undefined,
      publication_not_rechecked: notRechecked.size ? [...notRechecked] : undefined,
      next,
      note: rows.length ? undefined : 'No citations found. Cite inline as [DOI ...] or [PMID ...].',
    });
  });
}

export type EvidenceInput = {
  run: string;
  items: { c: number; q?: string[]; page?: number; start?: number; around?: number }[];
};

export function evidence(engine: Engine, input: EvidenceInput) {
  const audit = runAudit(engine, input.run);
  const rows = numbered(engine, audit.id);
  const read = reader(engine);
  const document: Manuscript = engine.audits.revision(audit.revision_id).result;
  const repeat = repeats();
  return engine.store.tx(() => ({
    results: input.items.map((item) => {
      const row = rows.get(item.c);
      ensure(row, 'unknown_citation', `c${item.c}: use a c from this review.`);
      const target = targetOf(row);
      ensure(target, 'no_pdf', `c${item.c} has no linked PDF.`);
      const text = read(target.link);
      const found: Stretch[] = [];
      let searched: number | undefined;
      let next: number | undefined;
      let blind: number[] = [];
      if (item.around !== undefined) {
        const passage = engine.judgments.cited(item.around, row.id);
        ensure(passage && passage.citation_id === row.id, 'foreign_passage', `c${item.c}: unknown passage.`);
        const page = text.pages.find((value) => value.page === passage.page);
        if (page && passage.lo !== null) found.push(...around(page, passage.lo, passage.hi!));
      }
      if (item.page !== undefined) {
        const page = text.pages.find((value) => value.page === item.page);
        ensure(
          page,
          'invalid_page',
          `c${item.c}: use a physical page from ${target.link.first_page} to ${target.link.last_page}.`
        );
        const read = excerpt(page, item.start ?? 0, text.ranges);
        if (read) {
          found.push(...read.parts);
          next = read.next;
        } else if (!item.start) blind.push(page.page);
      }
      if (item.q?.length) {
        // Words the search drops, or the paper's text cannot hold, would make "not found" empty.
        const hangul = /\p{Script=Hangul}/u;
        const korean = text.pages.every(unreadable) || text.pages.some((page) => hangul.test(page.raw));
        ensure(
          item.q.some((query) => queryWords(query).some((word) => korean || !hangul.test(word))),
          'invalid_query',
          `c${item.c}: give words to search for, in the paper's language.`
        );
        const hits = search(item.q, text.pages);
        found.push(...hits);
        blind = [...new Set([...blind, ...text.pages.filter(unreadable).map((page) => page.page)])];
        engine.store.run(
          "INSERT INTO searches_v2(citation_id,version_id,blob_hash,at,origin,scope) VALUES (?,?,?,?,'server_index',?)",
          row.id,
          target.version_id,
          target.link.hash,
          now(),
          json({
            q: item.q,
            pages: [target.link.first_page, target.link.last_page],
            hits: hits.length,
            no_text: blind,
          })
        );
        searched = engine.store.one<{ id: number }>('SELECT last_insert_rowid() id')!.id;
      }
      const bare = item.around === undefined && item.page === undefined && !item.q?.length;
      let passages = issued(engine, target, found, text);
      let seen: unknown[] | undefined;
      // A search often finds the sentence that came with the claim. Its id is enough.
      if (item.q?.length && item.page === undefined && item.around === undefined) {
        const had = new Set(
          issued(engine, target, choose(claimOf(document, row).claim, text.pages), text).map(([id]) => id)
        );
        const repeated = passages.filter(([id]) => had.has(id));
        if (repeated.length) seen = repeated.map(([id]) => id);
        passages = passages.filter(([id]) => !had.has(id));
      }
      return compactObject({
        c: item.c,
        search: searched,
        p: repeat(target.link.hash, passages),
        seen,
        next,
        no_text: blind.length ? blind : undefined,
        pdf: bare || blind.length ? (engine.pdfPath(target.link.hash) ?? undefined) : undefined,
        pages: bare ? [target.link.first_page, target.link.last_page] : undefined,
      });
    }),
  }));
}

export async function record(engine: Engine, input: { run: string; rev: number; items: ItemInput[] }) {
  const audit = runAudit(engine, input.run);
  const rows = engine.audits.citations(audit.id);
  const judgeable = new Map(rows.map((row) => [row.ordinal, row]));
  const targets = new Map(
    rows.flatMap((row) => {
      const target = targetOf(row);
      return target ? [[row.ordinal, target] as const] : [];
    })
  );
  await engine.checkJudging(
    audit,
    input.items.flatMap((item) => targets.get(item.c) ?? [])
  );
  try {
    return engine.store.tx(() => {
      // Still the same manuscript and rules, editions, notices and PDFs as were reviewed.
      const project = engine.audits.project(runAudit(engine, input.run).project_id);
      ensure(
        project.current_revision === audit.revision_id && project.current_style === audit.style_id,
        'run_superseded',
        'Call review again.'
      );
      engine.audits.assertRecordedIdentity(audit);
      const { generation } = engine.audits.snapshot(audit.id)!;
      const result = engine.judgments.record(targets, judgeable, input.rev, input.items, generation);
      if (result.saved)
        engine.store.run('UPDATE snapshots SET generation=? WHERE audit_id=?', result.generation, audit.id);
      return compactObject({
        rev: result.generation,
        saved: result.saved,
        open: [...targets.values()].filter((target) => !engine.judgments.latest(target.id)).length,
        unverified: result.unverified.length ? result.unverified : undefined,
      });
    });
  } catch (error) {
    const changed = ['reference_identity_changed', 'publication_status_changed', 'pdf_link_changed'];
    if (error instanceof Fault && changed.includes(error.code))
      engine.store.tx(() => engine.audits.expire(audit.id, error.code));
    throw error;
  }
}

export async function exportRun(
  engine: Engine,
  input: { run: string; rev: number; folder?: string; formats?: ('manuscript' | 'ris' | 'bib')[] }
) {
  const audit = runAudit(engine, input.run);
  ensure(
    engine.audits.snapshot(audit.id)!.generation === input.rev,
    'stale_revision',
    'Use the rev from your last review or record.'
  );
  const summary = await engine.export(
    audit.id,
    await outputFolder(engine, input.folder ?? 'output'),
    input.formats ?? ['manuscript', 'ris'],
    input.rev
  );
  // The next review looks these up again instead of repeating what could not be confirmed.
  if ('publication_not_rechecked' in summary) engine.store.set(resultKey(audit.id), 'recheck');
  return summary;
}

export const actions = [
  'status',
  'history',
  'add',
  'refresh',
  'forget',
  'job',
  'lookups',
  'search',
  'resolve',
  'download',
  'relay',
  'identify',
  'doctor',
  'service',
] as const;
export type ManageInput = {
  action: (typeof actions)[number];
  run?: string;
  path?: string;
  query?: string;
  c?: number;
  value?: string;
  message?: string;
};

export function need(input: ManageInput, ...fields: (keyof ManageInput)[]) {
  for (const field of fields)
    ensure(input[field] !== undefined, 'missing_field', `action ${input.action} needs ${field}.`);
}

function latestProject(engine: Engine, run?: string) {
  if (run) return engine.audits.project(recordedRun(engine, run).project_id);
  const row = engine.store.one<{ id: string }>(
    'SELECT p.id FROM projects p LEFT JOIN audits a ON a.id=p.current_audit ORDER BY a.updated DESC, p.created DESC LIMIT 1'
  );
  return row ? engine.audits.project(row.id) : null;
}

const libraries = (engine: Engine) =>
  engine.index
    .roots()
    .map((root) => [engine.relativePath(engine.store.grant(root.id, 'library').path), root.status]);

function status(engine: Engine, run?: string) {
  const project = latestProject(engine, run);
  const audit = project?.current_audit ? engine.audits.audit(project.current_audit) : null;
  const snapshot = audit ? engine.audits.snapshot(audit.id) : undefined;
  const rows = audit ? engine.audits.citations(audit.id) : [];
  const jobs = engine.store.all<{ kind: string; state: string }>(
    "SELECT kind,state FROM jobs WHERE state IN ('queued','running','paused','failed') ORDER BY created DESC LIMIT 5"
  );
  return compactObject({
    lookups: engine.policy().externalMetadata ? 'on' : 'off',
    offline: engine.offlineOnly() || undefined,
    libraries: libraries(engine),
    jobs: jobs.length ? jobs.map((job) => job.kind + ':' + job.state) : undefined,
    manuscript: audit
      ? engine.relativePath(engine.store.grant(engine.audits.revision(audit.revision_id).row.grant_id).path)
      : undefined,
    run: snapshot?.run,
    rev: snapshot?.generation,
    total: audit ? rows.length : undefined,
    judged: audit ? rows.filter((row) => engine.judgments.latest(row.id)).length : undefined,
    open: audit
      ? rows.filter((row) => targetOf(row) && !engine.judgments.latest(row.id)).length
      : undefined,
    changed: audit?.reason ?? undefined,
  });
}

/** Choose between candidate editions, or say which PDF belongs to a reference. */
function identify(engine: Engine, input: ManageInput) {
  need(input, 'run', 'c');
  const row = citation(engine, input.run!, input.c!, choices);
  if (!input.path) {
    need(input, 'value');
    engine.audits.selectVersion(row.id, input.value!);
    return { chosen: input.value, next: 'Call review again.' };
  }
  ensure(row.version_id, 'ambiguous_reference', 'Choose the edition first: identify with value.');
  const { selected } = projectPath(engine, input.path);
  const found = engine.store
    .all<{ hash: string; root: string; name: string }>(
      "SELECT p.hash,g.path root,p.name FROM paths p JOIN grants g ON g.id=p.root_id WHERE p.status='ready' AND g.active=1"
    )
    .find((item) => join(item.root, item.name) === selected);
  ensure(found, 'pdf_not_indexed', 'Add its folder with action add, then try again.');
  const range = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/u.exec(input.value ?? '');
  const count = engine.store.one<{ page_count: number }>('SELECT page_count FROM blobs WHERE hash=?', found.hash)!;
  const first = range ? Number(range[1]) : 1;
  const last = range ? Number(range[2] ?? range[1]) : count.page_count;
  const audit = runAudit(engine, input.run!, choices);
  engine.store.tx(() => {
    // An earlier choice by the agent gives way to this one; a person's stays.
    engine.store.run(
      "UPDATE file_links SET status='replaced' WHERE version_id=? AND method='agent'",
      row.version_id
    );
    engine.catalog.attach(row.version_id!, found.hash, first, last, 'agent');
    engine.audits.expire(audit.id, 'pdf_link_changed');
  });
  return { linked: input.path, pages: [first, last], next: 'Call review again.' };
}

export async function manage(engine: Engine, input: ManageInput) {
  switch (input.action) {
    case 'status':
      return status(engine, input.run);
    case 'history': {
      const project = latestProject(engine, input.run);
      return project ? engine.audits.history(project.id, 0, 10) : { audits: [] };
    }
    case 'add': {
      need(input, 'path');
      const { selected } = projectPath(engine, input.path!);
      if (!(await stat(selected)).isDirectory())
        return { added: 'references', ...(await importFile(engine, input.path!)) };
      const { job_id: jobId } = engine.index.register(await projectInput(engine, 'library', input.path!), true);
      const job = await settle(engine, jobId, Date.now() + WAIT);
      if (!job) return working(engine, jobId, 'indexing');
      return { added: 'library', libraries: libraries(engine), ...blocked(refusedIn(job)) };
    }
    case 'refresh': {
      const deadline = Date.now() + WAIT;
      const refused: string[] = [];
      for (const root of engine.index.roots()) {
        const jobId = engine.index.refresh(root.id);
        const job = await settle(engine, jobId, deadline);
        if (!job) return working(engine, jobId, 'indexing');
        refused.push(...refusedIn(job));
      }
      return { libraries: libraries(engine), ...blocked(refused) };
    }
    case 'forget': {
      need(input, 'path');
      const { selected } = projectPath(engine, input.path!);
      const grants = engine.store
        .all<Grant>('SELECT * FROM grants WHERE active=1')
        .filter((grant) => grant.path === selected);
      ensure(grants.length, 'not_registered', 'Nothing is registered at that path.');
      for (const grant of grants) engine.localRevoke(grant.id);
      return { forgot: grants.map((grant) => grant.role) };
    }
    case 'job': {
      const [act, scope] = (input.value ?? '').split(' ');
      const acting = act === 'cancel' || act === 'resume';
      ensure(
        !acting || scope === 'all' || input.run,
        'missing_field',
        `Give run to ${act} that review's job, or value "${act} all" for every job in the folder.`
      );
      let manuscript: string | null = null;
      if (acting && scope !== 'all') {
        // Also a run that a newer check has replaced names its manuscript.
        const made = engine.store.one<{ project_id: string }>(
          'SELECT a.project_id FROM snapshots s JOIN audits a ON a.id=s.audit_id WHERE s.run=?',
          input.run!
        );
        ensure(made, 'run_unknown', 'Call review again.');
        manuscript = made.project_id;
      }
      const jobs = engine.store.all<{ id: string; state: string }>(
        "SELECT id,state FROM jobs WHERE state IN ('queued','running','paused','failed') " +
          "AND (? IS NULL OR (kind='audit' AND target IN (SELECT id FROM audits WHERE project_id=?))) " +
          'ORDER BY created DESC LIMIT 10',
        manuscript,
        manuscript
      );
      if (act === 'cancel')
        for (const job of jobs.filter((item) => item.state !== 'failed')) engine.jobs.stop(job.id, false);
      else if (act === 'resume')
        for (const job of jobs.filter((item) => ['paused', 'failed'].includes(item.state))) engine.jobs.resume(job.id);
      return {
        jobs: jobs.map((job) => {
          const value = engine.jobs.status(job.id);
          return [value.kind, value.state, value.progress.processed, value.progress.remaining];
        }),
      };
    }
    case 'lookups':
      need(input, 'value');
      ensure(['on', 'off'].includes(input.value!), 'invalid_value', 'Use value on or off.');
      engine.setLookups(input.value === 'on');
      return { lookups: engine.policy().externalMetadata ? 'on' : 'off', offline: engine.offlineOnly() };
    case 'search':
      need(input, 'query');
      return engine.searchLiterature(input.query!);
    case 'resolve':
      need(input, 'value');
      return engine.resolveReference(input.value!);
    case 'download': {
      need(input, 'run', 'c');
      const row = citation(engine, input.run!, input.c!);
      ensure(row.version_id, 'reference_unresolved', 'That reference is not identified yet.');
      const result = await engine.downloadPublic(row.version_id);
      return { ...result, next: result.status === 'downloaded' ? 'Call review again.' : undefined };
    }
    case 'relay': {
      need(input, 'run', 'c', 'message');
      const row = citation(engine, input.run!, input.c!);
      ensure(
        input.message!.trim() && input.message!.length <= 1500,
        'invalid_value',
        'A note holds 1 to 1500 characters.'
      );
      // Only the same note again is skipped; any other failure is reported.
      engine.store.run(
        'INSERT INTO chat_notes(citation_id,at,message) VALUES (?,?,?) ON CONFLICT(citation_id,message) DO NOTHING',
        row.id,
        now(),
        input.message!
      );
      return { noted: input.c, source: 'relayed_from_chat' };
    }
    case 'identify':
      return identify(engine, input);
    case 'doctor':
      return engine.doctor();
    case 'service':
      // Handled by the server that owns the background service.
      throw new Fault('unsupported_here', 'Call this through the citation review server.');
  }
}
