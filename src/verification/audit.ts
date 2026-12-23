import { randomBytes } from 'node:crypto';
import { clean, ensure, fromJson, id, json, key, now, sha, stable } from '../core/common.js';
import type { Indexer } from '../indexing/indexer.js';
import { EXTRACTOR } from '../indexing/pdf-types.js';
import type { Catalog, Link, Reference, Version } from '../providers/catalog.js';
import type { Job, JobContext, Jobs } from '../storage/jobs.js';
import type { Store } from '../storage/store.js';
import { citationField } from './export-plan.js';
import type { Judgments } from './judgments.js';
import type { Manuscript } from './manuscript.js';
import { dispositionFor, type Rules } from './style.js';

export type AuditRow = {
  id: string;
  project_id: string;
  revision_id: string;
  style_id: string;
  previous_id: string | null;
  created: number;
  updated: number;
  state: string;
  reason: string | null;
  summary: string;
};
export type Project = {
  id: string;
  grant_id: string;
  current_revision: string | null;
  current_style: string | null;
  current_audit: string | null;
  policy: string;
};
export type Revision = {
  id: string;
  project_id: string;
  grant_id: string;
  input_hash: string;
  snapshot: string;
};
export type Style = { id: string; grant_id: string | null; source_hash: string | null; rules: string };
export type CitationRow = {
  id: string;
  audit_id: string;
  ordinal: number;
  marker_index: number;
  claim_index: number;
  ref_index: number;
  signature: string;
  context: string;
  previous_id: string | null;
  version_id: string | null;
  blob_hash: string | null;
  facts: string;
};
export type Facts = {
  ref: Reference | null;
  link: Link | null;
  versions: string[];
  publication: string[];
  availability: string;
  lookup: string[];
  issue: string | null;
  recheck: 'new' | 'changed' | 'held' | 'retained';
  why: string;
  material: string;
  relations?: string;
  disposition: 'list' | 'inline' | 'hold';
};
export type Snapshot = { audit_id: string; run: string; inputs: string; digest: string; generation: number };
export type LookupState = { ids: Version[]; lookup: string[] };
type Hooks = {
  resolve(ref: Reference, external: boolean, signal: AbortSignal, projectId?: string): Promise<LookupState>;
};

/** What the lookup answers say about a publication's notices, read alike by review and export. */
/** Raised when what counts as a record or a notice changes, so that an older run is reviewed again. */
const RECORD_RULES = 2;

export function publicationStatus(lookup: string[]) {
  if (lookup.some((item) => /:(?:blocked|temporary_failure|invalid_response|offline)$/u.test(item))) return 'lookup_failed';
  if (lookup.some((item) => /^(?:pubmed|crossref):ok$/u.test(item))) return 'checked';
  return lookup.some((item) => item.endsWith(':not_found')) ? 'unconfirmed' : 'unchecked';
}
const publicationBlocks = (events: string[]) =>
  events.some((kind) => ['retracted_by', 'retracted_and_republished_in'].includes(kind))
    ? 'retracted_version'
    : events.some((kind) => kind === 'expression_of_concern')
      ? 'publication_concern'
      : null;
export const parseFacts = (row: CitationRow) => fromJson<Facts>(row.facts);
/** A person's choice outranks the agent's, and either outranks automatic matching. */
export const selectedLink = (links: Link[]) => {
  for (const method of ['human', 'agent']) {
    const chosen = links.filter((link) => link.method === method);
    if (chosen.length === 1) return chosen[0]!;
  }
  return links.length === 1 ? links[0]! : null;
};
export const publicString = (value: string) =>
  clean(value)
    .replace(/\bfile:\/{1,3}[^\s"'<>]+/giu, '[local value]')
    .replace(/\b(?:sk-|ghp_|gho_|xox[baprs]-)[a-z0-9_-]{12,}/giu, '[local value]')
    .replace(/\bBearer\s+[a-z0-9._~+\/-]{12,}/giu, '[local value]')
    .replace(
      /\b(?:[a-z]:[\\/]|\\\\)[^\s"'<>]+|(?:^|[\s("'=])\/(?:[^\s"'<>/]+\/)+[^\s"'<>]+/giu,
      ' [local value]'
    )
    .replace(/\b(?:api[_-]?key|token|password|authorization)\s*[:=]\s*\S+/giu, '[local value]');

export class Audits {
  constructor(
    private readonly store: Store,
    private readonly jobs: Jobs,
    private readonly catalog: Catalog,
    private readonly index: Indexer,
    private readonly judgments: Judgments,
    private readonly hooks: Hooks
  ) {
    jobs.on('audit', (job, context) => this.run(job, context));
  }

  project(projectId: string) {
    const row = this.store.one<Project>('SELECT * FROM projects WHERE id=?', projectId);
    ensure(row, 'unknown_project', 'Call review with the manuscript first.');
    return row;
  }

  revision(revisionId: string) {
    const row = this.store.one<Revision>('SELECT * FROM revisions WHERE id=?', revisionId);
    ensure(row, 'unknown_revision', 'Call review again.');
    return { row, result: fromJson<Manuscript>(row.snapshot) };
  }

  style(styleId: string) {
    const row = this.store.one<Style>('SELECT * FROM styles WHERE id=?', styleId);
    ensure(row, 'unknown_style', 'Call review with a style.');
    return { row, rules: fromJson<Rules>(row.rules) };
  }

  audit(auditId: string) {
    const row = this.store.one<AuditRow>('SELECT * FROM audits WHERE id=?', auditId);
    ensure(row, 'unknown_audit', 'Call review first.');
    return row;
  }

  cite(citationId: string) {
    const row = this.store.one<CitationRow>('SELECT * FROM citations WHERE id=?', citationId);
    ensure(row, 'unknown_citation', 'Use a c from the current review.');
    return row;
  }

  citations(auditId: string) {
    return this.store.all<CitationRow>('SELECT * FROM citations WHERE audit_id=? ORDER BY ordinal', auditId);
  }

  snapshot(auditId: string) {
    return this.store.one<Snapshot>('SELECT * FROM snapshots WHERE audit_id=?', auditId);
  }

  private lastReview(project: Project) {
    if (project.current_audit) {
      const audit = this.audit(project.current_audit);
      if (['needs_review', 'approved', 'exported'].includes(audit.state)) return audit.id;
      if (audit.previous_id) return audit.previous_id;
    }
    return null;
  }

  /** Everything a finished review depends on besides the manuscript and style files. */
  inputDigest(revisionId: string, styleId: string, external: boolean) {
    return sha(
      stable({
        revisionId,
        styleId,
        external,
        extractor: EXTRACTOR,
        records: RECORD_RULES,
        catalog: this.store.one<{ value: string }>("SELECT value FROM settings WHERE key='catalog_revision'")
          ?.value,
        paths: this.store.all(
          "SELECT p.root_id,p.name,p.hash,p.status FROM paths p JOIN grants g ON g.id=p.root_id WHERE g.active=1 ORDER BY p.root_id,p.name"
        ),
        links: this.store.all(
          'SELECT version_id,hash,first_page,last_page,method,status FROM file_links ORDER BY version_id,hash,first_page'
        ),
        events: this.store.all('SELECT version_id,kind,relation,source,detail FROM events ORDER BY 1,2,3,4'),
        selections: this.store.all("SELECT key,value FROM settings WHERE key LIKE 'selection:%' ORDER BY key"),
      })
    );
  }

  start(projectId: string, input: { external?: boolean } = {}) {
    const auditId = this.store.tx(() => {
      const project = this.project(projectId);
      const revisionId = project.current_revision;
      const styleId = project.current_style;
      ensure(revisionId && styleId, 'audit_inputs_required', 'Call review with the manuscript.');
      this.style(styleId);
      const summary = json({
        external: !!input.external,
        roots: this.index.roots().map(({ id, recursive }) => [id, recursive]),
        catalog: this.store.one<{ value: string }>("SELECT value FROM settings WHERE key='catalog_revision'")
          ?.value,
      });
      if (project.current_audit) {
        const current = this.audit(project.current_audit);
        if (
          current.revision_id === revisionId &&
          current.style_id === styleId &&
          current.summary === summary &&
          ['queued', 'running', 'paused'].includes(current.state)
        )
          return current.id;
        this.expire(current.id, 'new_audit');
      }
      const auditId = id();
      this.store.run(
        "INSERT INTO audits VALUES (?,?,?,?,?,'queued',?,?,NULL,?)",
        auditId,
        projectId,
        revisionId,
        styleId,
        this.lastReview(project),
        now(),
        now(),
        summary
      );
      this.store.run('UPDATE projects SET current_audit=? WHERE id=?', auditId, projectId);
      return auditId;
    });
    const jobId = this.jobs.enqueue('audit', auditId, {});
    this.jobs.kick();
    return { audit_id: auditId, job_id: jobId };
  }

  private async run(job: Job, context: JobContext) {
    const audit = this.audit(job.target);
    if (audit.state === 'needs_review' && this.snapshot(audit.id))
      return { audit_id: audit.id, citations: this.citations(audit.id).length };
    context.check();
    this.store.run("UPDATE audits SET state='running',updated=? WHERE id=?", now(), audit.id);
    const { row: revision, result } = this.revision(audit.revision_id);
    const { row: style, rules } = this.style(audit.style_id);
    const settings = fromJson<{ external?: boolean }>(audit.summary);
    const roots = this.index.roots().map((root) => this.index.refresh(root.id));
    for (const jobId of roots) await this.jobs.wait(jobId, context.signal);
    context.update({ phase: 'resolving', libraries: roots.length });
    const cache = new Map<string, Promise<LookupState>>();
    const drafts: { row: CitationRow; facts: Facts }[] = [];
    // Every identifier is looked up before any citation is described: a later answer can change
    // what an earlier identifier stands for.
    const named = new Map<string, Reference>();
    for (const [markerIndex, marker] of result.markers.entries()) {
      if (marker.kind === 'field' && !citationField(marker)) continue;
      for (const ref of marker.references) {
        context.check();
        const refKey = stable(ref);
        if (cache.has(refKey)) continue;
        named.set(refKey, ref);
        cache.set(refKey, this.hooks.resolve(ref, !!settings.external, context.signal, audit.project_id));
        await cache.get(refKey);
      }
      context.update({ phase: 'resolving', checked_markers: markerIndex + 1, total_markers: result.markers.length });
    }
    for (const [refKey, ref] of named) {
      const { ids } = await this.hooks.resolve(ref, false, context.signal, audit.project_id);
      cache.set(refKey, Promise.resolve({ ids, lookup: (await cache.get(refKey)!).lookup }));
    }
    for (const [markerIndex, marker] of result.markers.entries()) {
      // Page numbers and cross references are Word fields too, but they cite nothing.
      if (marker.kind === 'field' && !citationField(marker)) continue;
      const refs = marker.references.length ? marker.references : [null];
      for (const [refIndex, ref] of refs.entries()) {
        context.check();
        const refKey = stable(ref);
        if (!cache.has(refKey))
          cache.set(
            refKey,
            ref
              ? this.hooks.resolve(ref, !!settings.external, context.signal, audit.project_id)
              : Promise.resolve({ ids: [], lookup: [] })
          );
        const resolved = await cache.get(refKey)!;
        const versions = resolved.ids;
        for (const [claimIndex, claim] of marker.claims.entries()) {
          const chosen = this.store.one<{ value: string }>(
            'SELECT value FROM settings WHERE key=?',
            this.selectionKey(audit.project_id, ref)
          );
          const picked = chosen
            ? versions.find((version) => version.id === fromJson<string>(chosen.value))
            : undefined;
          const version = picked ?? (versions.length === 1 ? versions[0] : undefined);
          const links = version ? this.catalog.activeLinks(version.id) : [];
          const link = selectedLink(links);
          const publication = [
            ...new Set(
              (version ? [version] : versions).flatMap((version) =>
                this.catalog.events(version.id).map((event) => event.kind)
              )
            ),
          ].sort();
          const relations = sha(
            stable((version ? [version] : versions).map((item) => this.catalog.relationGraph(item.id)))
          );
          const disposition = version ? dispositionFor(version.bib, rules) : 'hold';
          const availability = link
            ? 'full_text'
            : links.length
              ? 'ambiguous_pdf'
              : version?.bib.bibliographyOnly
                ? 'bibliography_only'
                : this.index.statusIncomplete()
                  ? 'index_incomplete'
                  : version?.bib.abstract
                    ? 'abstract_only'
                    : 'full_text_missing';
          // Crossref's stand-in for a deleted DOI is no record, and no reference list makes up for it.
          const deleted = resolved.lookup.includes('crossref:deleted');
          const issue = marker.protected.length
            ? 'protected_location'
            : !versions.length
              ? deleted
                ? 'doi_deleted_or_invalid'
                : 'reference_unresolved'
              // Until an edition is chosen, a notice belongs to one candidate and is listed with it.
              : ((!version ? 'ambiguous_reference' : null) ??
                publicationBlocks(publication) ??
                // What a PDF's first page or an older reference list says is not a confirmed record.
                (version && !this.catalog.confirms(version.id, ref, deleted ? '' : audit.revision_id)
                  ? deleted
                    ? 'doi_deleted_or_invalid'
                    : 'reference_unconfirmed'
                  : null) ??
                (disposition === 'hold' ? 'style_holds_material' : null) ??
                (['full_text', 'bibliography_only'].includes(availability) ? null : availability));
          const { start: _start, end: _end, ...basis } = marker.basis?.[claimIndex] ?? { claim, context: marker.context };
          const signature = sha(
            stable({ claim: key(basis.claim), ref: ref?.type === 'local' ? ref.value : (version?.id ?? ref) })
          );
          const facts: Facts = {
            ref,
            link,
            versions: versions.map((item) => item.id),
            publication,
            disposition,
            availability,
            lookup: resolved.lookup,
            issue,
            relations,
            recheck: issue ? 'held' : 'new',
            why: issue ?? 'new_claim',
            material: this.material(version, link, publication, availability, issue, relations),
          };
          drafts.push({
            row: {
              id: id(),
              audit_id: audit.id,
              ordinal: drafts.length + 1,
              marker_index: markerIndex,
              claim_index: claimIndex,
              ref_index: refIndex,
              signature,
              // Exact wording of the claim and its surroundings, markers aside.
              context: sha(stable(basis)),
              previous_id: null,
              version_id: version?.id ?? null,
              blob_hash: link?.hash ?? null,
              facts: '',
            },
            facts,
          });
        }
      }
      context.update({
        phase: 'resolving',
        checked_markers: markerIndex + 1,
        total_markers: result.markers.length,
      });
    }
    const prior = audit.previous_id ? this.citations(audit.previous_id) : [];
    const priorDocument = audit.previous_id
      ? this.revision(this.audit(audit.previous_id).revision_id).result
      : null;
    this.store.tx(() => {
      context.check();
      ensure(
        this.project(audit.project_id).current_audit === audit.id,
        'audit_superseded',
        'Call review again.'
      );
      const same = (rows: CitationRow[], row: CitationRow) =>
        rows.filter((item) => item.signature === row.signature && item.context === row.context);
      for (const { row, facts } of drafts) {
        // Only one unchanged claim on each side may hand its judgment on.
        const candidates = same(prior, row);
        const unique = candidates.length === 1 && same(drafts.map((item) => item.row), row).length === 1;
        const previous = unique ? candidates[0] : undefined;
        const related = prior.filter((item) => item.signature === row.signature);
        if (previous) {
          row.previous_id = previous.id;
          const old = parseFacts(previous);
          if (old.material === facts.material && old.issue === facts.issue) {
            facts.recheck = facts.issue ? 'held' : 'retained';
            facts.why = facts.issue ?? 'claim_and_evidence_unchanged';
          } else {
            facts.recheck = facts.issue ? 'held' : 'changed';
            facts.why =
              old.availability !== facts.availability
                ? 'full_text_availability_changed'
                : previous.blob_hash !== row.blob_hash
                  ? 'pdf_changed'
                  : old.relations !== facts.relations
                    ? 'publication_status_changed'
                    : 'edition_or_review_requirement_changed';
          }
        } else if (related.length) {
          facts.recheck = 'changed';
          facts.why = candidates.length > 1 ? 'ambiguous_claim_alignment' : 'context_changed';
        } else if (priorDocument && this.modifiedCandidate(result, row, facts, priorDocument, prior)) {
          facts.recheck = facts.issue ? 'held' : 'changed';
          facts.why = 'claim_or_reference_changed';
        }
        this.store.run(
          'INSERT INTO citations VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
          row.id,
          row.audit_id,
          row.ordinal,
          row.marker_index,
          row.claim_index,
          row.ref_index,
          row.signature,
          row.context,
          row.previous_id,
          row.version_id,
          row.blob_hash,
          json(facts)
        );
        if (previous && parseFacts(previous).material === facts.material && row.version_id) {
          const target = { id: row.id, c: row.ordinal, version_id: row.version_id, link: facts.link };
          if (!this.judgments.carry(previous.id, target) && this.judgments.latest(previous.id)) {
            facts.recheck = 'changed';
            facts.why = 'evidence_changed';
            this.store.run('UPDATE citations SET facts=? WHERE id=?', json(facts), row.id);
          }
        }
      }
      const inputs = json({
        schema: 2,
        imports: this.importsBehind(drafts.flatMap(({ facts }) => facts.versions)),
        manuscript: { grant: revision.grant_id, hash: revision.input_hash },
        style: { hash: style.source_hash, journal: rules.journal },
        extractor: EXTRACTOR,
        citations: drafts.map(({ row, facts }) => ({
          c: row.ordinal,
          version: row.version_id,
          bib: row.version_id ? sha(stable(this.catalog.version(row.version_id).bib)) : null,
          observations: row.version_id ? this.catalog.observationIds(row.version_id) : [],
          pdf: facts.link ? [facts.link.hash, facts.link.first_page, facts.link.last_page] : null,
          publication: facts.publication,
          lookup: facts.lookup,
        })),
      });
      this.store.run(
        'INSERT INTO snapshots(audit_id,run,inputs,digest) VALUES (?,?,?,?)',
        audit.id,
        randomBytes(9).toString('base64url'),
        inputs,
        this.inputDigest(audit.revision_id, audit.style_id, !!settings.external)
      );
      this.store.run(
        "UPDATE audits SET state='needs_review',updated=?,reason=NULL WHERE id=?",
        now(),
        audit.id
      );
    });
    return { audit_id: audit.id, citations: drafts.length };
  }

  private modifiedCandidate(
    current: Manuscript,
    row: CitationRow,
    facts: Facts,
    prior: Manuscript,
    oldRows: CitationRow[]
  ) {
    const marker = current.markers[row.marker_index];
    const claim = key(marker.claims[row.claim_index]);
    return oldRows.some((old) => {
      if (parseFacts(old).ref?.value !== facts.ref?.value && old.marker_index !== row.marker_index)
        return false;
      const priorMarker = prior.markers[old.marker_index];
      if (!priorMarker) return false;
      const oldClaim = key(priorMarker.claims[old.claim_index]);
      if (claim === oldClaim) return true;
      if (old.marker_index !== row.marker_index || !facts.ref || !oldClaim || !claim) return false;
      const [short, long] = claim.length <= oldClaim.length ? [claim, oldClaim] : [oldClaim, claim];
      return (
        (old.version_id === row.version_id &&
          Math.abs(current.markers.length - prior.markers.length) === 0) ||
        long.startsWith(short.slice(0, Math.max(8, Math.floor(short.length / 2))))
      );
    });
  }

  private material(
    version: Version | undefined,
    link: Link | null,
    publication: string[],
    availability: string,
    issue: string | null,
    relations: string
  ) {
    return sha(stable({ version: version?.id, link, publication, availability, issue, relations }));
  }

  /** The bibliography and note files these records came from, with the content that was read. */
  private importsBehind(versionIds: string[]) {
    const grants = new Set(
      versionIds.flatMap((versionId) =>
        this.catalog
          .records(versionId)
          .filter((record) => record.source === 'imported' || record.source === 'note')
          .map((record) => record.key.split(':')[0]!)
      )
    );
    return [...grants].sort().flatMap((grantId) => {
      const hash = this.store.one<{ value: string }>('SELECT value FROM settings WHERE key=?', 'import_hash:' + grantId);
      return hash ? [[grantId, fromJson<string>(hash.value)]] : [];
    });
  }

  /** An edition choice belongs to the reference, wherever the manuscript cites it. */
  private selectionKey(projectId: string, ref: Reference | null) {
    return 'selection:' + projectId + ':' + sha(stable(ref));
  }

  selectVersion(citationId: string, versionId: string) {
    const row = this.cite(citationId);
    const audit = this.audit(row.audit_id);
    const facts = parseFacts(row);
    ensure(
      facts.versions.includes(versionId),
      'invalid_version_selection',
      'Use one of the candidate version ids of that citation.'
    );
    const project = this.project(audit.project_id);
    ensure(project.current_audit === audit.id, 'audit_superseded', 'Call review again.');
    this.store.tx(() => {
      this.store.set(this.selectionKey(project.id, facts.ref), versionId);
      this.expire(audit.id, 'edition_selection_changed');
    });
  }

  assertRecordedIdentity(audit: AuditRow) {
    for (const row of this.citations(audit.id)) {
      const facts = parseFacts(row);
      if (facts.ref && facts.ref.type !== 'local') {
        ensure(
          stable(
            this.catalog
              .find(facts.ref)
              .map((version) => version.id)
              .sort()
          ) === stable([...facts.versions].sort()),
          'reference_identity_changed',
          'Call review again.'
        );
      }
      const versions = row.version_id ? [row.version_id] : facts.versions;
      const current = sha(stable(versions.map((id) => this.catalog.relationGraph(id))));
      ensure(
        !facts.relations || current === facts.relations,
        'publication_status_changed',
        'Call review again; the publication notices changed.'
      );
      const links = row.version_id ? this.catalog.activeLinks(row.version_id) : [];
      ensure(
        stable(facts.link) === stable(selectedLink(links)),
        'pdf_link_changed',
        'Call review again to use the updated PDF selection.'
      );
    }
  }

  expire(auditId: string, reason: string) {
    this.store.run(
      "UPDATE audits SET state='needs_review',reason=?,updated=? WHERE id=? AND state IN ('needs_review','approved','exported')",
      reason,
      now(),
      auditId
    );
  }

  /** Changes whenever anything an export depends on changes. */
  fingerprint(auditId: string) {
    const audit = this.audit(auditId);
    const revision = this.revision(audit.revision_id).row;
    const { row: style, rules } = this.style(audit.style_id);
    const rows = this.citations(auditId).map((row) => {
      const facts = parseFacts(row);
      const version = row.version_id ? this.catalog.version(row.version_id) : null;
      const judgment = this.judgments.latest(row.id);
      return {
        id: row.id,
        version,
        facts,
        links: version ? this.catalog.activeLinks(version.id) : [],
        liveCandidates: facts.ref
          ? this.catalog
              .find(facts.ref)
              .map((version) => version.id)
              .sort()
          : [],
        publications: facts.versions.map((id) => ({ id, graph: this.catalog.relationGraph(id) })),
        judgment: judgment && {
          id: judgment.id,
          spans: judgment.spans.map((span) => [
            span.role,
            span.page,
            span.quote,
            span.verification,
            span.cause,
            span.extractor,
            span.page_hash,
            span.lo,
            span.hi,
            this.judgments.intact(span),
          ]),
        },
        notes: this.store.all('SELECT id,message FROM chat_notes WHERE citation_id=? ORDER BY id', row.id),
      };
    });
    return sha(
      stable({
        schema: 2,
        audit: audit.id,
        revision: revision.input_hash,
        revisionId: revision.id,
        style: style.source_hash,
        rules,
        rows,
      })
    );
  }

  publicationChecks(auditId: string) {
    return this.citations(auditId).map((row) => {
      const facts = parseFacts(row);
      const records = row.version_id ? this.catalog.records(row.version_id) : [];
      const successful = records
        .filter((record) => ['pubmed', 'crossref', 'openalex'].includes(record.source))
        .map((record) => ({ source: record.source, last_success: record.retrieved }));
      const status = publicationStatus(facts.lookup);
      return {
        position: row.marker_index + 1,
        claim: row.claim_index + 1,
        reference: row.ref_index + 1,
        version_id: row.version_id,
        status,
        lookup: facts.lookup,
        last_success: successful,
        events: facts.publication,
      };
    });
  }

  history(projectId: string, offset: number, size: number) {
    this.project(projectId);
    const rows = this.store.all<AuditRow>(
      'SELECT * FROM audits WHERE project_id=? ORDER BY created DESC,rowid DESC LIMIT ? OFFSET ?',
      projectId,
      size + 1,
      offset
    );
    return {
      project_id: projectId,
      audits: rows
        .slice(0, size)
        .map((row) => ({
          audit_id: row.id,
          revision_id: row.revision_id,
          style_id: row.style_id,
          previous_audit_id: row.previous_id,
          state: row.state,
          reason: row.reason,
          created: row.created,
          citations: this.store.one<{ n: number }>(
            'SELECT count(*) n FROM citations WHERE audit_id=?',
            row.id
          )!.n,
          exports: this.store.all<{ id: string; state: string; created: number }>(
            'SELECT id,state,created FROM exports WHERE audit_id=? UNION ALL SELECT id,state,created FROM exports_v1 WHERE audit_id=?',
            row.id,
            row.id
          ),
        })),
      next_cursor: rows.length > size ? offset + size : null,
    };
  }
}
