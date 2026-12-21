import { z } from 'zod';
import {
  clean,
  compact,
  ensure,
  failure,
  fromJson,
  id,
  json,
  key,
  now,
  sha,
  stable,
} from '../core/common.js';
import type { Indexer } from '../indexing/indexer.js';
import type { Catalog, Link, Reference, Version } from '../providers/catalog.js';
import type { Job, JobContext, Jobs } from '../storage/jobs.js';
import type { Policy, Store } from '../storage/store.js';
import type { Manuscript, Marker } from './manuscript.js';
import {
  alphabetical,
  authorYear,
  bibliographyEntry,
  dispositionFor,
  numericLabel,
  type Rules,
} from './style.js';
import type { Edit, EditPlan } from '../documents/types.js';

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
type EvidenceRow = { id: string; actor: string; created: number; assessment: string; payload: string };
type Decision = {
  id: string;
  actor: string;
  created: number;
  action: string;
  reason: string;
  carried_from: string | null;
};
type Facts = {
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
export const statuses = ['supports', 'partial', 'contradicts', 'not_found', 'uncertain'] as const;
export const semanticIssues = [
  'causal_overstatement',
  'population_mismatch',
  'number_mismatch',
  'comparison_mismatch',
  'timing_mismatch',
  'scope_mismatch',
  'other',
] as const;
export const assessmentSchema = z.object({
  status: z.enum(statuses),
  reason: z.string().trim().min(1).max(1500),
  issue: z.enum(semanticIssues).optional(),
  evidence: z
    .array(
      z.object({
        page: z.number().int().min(1).max(20000),
        start: z.number().int().nonnegative().optional(),
        quote: z.string().min(1).max(1200),
        section: z
          .enum(['abstract', 'methods', 'results', 'discussion', 'table_figure', 'other'])
          .default('other'),
      })
    )
    .max(6)
    .default([]),
});
export type Assessment = z.infer<typeof assessmentSchema>;
export type CheckedQuote = {
  page: number;
  start: number;
  end: number;
  quote: string;
  section: string;
  layout: string;
  hash: string;
};
export type EvidencePayload = { reason: string; issue?: string; quotes: CheckedQuote[]; scope: string };
export type ReviewInput = {
  citationId: string;
  action: 'approve' | 'exception' | 'exclude' | 'hold' | 'revise';
  reason: string;
  assessment?: Assessment;
};
export type LookupState = { ids: Version[]; lookup: string[]; availability?: string };
type Hooks = {
  resolve(
    ref: Reference,
    external: boolean,
    fullText: boolean,
    signal: AbortSignal,
    projectId?: string
  ): Promise<LookupState>;
  validateInputs(audit: AuditRow, refreshPublication: boolean): Promise<void>;
};

const publicationBlocks = (events: string[]) =>
  events.some((kind) => ['retracted_by', 'retracted_and_republished_in'].includes(kind))
    ? 'retracted_version'
    : events.some((kind) => kind === 'expression_of_concern')
      ? 'publication_concern'
      : null;
const parseFacts = (row: CitationRow) => fromJson<Facts>(row.facts);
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
    private readonly hooks: Hooks
  ) {
    jobs.on('audit', (job, context) => this.run(job, context));
  }

  project(projectId: string) {
    const row = this.store.one<Project>('SELECT * FROM projects WHERE id=?', projectId);
    ensure(row, 'unknown_project', 'Scan a selected manuscript first.');
    return row;
  }

  revision(revisionId: string) {
    const row = this.store.one<Revision>('SELECT * FROM revisions WHERE id=?', revisionId);
    ensure(row, 'unknown_revision', 'Rescan the manuscript.');
    return { row, result: fromJson<Manuscript>(row.snapshot) };
  }

  style(styleId: string) {
    const row = this.store.one<Style>('SELECT * FROM styles WHERE id=?', styleId);
    ensure(row, 'unknown_style', 'Prepare a journal style first.');
    return { row, rules: fromJson<Rules>(row.rules) };
  }

  audit(auditId: string) {
    const row = this.store.one<AuditRow>('SELECT * FROM audits WHERE id=?', auditId);
    ensure(row, 'unknown_audit', 'Start a manuscript audit first.');
    return row;
  }

  cite(citationId: string) {
    const row = this.store.one<CitationRow>('SELECT * FROM citations WHERE id=?', citationId);
    ensure(row, 'unknown_citation', 'Use a citation ID from next_check.');
    return row;
  }

  citations(auditId: string) {
    return this.store.all<CitationRow>('SELECT * FROM citations WHERE audit_id=? ORDER BY ordinal', auditId);
  }

  evidence(citationId: string) {
    const row = this.store.one<EvidenceRow>(
      'SELECT * FROM evidence WHERE citation_id=? ORDER BY created DESC,rowid DESC LIMIT 1',
      citationId
    );
    return row ? { ...row, payload: fromJson<EvidencePayload>(row.payload) } : null;
  }

  decision(citationId: string) {
    return (
      this.store.one<Decision>(
        'SELECT * FROM decisions WHERE citation_id=? ORDER BY created DESC,rowid DESC LIMIT 1',
        citationId
      ) ?? null
    );
  }

  private lastReview(project: Project) {
    if (project.current_audit) {
      const audit = this.audit(project.current_audit);
      if (['needs_review', 'approved', 'exported'].includes(audit.state)) return audit.id;
      if (audit.previous_id) return audit.previous_id;
    }
    return null;
  }

  start(
    projectId: string,
    input: { revisionId?: string; styleId?: string; external?: boolean; publicFullText?: boolean } = {}
  ) {
    const auditId = this.store.tx(() => {
      const project = this.project(projectId);
      const revisionId = input.revisionId ?? project.current_revision;
      const styleId = input.styleId ?? project.current_style;
      ensure(
        revisionId && styleId,
        'audit_inputs_required',
        'Scan the manuscript and prepare the style first.'
      );
      ensure(
        this.revision(revisionId).row.project_id === projectId && project.current_revision === revisionId,
        'revision_superseded',
        'Start the audit on the current manuscript revision.'
      );
      this.style(styleId);
      const summary = json({
        external: !!input.external,
        publicFullText: !!input.publicFullText,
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
      this.store.run(
        'UPDATE projects SET current_audit=?,current_style=? WHERE id=?',
        auditId,
        styleId,
        projectId
      );
      return auditId;
    });
    const jobId = this.jobs.enqueue('audit', auditId, {});
    this.jobs.kick();
    return { audit_id: auditId, job_id: jobId, next: 'job_status' };
  }

  private async run(job: Job, context: JobContext) {
    const audit = this.audit(job.target);
    if (audit.state === 'needs_review' && this.citations(audit.id).length)
      return { audit_id: audit.id, citations: this.citations(audit.id).length };
    context.check();
    this.store.run("UPDATE audits SET state='running',updated=? WHERE id=?", now(), audit.id);
    const { result } = this.revision(audit.revision_id);
    const { rules } = this.style(audit.style_id);
    const settings = fromJson<{ external?: boolean; publicFullText?: boolean }>(audit.summary);
    const roots = this.index.roots().map((root) => this.index.refresh(root.id));
    for (const jobId of roots) await this.jobs.wait(jobId, context.signal);
    context.update({ phase: 'resolving', libraries: roots.length });
    const cache = new Map<string, Promise<LookupState>>();
    const drafts: { row: CitationRow; facts: Facts }[] = [];
    for (const [markerIndex, marker] of result.markers.entries()) {
      const refs = marker.references.length ? marker.references : [null];
      for (const [refIndex, ref] of refs.entries()) {
        context.check();
        const refKey = stable(ref);
        if (!cache.has(refKey))
          cache.set(
            refKey,
            ref
              ? this.hooks.resolve(
                  ref,
                  !!settings.external,
                  !!settings.publicFullText,
                  context.signal,
                  audit.project_id
                )
              : Promise.resolve({ ids: [], lookup: [] })
          );
        const resolved = await cache.get(refKey)!;
        const versions = resolved.ids;
        for (const [claimIndex, claim] of marker.claims.entries()) {
          const selectionKey = this.selectionKey(audit.project_id, marker, claimIndex, refIndex, ref);
          const chosen = this.store.one<{ value: string }>(
            'SELECT value FROM settings WHERE key=?',
            selectionKey
          );
          const picked = chosen
            ? versions.find((version) => version.id === fromJson<string>(chosen.value))
            : undefined;
          const version = picked ?? (versions.length === 1 ? versions[0] : undefined);
          const links = version ? this.catalog.activeLinks(version.id) : [];
          const confirmed = links.filter((link) => link.method === 'human');
          const link = confirmed.length === 1 ? confirmed[0] : links.length === 1 ? links[0] : null;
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
          const issue = marker.protected.length
            ? 'protected_location'
            : !versions.length
              ? 'reference_unresolved'
              : (publicationBlocks(publication) ??
                (!version ? 'ambiguous_reference' : null) ??
                (disposition === 'hold' ? 'style_holds_material' : null) ??
                (['full_text', 'bibliography_only'].includes(availability) ? null : availability));
          const signature = sha(
            stable({ claim: key(claim), ref: ref?.type === 'local' ? ref.value : (version?.id ?? ref) })
          );
          const facts: Facts = {
            ref,
            link,
            versions: versions.map((item) => item.id),
            publication,
            disposition,
            availability,
            lookup: [...resolved.lookup, ...(resolved.availability ? [resolved.availability] : [])],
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
              context: sha(key(marker.context)),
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
        'Start a fresh audit on the current inputs.'
      );
      for (const { row, facts } of drafts) {
        const matched = prior.filter((item) => item.signature === row.signature);
        const repeated = drafts.filter((item) => item.row.signature === row.signature).length > 1;
        const contextMatches = matched.filter((item) => item.context === row.context);
        const sameContextUnique =
          drafts.filter((item) => item.row.signature === row.signature && item.row.context === row.context)
            .length === 1;
        const previous =
          !repeated && matched.length === 1
            ? matched[0]
            : contextMatches.length === 1 && sameContextUnique
              ? contextMatches[0]
              : undefined;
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
        } else if (matched.length) {
          facts.recheck = 'changed';
          facts.why = 'ambiguous_claim_alignment';
        } else if (priorDocument && this.modifiedCandidate(result, row, facts, priorDocument, prior)) {
          facts.recheck = facts.issue ? 'held' : 'changed';
          facts.why = 'claim_or_reference_changed';
        }
        row.facts = json(facts);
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
          row.facts
        );
        if (
          previous &&
          parseFacts(previous).material === facts.material &&
          facts.why !== 'ambiguous_claim_alignment'
        ) {
          const evidence = this.evidence(previous.id);
          if (evidence)
            this.store.run(
              'INSERT INTO evidence VALUES (?,?,?,?,?,?)',
              id(),
              row.id,
              now(),
              evidence.actor,
              evidence.assessment,
              json(evidence.payload)
            );
          const decision = this.decision(previous.id);
          if (decision && parseFacts(previous).disposition === facts.disposition)
            this.store.run(
              'INSERT INTO decisions VALUES (?,?,?,?,?,?,?)',
              id(),
              row.id,
              now(),
              decision.actor,
              decision.action,
              decision.reason,
              decision.id
            );
        }
      }
      this.store.run(
        "UPDATE audits SET state='needs_review',updated=?,reason=NULL WHERE id=?",
        now(),
        audit.id
      );
    });
    return {
      audit_id: audit.id,
      citations: drafts.length,
      markers: result.markers.length,
      next: 'next_check',
    };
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

  private selectionKey(
    projectId: string,
    marker: Marker,
    claim: number,
    refIndex: number,
    ref: Reference | null
  ) {
    return (
      'selection:' +
      projectId +
      ':' +
      sha(stable({ claim: key(marker.claims[claim]), context: key(marker.context), refIndex, ref }))
    );
  }

  selectVersion(citationId: string, versionId: string) {
    const row = this.cite(citationId);
    const audit = this.audit(row.audit_id);
    const facts = parseFacts(row);
    ensure(
      facts.versions.includes(versionId),
      'invalid_version_selection',
      'Select a listed candidate edition in the review window.'
    );
    const project = this.project(audit.project_id);
    ensure(project.current_audit === audit.id, 'audit_superseded', 'Open the current audit.');
    const marker = this.revision(audit.revision_id).result.markers[row.marker_index];
    this.store.tx(() => {
      this.store.set(
        this.selectionKey(project.id, marker, row.claim_index, row.ref_index, facts.ref),
        versionId
      );
      this.expire(audit.id, 'edition_selection_changed');
    });
  }

  private available(row: CitationRow) {
    const stored = parseFacts(row).link;
    ensure(
      stored &&
        row.version_id &&
        this.catalog.activeLinks(row.version_id).some((link) => stable(link) === stable(stored)),
      'pdf_not_confirmed',
      'Refresh the indexes and resolve the cited PDF edition.'
    );
    return stored;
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
          'Resolve the reference again and run a new audit.'
        );
      }
      const versions = row.version_id ? [row.version_id] : facts.versions;
      const current = sha(stable(versions.map((id) => this.catalog.relationGraph(id))));
      ensure(
        !facts.relations || current === facts.relations,
        'publication_status_changed',
        'Review the updated publication notices in a new audit.'
      );
      const links = row.version_id ? this.catalog.activeLinks(row.version_id) : [];
      const human = links.filter((link) => link.method === 'human');
      const selected = human.length === 1 ? human[0] : links.length === 1 ? links[0] : null;
      ensure(
        stable(facts.link) === stable(selected),
        'pdf_link_changed',
        'Review the updated PDF selection in a new audit.'
      );
    }
  }

  private mutable(row: CitationRow) {
    const audit = this.audit(row.audit_id);
    ensure(
      this.project(audit.project_id).current_audit === audit.id && audit.state === 'needs_review',
      'audit_not_open_for_review',
      'Open a current audit that is awaiting review.'
    );
    return audit;
  }

  modelAllowed() {
    return this.store.get<Policy>('policy').modelEvidence;
  }

  findEvidence(citationId: string, query: string[], size: number, local = false) {
    const row = this.cite(citationId);
    ensure(
      local || this.modelAllowed(),
      'local_review_required',
      'Open the local review window to inspect evidence.'
    );
    const link = this.available(row);
    return this.index.find(link, query, size).map((hit) => {
      const start = Math.max(0, hit.start - 120);
      const quote = hit.data.raw.slice(start, start + 620);
      const snippet = local ? clean(quote) : publicString(quote);
      return {
        pdf_page: hit.page,
        printed_label: local ? hit.data.label : publicString(hit.data.label ?? ''),
        start,
        snippet,
        redacted: snippet !== quote,
        layout: hit.data.layout,
        blob_hash: link.hash,
      };
    });
  }

  readContext(citationId: string, page: number, start: number, length: number, local = false) {
    const row = this.cite(citationId);
    ensure(
      local || this.modelAllowed(),
      'local_review_required',
      'Open the local review window to inspect evidence.'
    );
    const link = this.available(row);
    const data = this.index.page(link, page);
    ensure(start <= data.raw.length, 'invalid_text_span', 'Use an offset returned by find_evidence.');
    const value = data.raw.slice(start, start + length);
    const displayed = local ? clean(value) : publicString(value);
    return {
      pdf_page: page,
      printed_label: local ? data.label : publicString(data.label ?? ''),
      start,
      end: start + value.length,
      text: displayed,
      redacted: displayed !== value,
      layout: data.layout,
      blob_hash: link.hash,
      total_characters: data.raw.length,
    };
  }

  private checked(row: CitationRow, input: Assessment): EvidencePayload {
    const quotes: CheckedQuote[] = [];
    if (input.evidence.length) {
      const link = this.available(row);
      for (const quote of input.evidence) {
        const data = this.index.page(link, quote.page);
        const start = quote.start ?? data.raw.indexOf(quote.quote);
        ensure(
          start >= 0 &&
            data.raw.slice(start, start + quote.quote.length) === quote.quote &&
            (quote.start !== undefined || data.raw.indexOf(quote.quote, start + 1) < 0),
          'quote_span_mismatch',
          'Use an exact PDF excerpt and its physical page and offset.'
        );
        quotes.push({
          page: quote.page,
          start,
          end: start + quote.quote.length,
          quote: quote.quote,
          section: quote.section,
          layout: data.layout,
          hash: link.hash,
        });
      }
    }
    if (['supports', 'partial', 'contradicts'].includes(input.status))
      ensure(
        quotes.length,
        'assessment_requires_quote',
        'Attach the exact extract and physical page for this semantic assessment.'
      );
    const facts = parseFacts(row);
    return {
      reason: input.reason,
      issue: input.issue,
      quotes,
      scope: quotes.length
        ? quotes.every((quote) => quote.section === 'abstract')
          ? 'abstract'
          : 'full_text'
        : facts.availability,
    };
  }

  propose(citationId: string, input: Assessment) {
    ensure(this.modelAllowed(), 'local_review_required', 'Submit the assessment in the local review window.');
    const row = this.cite(citationId);
    return this.store.tx(() => {
      const audit = this.audit(row.audit_id);
      ensure(
        this.project(audit.project_id).current_audit === audit.id,
        'audit_superseded',
        'Use the current audit.'
      );
      ensure(
        ['needs_review', 'approved', 'exported'].includes(audit.state),
        'audit_not_open_for_review',
        'Use a current reviewable audit.'
      );
      this.assertRecordedIdentity(audit);
      const prior = this.evidence(row.id);
      const evidence = this.checked(row, input);
      if (prior?.assessment === input.status && stable(prior.payload) === stable(evidence)) {
        return {
          assessment_id: prior.id,
          citation_id: row.id,
          status: input.status,
          verified_spans: evidence.quotes.length,
          next: 'review_report',
        };
      }
      if (['approved', 'exported'].includes(audit.state)) this.expire(audit.id, 'assessment_replaced');
      if (this.decision(row.id))
        this.store.run(
          'INSERT INTO decisions VALUES (?,?,?,?,?,?,NULL)',
          id(),
          row.id,
          now(),
          'system',
          'hold',
          'Assessment changed after the previous decision.'
        );
      const evidenceId = id();
      this.store.run(
        'INSERT INTO evidence VALUES (?,?,?,?,?,?)',
        evidenceId,
        row.id,
        now(),
        'agent',
        input.status,
        json(evidence)
      );
      return {
        assessment_id: evidenceId,
        citation_id: row.id,
        status: input.status,
        verified_spans: evidence.quotes.length,
        next: 'review_report',
      };
    });
  }

  assessmentSummary(row: CitationRow) {
    const facts = parseFacts(row);
    const evidence = this.evidence(row.id);
    const decision = this.decision(row.id);
    const visual =
      evidence?.actor === 'agent' &&
      evidence.payload.quotes.some(
        (quote) => quote.section === 'table_figure' || quote.layout === 'visual_check'
      );
    const issue =
      facts.issue ??
      (evidence && evidence.assessment !== 'supports'
        ? (evidence.payload.issue ?? 'semantic_' + evidence.assessment)
        : null) ??
      (visual ? 'visual_confirmation_required' : null);
    return { facts, evidence, decision, issue };
  }

  view(auditId: string, offset: number, size: number, local = false) {
    const audit = this.audit(auditId);
    const rows = this.citations(auditId);
    const { result } = this.revision(audit.revision_id);
    const { rules } = this.style(audit.style_id);
    const preview = this.plan(auditId, false);
    const show = local || this.modelAllowed();
    const selected = rows.slice(offset, offset + size).map((row) => {
      const marker = result.markers[row.marker_index];
      const { facts, evidence, decision, issue } = this.assessmentSummary(row);
      const version = row.version_id ? this.catalog.version(row.version_id) : null;
      const sources = version ? this.catalog.records(version.id) : [];
      const fields = [
        'title',
        'authors',
        'year',
        'journal',
        'language',
        'volume',
        'pages',
        'identifiers',
      ] as const;
      const conflicts = fields.filter(
        (field) =>
          new Set(
            sources
              .filter((record) => record.bib[field] !== undefined)
              .map((record) => stable(record.bib[field]))
          ).size > 1
      );
      return {
        citation_id: row.id,
        position: row.marker_index + 1,
        claim_index: row.claim_index + 1,
        reference_index: row.ref_index + 1,
        location: marker
          ? { part: marker.paragraph, kind: result.scan.paragraphs[marker.paragraph].kind }
          : undefined,
        original: show && marker ? publicString(marker.original) : undefined,
        claim: show && marker ? publicString(marker.claims[row.claim_index]) : undefined,
        context: show && marker ? publicString(marker.context) : undefined,
        version_id: row.version_id,
        candidate_versions: facts.versions,
        availability: facts.availability,
        lookup: facts.lookup,
        publication_events: facts.publication,
        edition: version?.edition,
        conflicting_fields: conflicts,
        bibliographic_fields:
          show && version
            ? {
                title: publicString(version.bib.title),
                authors: version.bib.authors.map(publicString),
                year: version.bib.year,
                identifiers: version.bib.identifiers.filter((ref) => !['note', 'local'].includes(ref.type)),
                sources: sources.map((record) => ({
                  source: record.source,
                  retrieved: record.retrieved,
                  differences: fields.filter(
                    (field) =>
                      record.bib[field] !== undefined &&
                      stable(record.bib[field]) !== stable(version.bib[field])
                  ),
                })),
              }
            : undefined,
        relation_graph:
          version && show
            ? this.catalog
                .relationGraph(version.id)
                .map((node) => ({
                  version_id: node.version_id,
                  events: node.events.map((event) => ({
                    ...event,
                    detail: publicString(event.detail),
                    related: event.related.type === 'local' ? undefined : event.related,
                  })),
                }))
            : undefined,
        blob_hash: row.blob_hash,
        first_page: facts.link?.first_page,
        last_page: facts.link?.last_page,
        issue,
        recheck: facts.recheck,
        recheck_reason: facts.why,
        previous_citation_id: row.previous_id,
        assessment: evidence
          ? {
              status: evidence.assessment,
              scope: evidence.payload.scope,
              actor: evidence.actor,
              reason: show ? publicString(evidence.payload.reason) : undefined,
              quotes: evidence.payload.quotes.map(({ quote, ...span }) => ({
                ...span,
                quote: show ? publicString(quote) : undefined,
              })),
            }
          : null,
        decision: decision
          ? {
              action: decision.action,
              carried: !!decision.carried_from,
              actor: local ? clean(decision.actor) : undefined,
              reason: local ? clean(decision.reason) : undefined,
            }
          : null,
      };
    });
    return {
      audit_id: auditId,
      project_id: audit.project_id,
      state: audit.state,
      reason: audit.reason,
      markers: result.markers.length,
      citations: rows.length,
      distinct_cited_works: preview.works,
      preview_numbers: preview.numbers,
      ranking: rules.order,
      diagnostics: result.diagnostics,
      conversion: result.scan.conversion,
      checks: selected,
      next_cursor: offset + size < rows.length ? offset + size : null,
      next: audit.state === 'approved' || audit.state === 'exported' ? 'export_manuscript' : 'open_review',
    };
  }

  expire(auditId: string, reason: string) {
    this.store.run(
      "UPDATE approvals SET state='expired',reason=? WHERE audit_id=? AND state='valid'",
      reason,
      auditId
    );
    this.store.run(
      "UPDATE audits SET state='needs_review',reason=?,updated=? WHERE id=? AND state IN ('needs_review','approved','exported')",
      reason,
      now(),
      auditId
    );
  }

  fingerprint(auditId: string) {
    const audit = this.audit(auditId);
    const revision = this.revision(audit.revision_id).row;
    const { row: style, rules } = this.style(audit.style_id);
    const rows = this.citations(auditId).map((row) => {
      const facts = parseFacts(row);
      const version = row.version_id ? this.catalog.version(row.version_id) : null;
      const links = version ? this.catalog.activeLinks(version.id) : [];
      const liveCandidates = facts.ref
        ? this.catalog
            .find(facts.ref)
            .map((version) => version.id)
            .sort()
        : [];
      const publications = facts.versions.map((id) => ({ id, graph: this.catalog.relationGraph(id) }));
      return {
        id: row.id,
        version,
        facts,
        links,
        liveCandidates,
        publications,
        evidence: this.evidence(row.id),
        decision: this.decision(row.id),
      };
    });
    return sha(
      stable({
        audit: audit.id,
        revision: revision.input_hash,
        revisionId: revision.id,
        style: style.source_hash,
        rules,
        rows,
      })
    );
  }

  async review(
    auditId: string,
    displayFingerprint: string,
    actor: string,
    inputs: ReviewInput[],
    finalize: boolean,
    acknowledged: boolean
  ) {
    const audit = this.audit(auditId);
    await this.hooks.validateInputs(audit, false);
    this.assertRecordedIdentity(audit);
    const { rules } = this.style(audit.style_id);
    return this.store.tx(() => {
      ensure(
        this.project(audit.project_id).current_audit === auditId &&
          this.audit(auditId).state === 'needs_review',
        'audit_not_open_for_review',
        'Open the current audit awaiting review.'
      );
      ensure(
        this.fingerprint(auditId) === displayFingerprint,
        'review_inputs_changed',
        'Reload the review window and inspect the changes.'
      );
      const rows = this.citations(auditId);
      const mapped = new Map(inputs.map((input) => [input.citationId, input]));
      ensure(
        mapped.size === inputs.length &&
          [...mapped.keys()].every((key) => rows.some((row) => row.id === key)),
        'invalid_review_selection',
        'Choose a decision for a citation displayed in this review.'
      );
      for (const row of rows) {
        const input = mapped.get(row.id);
        if (!input) continue;
        this.mutable(row);
        if (input.assessment) {
          const evidence = this.checked(row, input.assessment);
          this.store.run(
            'INSERT INTO evidence VALUES (?,?,?,?,?,?)',
            id(),
            row.id,
            now(),
            'human',
            input.assessment.status,
            json(evidence)
          );
        }
        const info = this.assessmentSummary(row);
        ensure(
          input.action === 'approve' || compact(input.reason).length > 0,
          'review_reason_required',
          'Record a reason for the selected exception or change.'
        );
        if (input.action === 'approve')
          ensure(
            !info.issue &&
              (info.facts.availability === 'bibliography_only' ||
                (info.evidence?.assessment === 'supports' && info.evidence.payload.scope === 'full_text')),
            'unresolved_citation',
            'Add exact evidence, revise the citation, or record an explicit exception.'
          );
        if (input.action === 'exception')
          ensure(
            row.version_id &&
              !(
                rules.lab?.policy.requireFullText &&
                !['full_text', 'bibliography_only'].includes(info.facts.availability)
              ) &&
              !(
                rules.lab?.policy.allowRetractionException === false &&
                info.facts.issue === 'retracted_version'
              ) &&
              info.facts.issue !== 'protected_location' &&
              info.facts.issue !== 'style_holds_material' &&
              info.facts.issue !== 'ambiguous_pdf' &&
              !(
                (info.facts.availability === 'abstract_only' ||
                  info.evidence?.payload.scope === 'abstract') &&
                rules.abstractOnly === 'hold'
              ),
            'exception_unavailable',
            'Resolve the edition or protected document location first.'
          );
        if (input.action === 'exclude')
          ensure(
            info.facts.issue !== 'protected_location',
            'protected_document_range',
            'Remove the protected citation in the manuscript editor and rescan.'
          );
        this.store.run(
          'INSERT INTO decisions VALUES (?,?,?,?,?,?,NULL)',
          id(),
          row.id,
          now(),
          actor,
          input.action,
          input.reason
        );
      }
      if (!finalize) return { state: 'needs_review', saved: inputs.length };
      ensure(
        acknowledged,
        'approval_confirmation_required',
        'Confirm the current source and publication checks in the local form.'
      );
      ensure(
        rows.length &&
          rows.every((row) =>
            ['approve', 'exception', 'exclude'].includes(this.decision(row.id)?.action ?? '')
          ),
        'review_incomplete',
        'Record a decision for every citation before approving export.'
      );
      if (rules.lab?.policy.requirePublicationCheck)
        ensure(
          rows.every((row) => {
            const facts = parseFacts(row);
            return (
              this.decision(row.id)?.action === 'exclude' ||
              facts.availability === 'bibliography_only' ||
              (facts.lookup.some((value) => /^(?:pubmed|crossref):ok$/u.test(value)) &&
                facts.lookup.every(
                  (value) => !/:(?:blocked|temporary_failure|invalid_response|offline)$/u.test(value)
                ))
            );
          }),
          'publication_check_required',
          'Run the required publication checks before final approval.'
        );
      const result = this.revision(audit.revision_id).result;
      ensure(
        !result.diagnostics.some((code) =>
          [
            'duplicate_bibliography_label',
            'bibliography_multiline_paragraph',
            'bibliography_region_ambiguous',
          ].includes(code)
        ),
        'bibliography_requires_revision',
        'Correct the bibliography in the original editor and rescan.'
      );
      const approvalId = id();
      this.store.run(
        "INSERT INTO approvals VALUES (?,?,?,?,?,'valid',NULL)",
        approvalId,
        auditId,
        now(),
        actor,
        this.fingerprint(auditId)
      );
      this.store.run("UPDATE audits SET state='approved',reason=NULL,updated=? WHERE id=?", now(), auditId);
      return { state: 'approved', approval_id: approvalId, saved: inputs.length };
    });
  }

  plan(auditId: string, approved: boolean) {
    const audit = this.audit(auditId);
    const document = this.revision(audit.revision_id).result;
    const { rules } = this.style(audit.style_id);
    const rows = this.citations(audit.id);
    const markers = new Map<number, CitationRow[]>();
    const citations = new Map<string, Version>();
    const exchangeVersions = new Map<string, Version>();
    const works = new Set<string>();
    const ordered = [...rows].sort((a, b) => {
      if (rules.order !== 'body_then_captions') return a.ordinal - b.ordinal;
      const caption = (row: CitationRow) =>
        document.scan.paragraphs[document.markers[row.marker_index].paragraph].kind === 'caption' ? 1 : 0;
      return caption(a) - caption(b) || a.ordinal - b.ordinal;
    });
    for (const row of ordered) {
      if (approved && this.decision(row.id)?.action === 'exclude') continue;
      const values = markers.get(row.marker_index) ?? [];
      values.push(row);
      markers.set(row.marker_index, values);
      if (!row.version_id) continue;
      const version = this.catalog.version(row.version_id);
      works.add(version.workId);
      exchangeVersions.set(version.id, version);
      if (dispositionFor(version.bib, rules) === 'list') citations.set(version.id, version);
    }
    const versions = [...citations.values()];
    if (rules.citation === 'author_year') versions.sort((a, b) => alphabetical(a.bib, b.bib));
    const numbering = new Map(versions.map((version, i) => [version.id, i + 1]));
    const authorLabels = new Map<string, string>();
    const groups = new Map<string, Version[]>();
    if (rules.citation === 'author_year') {
      for (const version of versions) {
        const label = authorYear(version.bib);
        groups.set(label, [...(groups.get(label) ?? []), version]);
      }
      for (const [label, group] of groups)
        for (const [i, version] of group.entries()) {
          authorLabels.set(version.id, group.length === 1 ? label : label + String.fromCharCode(97 + i));
        }
    }
    const numbers: (number | number[] | null)[] = [];
    const edits: Edit[] = [];
    for (const [index, marker] of document.markers.entries()) {
      const selected = [...new Set((markers.get(index) ?? []).flatMap((row) => row.version_id ?? []))];
      const ranks = selected.flatMap((id) => numbering.get(id) ?? []);
      numbers.push(ranks.length === 1 ? ranks[0] : ranks.length ? ranks : null);
      const inline = selected
        .filter((id) => !numbering.has(id))
        .map((id) => bibliographyEntry(this.catalog.version(id).bib, rules));
      let formatted = ranks.length
        ? rules.citation === 'author_year'
          ? '(' + selected.flatMap((id) => authorLabels.get(id) ?? []).join('; ') + ')'
          : numericLabel(ranks, rules)
        : '';
      if (inline.length) formatted = [formatted, '(' + inline.join('; ') + ')'].filter(Boolean).join(' ');
      if (approved && marker.protected.length === 0)
        edits.push({
          paragraph: marker.paragraph,
          start: marker.start,
          end: marker.end,
          original: marker.original,
          text: formatted,
          fingerprint: marker.fingerprint,
        });
    }
    const bibliography = versions.map((version, index) => {
      const label = authorLabels.get(version.id);
      const year = version.bib.year;
      const output =
        label && year && /[a-z]$/u.test(label) && label !== authorYear(version.bib)
          ? { ...version.bib, year: year + label.at(-1) }
          : version.bib;
      return bibliographyEntry(output, rules, rules.citation === 'author_year' ? undefined : index + 1);
    });
    const plan: EditPlan = {
      hash: document.scan.hash,
      edits,
      bibliography,
      bibliographyParagraphs: document.bibliographyParagraphs,
    };
    return { numbers, works: works.size, versions, exchangeVersions: [...exchangeVersions.values()], plan };
  }

  publicationChecks(auditId: string) {
    return this.citations(auditId).map((row) => {
      const facts = parseFacts(row);
      const records = row.version_id ? this.catalog.records(row.version_id) : [];
      const successful = records
        .filter((record) => ['pubmed', 'crossref', 'openalex'].includes(record.source))
        .map((record) => ({ source: record.source, last_success: record.retrieved }));
      const status = facts.lookup.some((item) =>
        /:(?:blocked|temporary_failure|invalid_response|offline)$/u.test(item)
      )
        ? 'lookup_failed'
        : facts.lookup.some((item) => /^(?:pubmed|crossref):ok$/u.test(item))
          ? 'checked'
          : facts.lookup.some((item) => /:(?:not_found)$/u.test(item))
            ? 'unconfirmed'
            : 'unchecked';
      return {
        position: row.marker_index + 1,
        claim: row.claim_index + 1,
        reference: row.ref_index + 1,
        version_id: row.version_id,
        decision: this.decision(row.id)?.action ?? null,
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
            'SELECT id,state,created FROM exports WHERE audit_id=?',
            row.id
          ),
        })),
      next_cursor: rows.length > size ? offset + size : null,
    };
  }
}
