import { randomBytes } from 'node:crypto';
import { constants, existsSync } from 'node:fs';
import { copyFile, link, mkdtemp, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { z } from 'zod';
import { canonical, exactPath, inside, stableFile } from './files.js';
import { isDataFolder, offlineEnvironment, PRODUCT, setting } from './product.js';
import {
  clean,
  compact,
  date,
  ensure,
  failure,
  Fault,
  fromJson,
  id,
  isRefused,
  json,
  key,
  now,
  parse,
  sha,
  stable,
  VERSION,
} from './common.js';
import { Documents, MANUSCRIPT_MAX, assertOutputText } from '../documents/documents.js';
import { bytes, utf8 } from '../documents/xml.js';
import { Extractor } from '../indexing/extractor.js';
import { Indexer } from '../indexing/indexer.js';
import { EXTRACTOR, PDF_MAX, type PdfIdentity } from '../indexing/pdf-types.js';
import {
  Catalog,
  explicitReference,
  reference,
  sourceRecordSchema,
  type Reference,
  type Version,
} from '../providers/catalog.js';
import { parseExchange, writeExchange } from '../providers/exchange.js';
import { RemoteSources, type LiteratureSources, type Lookup, type Provider } from '../providers/remote.js';
import { Jobs } from '../storage/jobs.js';
import { Store, type Grant, type GrantRole, type Policy } from '../storage/store.js';
import {
  Audits,
  parseFacts,
  publicationStatus,
  publicString,
  selectedLink,
  type AuditRow,
  type CitationRow,
} from '../verification/audit.js';
import { planExport, type PlanRow } from '../verification/export-plan.js';
import { Judgments, type ItemInput, type Target } from '../verification/judgments.js';
import { analyze, type Manuscript } from '../verification/manuscript.js';
import {
  labRulesSchema,
  oralScience,
  rulesSchema,
  standardStyle,
  surnameOf,
  type Rules,
  unabbreviated,
} from '../verification/style.js';

const roleExtensions: Partial<Record<GrantRole, Set<string>>> = {
  manuscript: new Set(['.docx', '.doc', '.hwpx', '.hwp', '.md', '.markdown']),
  style: new Set(['.pdf', '.md', '.txt', '.json']),
  references: new Set(['.ris', '.bib', '.bibtex', '.xml', '.json']),
  note: new Set(['.md', '.txt']),
};
const STYLE_MAX = 12 * 1024 * 1024;
const IMPORT_MAX = 8 * 1024 * 1024;
const styleId = (rules: Rules, sourceHash: string | null, grantId?: string) =>
  sha(stable({ rules, sourceHash, grantId })).slice(0, 32);
/** One provider's answer as a review stores it. */
const lookupMark = (item: Lookup) => item.source + ':' + (item.deleted ? 'deleted' : item.status);
/** A citation row can be judged when one edition has one PDF. */
export const targetOf = (row: CitationRow): Target | null => {
  const facts = parseFacts(row);
  return facts.link && row.version_id
    ? { id: row.id, c: row.ordinal, version_id: row.version_id, link: facts.link }
    : null;
};
// A reference that cannot be listed keeps its marker as written in an export.
const unlisted = new Set([
  'reference_unresolved',
  'reference_unconfirmed',
  'doi_deleted_or_invalid',
  'ambiguous_reference',
  'retracted_version',
  'publication_concern',
  'style_holds_material',
]);

export class Engine {
  readonly documents: Documents;
  readonly extractor: Extractor;
  readonly catalog: Catalog;
  readonly jobs: Jobs;
  readonly index: Indexer;
  readonly judgments: Judgments;
  readonly audits: Audits;
  private readonly sources: LiteratureSources;

  constructor(
    readonly store: Store,
    assets: URL,
    sources?: LiteratureSources
  ) {
    this.extractor = new Extractor(assets);
    this.documents = new Documents(store.home, assets, (name) => store.privateFolder(name));
    this.catalog = new Catalog(store);
    this.jobs = new Jobs(store);
    this.index = new Indexer(store, this.jobs, this.catalog, this.extractor);
    this.judgments = new Judgments(store);
    this.sources = sources ?? new RemoteSources(store);
    this.audits = new Audits(store, this.jobs, this.catalog, this.index, this.judgments, {
      resolve: (ref, external, signal, projectId) => this.resolveForAudit(ref, external, signal, projectId),
    });
    this.jobs.kick();
  }

  static async open(
    assets: URL,
    options: { home: string; create?: boolean; sources?: LiteratureSources; projectDir?: string }
  ) {
    const store = await Store.open(options.home, options.create, options.projectDir);
    try {
      return new Engine(store, assets, options.sources);
    } catch (error) {
      store.close();
      throw error;
    }
  }

  async close() {
    await this.jobs.close();
    await this.extractor.close();
    this.store.close();
  }

  async doctor() {
    return {
      version: VERSION,
      node: process.versions.node,
      platform: process.platform,
      architecture: process.arch,
      ...this.store.about(),
      pdf_worker: EXTRACTOR,
      formats: await this.documents.doctor(),
      lookups: this.policy().externalMetadata,
      offline: this.offlineOnly(),
    };
  }

  offlineOnly() {
    return (
      offlineEnvironment() ||
      this.store.one<{ value: string }>("SELECT value FROM settings WHERE key='offline_only'")?.value === 'true'
    );
  }

  policy(): Policy {
    const policy = this.store.get<Policy>('policy');
    return { externalMetadata: !this.offlineOnly() && !!policy.externalMetadata };
  }

  /** Looking up the identifiers written in a manuscript, on or off for this project. */
  setLookups(on: boolean) {
    this.store.set('policy', { externalMetadata: on });
    return this.policy();
  }

  async localGrant(role: GrantRole, selected: string, projectDir?: string) {
    const kind = role === 'library' || role === 'output' ? 'directory' : 'file';
    let root = this.store.projectDir;
    if (!root && projectDir !== undefined) {
      root = await exactPath(projectDir, 'directory', 'outside_project');
    }
    const path = root ? await exactPath(selected, kind, 'outside_project') : await canonical(selected, kind);
    if (root) {
      ensure(
        inside(root, path) && !relative(root, path).split(sep).some(isDataFolder),
        'outside_project',
        'Use a file or directory inside the project, outside its review data folder.'
      );
    }
    ensure(
      !inside(this.store.home, path) &&
        (kind !== 'directory' ||
          !inside(path, this.store.home) ||
          (path === dirname(this.store.home) && isDataFolder(basename(this.store.home)))),
      'data_home_grant_overlap',
      'Keep project inputs and outputs outside the review data folder.'
    );
    const allowed = roleExtensions[role];
    ensure(
      !allowed || allowed.has(extname(path).toLowerCase()),
      'unsupported_grant_format',
      'Choose a supported file extension for this role.'
    );
    return this.store.tx(() => {
      const row = this.store.one<Grant>('SELECT * FROM grants WHERE role=? AND path=?', role, path);
      if (row) {
        this.store.run('UPDATE grants SET active=1 WHERE id=?', row.id);
        return row.id;
      }
      const grantId = id();
      this.store.run('INSERT INTO grants VALUES (?,?,?,?,?)', grantId, role, path, 1, now());
      return grantId;
    });
  }

  localRevoke(grantId: string) {
    const grant = this.store.grant(grantId);
    this.store.tx(() => {
      this.store.run('UPDATE grants SET active=0 WHERE id=?', grant.id);
      if (grant.role === 'references' || grant.role === 'note') this.catalog.relink(this.retireImport(grant.id));
      if (grant.role === 'library')
        this.store.run("UPDATE roots SET status='unindexed' WHERE id=?", grant.id);
    });
  }

  private importHash(grantId: string) {
    const row = this.store.one<{ value: string }>('SELECT value FROM settings WHERE key=?', 'import_hash:' + grantId);
    return row ? fromJson<string>(row.value) : undefined;
  }

  /** The caller reads the file again and only then relinks what was returned. */
  private changedImport(grantId: string, hash: string) {
    return this.importHash(grantId) !== hash ? this.store.tx(() => this.retireImport(grantId)) : [];
  }

  /** Drop what a bibliography or note said, before it is read again or once it is gone. */
  private retireImport(grantId: string) {
    this.store.run('DELETE FROM settings WHERE key=?', 'import_hash:' + grantId);
    const own = "source IN ('imported','note') AND (key=? OR substr(key,1,?)=?)";
    const args = [grantId, grantId.length + 1, grantId + ':'] as const;
    const versions = this.store.all<{ version_id: string }>('SELECT DISTINCT version_id FROM records WHERE ' + own, ...args);
    if (!versions.length) return [];
    this.store.run('DELETE FROM records WHERE ' + own, ...args);
    const affected = versions.map((row) => row.version_id);
    this.catalog.rebuild(affected);
    this.store.set('catalog_revision', id());
    return affected;
  }

  /**
   * Read again the bibliography files that changed since they were imported, and drop what
   * came from files that are gone. Returns those that could not be read.
   */
  async refreshImports() {
    const unreadable: string[] = [];
    for (const grant of this.store.all<Grant>("SELECT * FROM grants WHERE active=1 AND role IN ('references','note')")) {
      const hash = await this.inputHash(grant.id, grant.role, IMPORT_MAX);
      if (hash !== null && hash === this.importHash(grant.id)) continue;
      try {
        ensure(hash !== null, 'references_unavailable', 'Restore the file or forget it.');
        await this.importReferences(grant.id);
      } catch (error) {
        if (isRefused(error)) throw error;
        this.store.tx(() => this.catalog.relink(this.retireImport(grant.id)));
        unreadable.push(this.relativePath(grant.path));
      }
    }
    return unreadable;
  }

  /** Whether a bibliography or note this review relied on changed or was forgotten since. */
  private async importsChanged(auditId: string) {
    const { imports } = fromJson<{ imports?: [string, string][] }>(this.audits.snapshot(auditId)!.inputs);
    for (const [grantId, hash] of imports ?? []) {
      const role = this.store.one<Grant>('SELECT * FROM grants WHERE id=?', grantId)?.role;
      if (!role || (await this.inputHash(grantId, role, IMPORT_MAX)) !== hash) return true;
    }
    return false;
  }

  /** Project-relative path of a file, for the agent to open. */
  relativePath(path: string) {
    const root = this.store.projectDir ?? dirname(this.store.home);
    return relative(root, path).split(sep).join('/') || '.';
  }

  pdfPath(hash: string) {
    // A moved folder leaves its old paths behind until it is forgotten.
    const paths = this.index.paths(hash).map((item) => join(item.root, item.name));
    const found = paths.find((path) => existsSync(path)) ?? paths[0];
    if (found) return this.relativePath(found);
    return this.store.one("SELECT 1 FROM cache_files WHERE hash=? AND state='ready'", hash)
      ? this.relativePath(join(this.store.home, 'public-pdf', hash + '.pdf'))
      : null;
  }

  async importReferences(grantId: string) {
    const grant = this.store.grant(grantId);
    ensure(
      grant.role === 'references' || grant.role === 'note',
      'grant_required',
      'Specify a bibliography or note inside the project.'
    );
    const file = await stableFile(grant.path, IMPORT_MAX);
    const content = utf8(file.bytes);
    if (grant.role === 'note') {
      const label = basename(grant.path, extname(grant.path));
      const lines = content.split(/\r?\n/u);
      const heading = lines
        .find((line) => /^#\s+\S/u.test(line))
        ?.replace(/^#\s+/u, '')
        .trim();
      const value = (name: string) =>
        lines
          .find((line) => line.toLowerCase().startsWith(name + ':'))
          ?.slice(name.length + 1)
          .trim();
      const standard = /^(?:ISO|IEC|ASTM|KS|ANSI)\b/iu.test(label) || value('kind') === 'standard';
      const kind = standard ? 'standard' : 'other';
      const ids: Reference[] = [{ type: 'note', value: label }];
      for (const line of lines.slice(0, 20)) {
        const ref = explicitReference(line.trim());
        if (ref) ids.push(ref);
      }
      const retired = this.changedImport(grantId, file.hash);
      const version = this.catalog.save(
        {
          bib: {
            title: value('title') || heading || label,
            kind,
            authors: value('author') ? [value('author')!] : [],
            year: value('year') ?? (standard ? content.match(/\b(19|20)\d{2}\b/u)?.[0] : undefined),
            bibliographyOnly: standard || /^(?:true|yes)$/iu.test(value('bibliography_only') ?? ''),
            identifiers: ids,
          },
          key: grantId,
          events: [],
          edition: 'unknown',
        },
        'note',
        { distinct: !ids.some((ref) => !['local', 'note'].includes(ref.type)) }
      );
      this.store.tx(() => this.catalog.relink(retired));
      this.store.set('import_hash:' + grantId, file.hash);
      return { imported: 1, version_ids: [version.id], conflicts: 0, warnings: [] };
    }
    const extension = extname(grant.path).toLowerCase();
    const imported =
      extension === '.json'
        ? { records: parse(z.array(sourceRecordSchema).max(5000), JSON.parse(content)), warnings: [] }
        : parseExchange(content, extension === '.ris' ? 'ris' : extension === '.xml' ? 'xml' : 'bib');
    let conflicts = 0;
    const retired = this.changedImport(grantId, file.hash);
    const versions = this.store.tx(() => {
      this.store.grant(grantId, 'references');
      this.store.set('import_hash:' + grantId, file.hash);
      // Record keys are only unique within their own file.
      const stored = imported.records.map((record) =>
        this.catalog.put(
          {
            ...record,
            key: grantId + ':' + (record.key ?? sha(stable([record.bib, record.edition]))),
          },
          'imported',
          { conflict: () => conflicts++ }
        )
      );
      this.catalog.relink(retired);
      return stored;
    });
    return {
      imported: versions.length,
      version_ids: versions.slice(0, 50).map((item) => item.id),
      conflicts,
      warnings: imported.warnings.slice(0, 30).map(publicString),
    };
  }

  async prepareStyle(input: {
    preset?: 'journal_of_oral_science_2026_06' | 'numbered';
    grantId?: string;
    labRulesId?: string;
    rules?: Partial<Rules>;
    projectId?: string;
  }) {
    let sourceHash: string | null = null;
    let embedded: Partial<Rules> = {};
    let sourceType: string | null = null;
    if (input.grantId) {
      const grant = this.store.grant(input.grantId, 'style');
      const file = await stableFile(grant.path, STYLE_MAX);
      sourceHash = file.hash;
      sourceType = extname(grant.path).slice(1).toLowerCase();
      if (sourceType === 'json') embedded = JSON.parse(utf8(file.bytes)) as Partial<Rules>;
      else
        ensure(
          input.preset || input.rules?.journal,
          'style_rules_required',
          'Write the journal rules as a JSON file in the project and pass it as style.'
        );
    }
    const base = input.preset === 'journal_of_oral_science_2026_06' ? oralScience : standardStyle;
    const currentStyle = input.projectId ? this.audits.project(input.projectId).current_style : null;
    const labId =
      input.labRulesId ?? (currentStyle ? this.audits.style(currentStyle).rules.lab?.grantId : undefined);
    let lab: Rules['lab'];
    if (labId) {
      const granted = this.store.grant(labId, 'style');
      ensure(
        extname(granted.path).toLowerCase() === '.json',
        'invalid_lab_rules',
        'Select a structured JSON file for the lab policy.'
      );
      const file = await stableFile(granted.path, STYLE_MAX);
      lab = {
        sourceHash: file.hash,
        grantId: labId,
        policy: parse(labRulesSchema, JSON.parse(utf8(file.bytes))),
      };
    }
    const rules = parse(rulesSchema.strict(), { ...base, ...embedded, ...input.rules, lab });
    if (lab?.policy.abstractOnly === 'hold') rules.abstractOnly = 'hold';
    const prepared = styleId(rules, sourceHash, input.grantId);
    this.store.tx(() => {
      this.store.run(
        'INSERT OR IGNORE INTO styles VALUES (?,?,?,?,?)',
        prepared,
        now(),
        input.grantId ?? null,
        sourceHash,
        json(rules)
      );
      if (input.projectId) {
        const project = this.audits.project(input.projectId);
        if (project.current_style !== prepared && project.current_audit)
          this.audits.expire(project.current_audit, 'style_changed');
        this.store.run('UPDATE projects SET current_style=? WHERE id=?', prepared, project.id);
      }
    });
    const differences = Object.keys(rules).filter(
      (field) => stable(rules[field as keyof Rules]) !== stable(base[field as keyof Rules])
    );
    return {
      style_id: prepared,
      source_hash: sourceHash,
      source_type: sourceType,
      preset: input.preset ?? 'numbered',
      rule_fields_changed: differences,
      citation: rules.citation,
      style_engine: 'structured_rules',
      rules_source: sourceType === 'json' ? 'structured_file' : input.rules ? 'supplied_rules' : 'preset',
    };
  }

  async scanManuscript(grantId: string, projectId?: string) {
    const grant = this.store.grant(grantId, 'manuscript');
    const scan = await this.documents.scan(grant.path);
    const document = analyze(scan, (label) => this.catalog.notes(label).length > 0);
    ensure(
      document.markers.length <= 5000 && document.scan.paragraphs.length <= 40000,
      'manuscript_size_limit',
      'Split the manuscript into smaller working copies.'
    );
    return this.store.tx(() => {
      const existing = projectId
        ? this.audits.project(projectId)
        : (this.store.one<{ id: string; current_revision: string | null; current_audit: string | null }>(
            'SELECT id,current_revision,current_audit FROM projects WHERE grant_id=? ORDER BY created DESC LIMIT 1',
            grantId
          ) ?? this.continuedProject(document));
      const project = existing?.id ?? id();
      if (!existing)
        this.store.run("INSERT INTO projects VALUES (?,?,?,NULL,NULL,NULL,'{}')", project, now(), grantId);
      const prior = existing?.current_revision ? this.audits.revision(existing.current_revision) : null;
      const same =
        prior?.row.input_hash === scan.hash &&
        prior.row.grant_id === grantId &&
        stable(prior.result.markers) === stable(document.markers);
      const revision = same ? prior.row.id : id();
      if (!same) {
        if (existing?.current_audit) this.audits.expire(existing.current_audit, 'manuscript_changed');
        this.store.run(
          'INSERT INTO revisions VALUES (?,?,?,?,?,?)',
          revision,
          project,
          now(),
          grantId,
          scan.hash,
          json(document)
        );
        this.store.run(
          'UPDATE projects SET current_revision=?,grant_id=? WHERE id=?',
          revision,
          grantId,
          project
        );
        for (const entry of document.entries) {
          if (!entry.label) continue;
          const strong = entry.bib.identifiers;
          this.catalog.put(
            {
              bib: {
                ...entry.bib,
                identifiers: [...strong, { type: 'local', value: 'bibliography ' + entry.label }],
              },
              edition: 'unknown',
              events: [],
              key: revision + ':' + entry.label,
            },
            'manuscript',
            { distinct: !strong.length }
          );
        }
        // What the previous list guessed no longer adds to the versions it named.
        for (const versionId of prior ? this.catalog.listedIn(prior.row.id) : []) this.catalog.refresh(versionId);
      }
      return {
        project_id: project,
        revision_id: revision,
        format: scan.format,
        output_format: scan.outputFormat,
        markers: document.markers.length,
        protected_markers: document.markers.filter((marker) => marker.protected.length).length,
        bibliography_entries: document.entries.length,
        diagnostics: document.diagnostics,
        conversion: scan.conversion,
      };
    });
  }

  /** A renamed revision continues the project whose claims it mostly repeats. */
  private continuedProject(document: Manuscript) {
    const claims = (value: Manuscript) =>
      new Set(value.markers.flatMap((marker) => (marker.basis ?? []).map((item) => key(item.claim))));
    const wanted = claims(document);
    let best: { id: string; current_revision: string | null; current_audit: string | null } | undefined;
    let shared = 0;
    for (const project of this.store.all<{ id: string; current_revision: string; current_audit: string | null }>(
      'SELECT id,current_revision,current_audit FROM projects WHERE current_revision IS NOT NULL ORDER BY created DESC LIMIT 20'
    )) {
      const previous = claims(this.audits.revision(project.current_revision).result);
      const count = [...previous].filter((claim) => wanted.has(claim)).length;
      if (count > shared && count * 2 >= Math.min(previous.size, wanted.size)) {
        best = project;
        shared = count;
      }
    }
    return best;
  }

  private async saveLookups(lookup: Lookup[]) {
    return this.store.tx(() => {
      if (!this.policy().externalMetadata) return [];
      return lookup.flatMap((result) =>
        result.records.flatMap((record) => {
          const parsed = sourceRecordSchema.safeParse(record);
          return parsed.success ? [this.catalog.put(parsed.data, result.source)] : [];
        })
      );
    });
  }

  // 10.0000/ is the practice prefix: its made-up identifiers never leave the computer.
  private mayLookUp(ref: Reference) {
    if (!(this.sources instanceof RemoteSources)) return true;
    const made = (item: Reference) => item.type === 'doi' && item.value.startsWith('10.0000/');
    return !made(ref) && !this.catalog.find(ref).some((version) => version.bib.identifiers.some(made));
  }

  /** Only the identifier itself is sent, and only for DOI, PMID and PMCID. */
  private async resolveForAudit(ref: Reference, external: boolean, signal: AbortSignal, projectId?: string) {
    const normalized = reference(ref.type, ref.value);
    if (!normalized) return { ids: [], lookup: [] };
    const lookup =
      external && this.policy().externalMetadata && this.mayLookUp(normalized) && !signal.aborted
        ? await this.sources.resolve(normalized)
        : [];
    if (lookup.length) {
      ensure(!signal.aborted, 'job_interrupted', 'Resume the audit from its saved inputs.');
      await this.saveLookups(lookup);
      await this.resolveRelated(normalized, signal);
    }
    let ids = this.catalog.find(normalized);
    if (normalized.type === 'local' && normalized.value.startsWith('bibliography ') && projectId) {
      const revisionId = this.audits.project(projectId).current_revision;
      if (revisionId)
        ids = ids.filter((version) =>
          this.catalog.records(version.id).some((record) => record.key.startsWith(revisionId + ':'))
        );
    }
    return {
      ids,
      lookup: lookup.length ? lookup.map(lookupMark) : ['publication_status_unchecked'],
    };
  }

  private async resolveRelated(initial: Reference, signal: AbortSignal) {
    const visited = new Set(
      this.catalog
        .find(initial)
        .flatMap((version) => version.bib.identifiers.map((ref) => ref.type + ':' + ref.value))
    );
    visited.add(initial.type + ':' + initial.value);
    const pending = this.catalog
      .find(initial)
      .flatMap((version) =>
        this.catalog.events(version.id).map((event) => ({ ref: event.related, depth: 1 }))
      );
    let reads = 0;
    while (pending.length && reads < 6 && !signal.aborted && this.policy().externalMetadata) {
      const { ref, depth } = pending.shift()!;
      const key = ref.type + ':' + ref.value;
      if (visited.has(key) || !['pmid', 'doi', 'pmcid'].includes(ref.type) || !this.mayLookUp(ref)) continue;
      visited.add(key);
      reads++;
      const resolved = await this.sources.resolve(ref);
      ensure(!signal.aborted, 'job_interrupted', 'Resume the audit from its saved inputs.');
      await this.saveLookups(resolved);
      const versions = this.catalog.find(ref);
      for (const version of versions) {
        for (const identity of version.bib.identifiers) visited.add(identity.type + ':' + identity.value);
        if (depth < 2)
          pending.push(
            ...this.catalog.events(version.id).map((event) => ({ ref: event.related, depth: depth + 1 }))
          );
      }
    }
  }

  private versionSummary(version: Version) {
    const events = [...new Set(this.catalog.events(version.id).map((item) => item.kind))];
    const linked = this.catalog.activeLinks(version.id)[0];
    return compactObject({
      version: version.id,
      title: publicString(version.bib.title),
      authors: version.bib.authors.slice(0, 3).map(publicString),
      year: version.bib.year,
      ids: version.bib.identifiers
        .filter((ref) => !['note', 'local'].includes(ref.type))
        .map((ref) => ref.type + ':' + ref.value),
      edition: version.edition === 'unknown' ? undefined : version.edition,
      events: events.length ? events : undefined,
      pdf: linked ? this.pdfPath(linked.hash) : undefined,
    });
  }

  private requireLookups() {
    ensure(
      this.policy().externalMetadata,
      'lookups_off',
      'Online lookups are off. Turn them on with manage action lookups if the user agrees.'
    );
  }

  /** A DOI, PMID or PMCID the user asks about. */
  async resolveReference(value: string) {
    const ref = explicitReference(value) ?? (/^\d{1,10}$/u.test(value.trim()) ? reference('pmid', value) : null);
    ensure(ref, 'invalid_reference', 'Give a DOI, PMID or PMCID.');
    // With lookups off only the local library answers.
    const result = await this.resolveForAudit(ref, true, new AbortController().signal);
    return {
      versions: result.ids.map((item) => this.versionSummary(item)),
      lookup: result.lookup,
      ...(this.policy().externalMetadata ? {} : { lookups: 'off' }),
    };
  }

  /** Free-text literature search, only when the user asks for it. */
  async searchLiterature(query: string, size = 5) {
    const online = this.policy().externalMetadata;
    // OpenAlex is asked only with the user's own key.
    const asked: Provider[] = online
      ? ['pubmed', 'crossref', ...(setting('OPENALEX_KEY') ? (['openalex'] as const) : [])]
      : [];
    const remote = online ? await this.sources.search(publicString(query).slice(0, 300), asked, size, 0) : [];
    const imported = await this.saveLookups(remote);
    const local = this.catalog.search(query, 0, size);
    const all = new Map([...local, ...imported].map((version) => [version.id, version]));
    this.store.run(
      'INSERT INTO searches VALUES (?,?,?,?,?,NULL)',
      id(),
      now(),
      query,
      json(asked),
      json([...all.keys()])
    );
    return {
      candidates: [...all.values()].slice(0, 10).map((item) => this.versionSummary(item)),
      sources: remote.map(({ source, status }) => source + ':' + status),
      ...(online ? {} : { lookups: 'off' }),
    };
  }

  /** Fetch a public full text for one reference, only when the user asks for it. */
  async downloadPublic(versionId: string) {
    this.requireLookups();
    const version = this.catalog.version(versionId);
    const linked = this.catalog.activeLinks(versionId)[0];
    if (linked) return { status: 'already_have_pdf', pdf: this.pdfPath(linked.hash) };
    ensure(
      !version.bib.identifiers.some((item) => !this.mayLookUp(item)) && !version.bib.bibliographyOnly,
      'no_public_copy',
      'This reference has no public copy to fetch.'
    );
    const found = await this.sources.publicCopy(version.bib);
    if (!found.bytes) return { status: found.status };
    const hash = sha(found.bytes);
    const result = await this.extractor.extract(found.bytes, new AbortController().signal);
    this.store.tx(() => this.index.saveBlob(hash, result, true));
    const matches = this.store.one(
      "SELECT 1 FROM file_links WHERE hash=? AND version_id=? AND status IN ('matched','confirmed')",
      hash,
      versionId
    );
    if (!matches) return { status: 'identity_not_confirmed' };
    const directory = await this.store.privateFolder('public-pdf');
    const cachedPath = join(directory, hash + '.pdf');
    await writeFile(cachedPath, found.bytes, { mode: 0o600, flag: 'wx' }).catch((error) => {
      if (error.code !== 'EEXIST') throw error;
    });
    const cached = await stableFile(cachedPath, PDF_MAX, directory).catch(() => null);
    if (cached?.hash !== hash) this.store.run("UPDATE cache_files SET state='corrupt' WHERE hash=?", hash);
    ensure(cached?.hash === hash, 'public_cache_integrity_failed', 'Restore the review data folder and retry.');
    this.store.run(
      'INSERT OR REPLACE INTO cache_files VALUES (?,NULL,?,?)',
      hash,
      'ready',
      found.source ?? 'public_repository'
    );
    return { status: 'downloaded', pdf: this.pdfPath(hash) };
  }

  /** The inputs still match the review. Returns references whose notices could not be rechecked. */
  async validateAudit(audit: AuditRow, refreshPublication: boolean) {
    const invalidate = (code: string, recovery: string): never => {
      this.store.tx(() => this.audits.expire(audit.id, code));
      throw new Fault(code, recovery);
    };
    const project = this.audits.project(audit.project_id);
    if (
      project.current_audit !== audit.id ||
      project.current_revision !== audit.revision_id ||
      project.current_style !== audit.style_id
    )
      invalidate('audit_superseded', 'Call review again.');
    const rev = this.audits.revision(audit.revision_id).row;
    const manuscript = await this.inputHash(rev.grant_id, 'manuscript', MANUSCRIPT_MAX);
    ensure(manuscript !== null, 'manuscript_unavailable', 'The manuscript file cannot be read now.');
    if (manuscript !== rev.input_hash) invalidate('manuscript_changed', 'Call review again.');
    const changed = await this.changedRules(audit);
    if (changed) invalidate(changed, 'Call review again.');
    const rows = this.audits.citations(audit.id);
    for (const hash of new Set(rows.flatMap((row) => row.blob_hash ?? []))) {
      const state = await this.index.inspectBlob(hash);
      if (state === 'changed') invalidate('pdf_changed', 'Call review again.');
      ensure(state === 'ready', 'pdf_unavailable', 'A reviewed PDF cannot be read now.');
    }
    if (await this.importsChanged(audit.id)) invalidate('references_changed', 'Call review again.');
    if (rows.some((row) => !(this.judgments.latest(row.id)?.spans ?? []).every((span) => this.judgments.intact(span))))
      invalidate('evidence_changed', 'Call review again.');
    const unchecked: string[] = [];
    const rechecked: Record<string, { outcome: string; lookup: string[] }> = {};
    if (refreshPublication) {
      const roots = this.index.roots().map((root) => this.index.refresh(root.id));
      for (const jobId of roots) await this.jobs.wait(jobId);
      const online = this.policy().externalMetadata && !!fromJson<{ external?: boolean }>(audit.summary).external;
      for (const versionId of new Set(rows.flatMap((row) => row.version_id ?? []))) {
        const version = this.catalog.version(versionId);
        const ref = version.bib.identifiers.find((item) => item.type === 'pmid' || item.type === 'doi');
        if (!ref || !this.mayLookUp(ref)) continue;
        const statuses = online ? await this.sources.resolve(ref, true) : [];
        if (online) await this.saveLookups(statuses);
        const lookup = statuses.map(lookupMark);
        const status = publicationStatus(lookup);
        // Finding nothing now is no more a check than failing to ask.
        if (status !== 'checked') unchecked.push(ref.type + ':' + ref.value);
        const outcome = status === 'checked' ? 'rechecked' : status === 'unchecked' ? 'not_rechecked' : status;
        rechecked[versionId] = { outcome, lookup };
      }
    }
    try {
      this.audits.assertRecordedIdentity(audit);
    } catch (error) {
      const issue = failure(error);
      invalidate(issue.code, 'Call review again.');
    }
    return { unchecked, rechecked };
  }

  private async inputHash(grantId: string, role: GrantRole, max: number) {
    try {
      const grant = this.store.grant(grantId, role);
      return (await stableFile(grant.path, max)).hash;
    } catch (error) {
      if (isRefused(error)) throw error;
      return null;
    }
  }

  /** Whether the style file or the lab rules are no longer what the review used. */
  private async changedRules(audit: AuditRow) {
    const { row: style, rules } = this.audits.style(audit.style_id);
    if (style.grant_id) {
      const hash = await this.inputHash(style.grant_id, 'style', STYLE_MAX);
      ensure(hash !== null, 'style_unavailable', 'The style file cannot be read now.');
      if (hash !== style.source_hash) return 'style_changed';
    }
    if (rules.lab) {
      const hash = await this.inputHash(rules.lab.grantId, 'style', STYLE_MAX);
      ensure(hash !== null, 'lab_rules_unavailable', 'The lab rules file cannot be read now.');
      if (hash !== rules.lab.sourceHash) return 'lab_rules_changed';
    }
    return null;
  }

  /** Before recording: the manuscript, the rules and the PDFs being judged are still the reviewed ones. */
  async checkJudging(audit: AuditRow, targets: Target[]) {
    const rev = this.audits.revision(audit.revision_id).row;
    ensure(
      (await this.inputHash(rev.grant_id, 'manuscript', MANUSCRIPT_MAX)) === rev.input_hash,
      'manuscript_changed',
      'Call review again.'
    );
    const changed = await this.changedRules(audit);
    if (changed) {
      this.store.tx(() => this.audits.expire(audit.id, changed));
      throw new Fault(changed, 'Call review again.');
    }
    if (await this.importsChanged(audit.id)) {
      this.store.tx(() => this.audits.expire(audit.id, 'references_changed'));
      throw new Fault('references_changed', 'Call review again.');
    }
    for (const target of new Map(targets.map((item) => [item.link.hash, item])).values()) {
      ensure((await this.index.inspectBlob(target.link.hash)) === 'ready', 'pdf_changed', 'Call review again.');
      ensure(
        stable(selectedLink(this.catalog.activeLinks(target.version_id))) === stable(target.link),
        'pdf_link_changed',
        'Call review again.'
      );
    }
  }

  /** One line naming a reference for the chat. */
  referenceLabel(versionId: string, length = 70) {
    const { bib } = this.catalog.version(versionId);
    // Details read only from a PDF or an older list are a guess; the identifier is what was written.
    if (!this.catalog.described(versionId))
      return bib.identifiers.flatMap((ref) => (ref.type === 'local' ? [] : ref.type + ':' + ref.value)).join(' ');
    const first = bib.authors[0];
    const names = first ? surnameOf(first) + (bib.authors.length > 1 ? ' et al.' : '') : '';
    const title = bib.title.length > length ? bib.title.slice(0, length - 3) + '...' : bib.title;
    return publicString([names, bib.year, title].filter(Boolean).join(' '));
  }

  /**
   * Write a new copy with the settled citations, the exchange files and a full record of
   * the judgments. The original is never modified and existing files are never replaced.
   */
  async export(auditId: string, outputId: string, formats: ('manuscript' | 'ris' | 'bib')[], rev?: number) {
    const audit = this.audits.audit(auditId);
    const output = this.store.grant(outputId, 'output');
    // Which folder this is now, so that a replaced one is noticed before anything is published.
    await exactPath(output.path, 'directory');
    const folder = await stat(output.path, { bigint: true });
    const wanted = [...new Set(formats)].sort();
    ensure(wanted.length, 'empty_export', 'Choose manuscript, ris or bib.');
    const { unchecked, rechecked } = await this.validateAudit(audit, true);
    const snapshot = this.audits.snapshot(auditId)!;
    // Judgments recorded while the files were being checked are not what was asked for, and
    // nothing is written to a folder that is no longer granted.
    const current = () => {
      ensure(
        this.audits.snapshot(auditId)!.generation === (rev ?? snapshot.generation),
        'stale_revision',
        'Use the rev from your last review or record.'
      );
      this.store.grant(outputId, 'output');
    };
    const sameFolder = async () => {
      current();
      await exactPath(output.path, 'directory');
      const info = await stat(output.path, { bigint: true });
      ensure(info.dev === folder.dev && info.ino === folder.ino, 'output_changed', 'Choose the output folder again.');
    };
    current();
    const fingerprint = this.audits.fingerprint(auditId);
    const repeated = await this.earlierExport(audit.id, outputId, snapshot.generation, fingerprint, wanted, rechecked);
    if (repeated) {
      // Reading those files took time. The review, the grant and the folder must still be the same.
      await this.validateAudit(audit, false);
      await sameFolder();
      current();
      ensure(
        this.audits.project(audit.project_id).current_audit === audit.id &&
          this.audits.fingerprint(audit.id) === fingerprint,
        'review_inputs_changed',
        'Call review again.'
      );
      return repeated;
    }
    const exportId = id();
    const prefix = PRODUCT + '-' + exportId.slice(0, 8);
    const staging = await mkdtemp(join(output.path, '.' + PRODUCT + '-'));
    const published = new Map<string, { hash: string; size: number }>();
    this.store.run(
      "INSERT INTO exports VALUES (?,?,?,?,?,?,'staging','{}',NULL)",
      exportId,
      audit.id,
      outputId,
      now(),
      snapshot.generation,
      fingerprint
    );
    try {
      const { row: revision, result } = this.audits.revision(audit.revision_id);
      const { rules } = this.audits.style(audit.style_id);
      const rows = this.audits.citations(audit.id);
      const planned = planExport(
        result,
        rules,
        rows.map((row): PlanRow => {
          const facts = parseFacts(row);
          return {
            c: row.ordinal,
            marker: row.marker_index,
            ref: facts.ref,
            version: row.version_id ? this.catalog.version(row.version_id) : null,
            blocked: facts.issue && unlisted.has(facts.issue) ? facts.issue : null,
          };
        }),
        (versionId) => this.catalog.records(versionId).every((record) => record.source === 'manuscript')
      );
      const artifacts: { extension: string; content: Uint8Array; unchanged?: boolean }[] = [];
      const source = this.store.grant(revision.grant_id, 'manuscript');
      let validation: object | null = null;
      if (wanted.includes('manuscript') && planned.rewrite) {
        const copy = await this.documents.apply(source.path, result.scan, planned.plan);
        artifacts.push({ extension: copy.extension, content: copy.data });
        validation = copy.validation;
      } else if (wanted.includes('manuscript')) {
        // Nothing can safely be rewritten, so the copy is the manuscript as it stands.
        const original = await stableFile(source.path, MANUSCRIPT_MAX);
        ensure(original.hash === revision.input_hash, 'manuscript_changed', 'Call review again.');
        const extension = extname(source.path).slice(1).toLowerCase();
        artifacts.push({ extension, content: original.bytes, unchanged: true });
      }
      const warnings: string[] = [];
      for (const extension of wanted.filter((item): item is 'ris' | 'bib' => item !== 'manuscript')) {
        const exchange = writeExchange(
          planned.exchange.map((version) => version.bib),
          extension
        );
        artifacts.push({ extension, content: bytes(clean(exchange.text)) });
        warnings.push(...exchange.warnings.map(clean));
      }
      // Some titles, such as BMJ Open, are their own abbreviation: a provider's word is enough for that.
      const fullNames = [
        ...new Set(
          planned.versions.flatMap((version) =>
            this.catalog
              .records(version.id)
              .some((record) => ['pubmed', 'crossref'].includes(record.source) && record.bib.journalAbbreviation)
              ? []
              : (unabbreviated(version.bib, rules) ?? [])
          )
        ),
      ];
      const claims = rows.map((row) => this.claimRecord(row, result));
      const lab = rules.lab?.policy;
      const labUnmet = lab
        ? rows.flatMap((row) =>
            unmetLabRules(lab, parseFacts(row), this.judgments.latest(row.id)?.coverage).map((rule) => [
              row.ordinal,
              rule,
            ])
          )
        : [];
      // A standard listed from its note has nothing to judge.
      const judged = rows.filter((row) => parseFacts(row).availability !== 'bibliography_only');
      const verdicts: Record<string, number> = {};
      const notJudged: [number, string][] = [];
      for (const row of judged) {
        const verdict = this.judgments.latest(row.id)?.verdict;
        if (verdict) verdicts[verdict] = (verdicts[verdict] ?? 0) + 1;
        // Citations kept as written are listed with their reason among the unresolved.
        else if (!planned.unresolved.some((item) => item.c.includes(row.ordinal))) {
          const facts = parseFacts(row);
          notJudged.push([row.ordinal, facts.issue ?? facts.availability]);
        }
      }
      const unverified = rows.flatMap((row) =>
        (this.judgments.latest(row.id)?.spans ?? [])
          .filter((span) => span.verification !== 'text_verified')
          .map((span) => [row.ordinal, span.page, span.cause])
      );
      const files = artifacts.map((item) => ({
        file: prefix + '.' + item.extension,
        sha256: sha(item.content),
      }));
      const report = {
        export_id: exportId,
        created: date(now()),
        judged_by: 'chat agent; not a human approval',
        manuscript: { file: this.relativePath(source.path), sha256: result.scan.hash },
        files,
        numbering: planned.rewrite ? 'renumbered' : 'unchanged',
        unchanged_because: planned.kept,
        unresolved_markers: planned.unresolved,
        uncited_entries_kept: planned.uncited,
        verdicts,
        not_judged: notJudged,
        claims,
        publication_checks: this.audits.publicationChecks(audit.id).map((check) => ({
          ...check,
          // What the review found, and whether this export could look again.
          at_export: (check.version_id && rechecked[check.version_id]?.outcome) || 'not_rechecked',
          at_export_lookup: (check.version_id && rechecked[check.version_id]?.lookup) || [],
        })),
        publication_not_rechecked: unchecked,
        journals_not_abbreviated: fullNames,
        lab_rules_unmet: lab ? labUnmet : undefined,
        manuscript_validation: validation,
        layout_checked: false,
        conversion: result.scan.conversion,
        warnings,
      };
      artifacts.push({ extension: 'json', content: bytes(clean(JSON.stringify(report, null, 2)) + '\n') });
      for (const item of artifacts) {
        const own = item.unchanged || item.extension === result.scan.outputFormat;
        assertOutputText(item.content, item.extension, own ? null : undefined);
        await writeFile(join(staging, prefix + '.' + item.extension), item.content, { mode: 0o600, flag: 'wx' });
      }
      await this.validateAudit(audit, false);
      for (const item of artifacts) {
        const filename = prefix + '.' + item.extension;
        const destination = join(output.path, filename);
        await sameFolder();
        const staged = join(staging, filename);
        try {
          await link(staged, destination);
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (!['EPERM', 'EOPNOTSUPP', 'ENOTSUP', 'EXDEV', 'ENOSYS'].includes(code ?? '')) throw error;
          await copyFile(staged, destination, constants.COPYFILE_EXCL);
        }
        published.set(destination, { hash: sha(item.content), size: item.content.length });
        ensure(
          (await stableFile(destination, MANUSCRIPT_MAX, output.path)).hash === sha(item.content),
          'written_file_changed',
          'Retry in a locally writable output folder.'
        );
      }
      await this.validateAudit(audit, false);
      const summary = {
        files: artifacts
          .filter((item) => item.extension !== 'json')
          .map((item) => this.relativePath(join(output.path, prefix + '.' + item.extension))),
        report: this.relativePath(join(output.path, prefix + '.json')),
        numbering: report.numbering,
        ...(planned.kept.length ? { unchanged_because: planned.kept } : {}),
        references: planned.versions.length,
        verdicts,
        ...(notJudged.length ? { not_judged: notJudged } : {}),
        ...(planned.unresolved.length
          ? { unresolved: planned.unresolved.flatMap((item) => item.c.map((c) => [c, item.reason])) }
          : {}),
        ...(unverified.length ? { unverified } : {}),
        ...(planned.uncited.length ? { uncited_entries: planned.uncited } : {}),
        ...(unchecked.length ? { publication_not_rechecked: unchecked } : {}),
        ...(fullNames.length ? { journals_not_abbreviated: fullNames } : {}),
        ...(labUnmet.length ? { lab_rules_unmet: labUnmet } : {}),
      };
      await sameFolder();
      this.store.tx(() => {
        current();
        ensure(
          this.audits.project(audit.project_id).current_audit === audit.id &&
            this.audits.fingerprint(audit.id) === fingerprint,
          'review_inputs_changed',
          'Call review again.'
        );
        this.store.run(
          "UPDATE exports SET state='exported',manifest=? WHERE id=?",
          json({ wanted, rechecked, summary, files: [...published].map(([path, value]) => [path, value.hash]) }),
          exportId
        );
        this.store.run("UPDATE audits SET state='exported',updated=? WHERE id=?", now(), audit.id);
      });
      return summary;
    } catch (error) {
      for (const [path, artifact] of published) {
        const current = await stableFile(path, artifact.size, output.path).catch(() => null);
        if (current?.hash === artifact.hash) await unlink(path).catch(() => {});
      }
      this.store.run("UPDATE exports SET state='failed',error=? WHERE id=?", failure(error).code, exportId);
      throw error;
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }

  /** The same export asked again returns the same files while they are intact. */
  private async earlierExport(
    auditId: string,
    outputId: string,
    generation: number,
    fingerprint: string,
    wanted: string[],
    rechecked: object
  ) {
    const rows = this.store.all<{ manifest: string }>(
      "SELECT manifest FROM exports WHERE audit_id=? AND grant_id=? AND generation=? AND fingerprint=? AND state='exported' ORDER BY created DESC",
      auditId,
      outputId,
      generation,
      fingerprint
    );
    for (const row of rows) {
      const saved = fromJson<{ wanted: string[]; rechecked?: object; summary: object; files: [string, string][] }>(
        row.manifest
      );
      // A report saying the notices were rechecked is not handed out again when they were not.
      if (stable(saved.wanted) !== stable(wanted) || stable(saved.rechecked ?? {}) !== stable(rechecked)) continue;
      const intact = await Promise.all(
        saved.files.map(async ([path, hash]) => (await stableFile(path, MANUSCRIPT_MAX).catch(() => null))?.hash === hash)
      );
      if (intact.every(Boolean)) return saved.summary;
    }
    return null;
  }

  private claimRecord(row: CitationRow, document: Manuscript) {
    const facts = parseFacts(row);
    const marker = document.markers[row.marker_index]!;
    const judgment = this.judgments.latest(row.id);
    const scope =
      judgment?.search_id != null
        ? this.store.one<{ origin: string; scope: string }>(
            'SELECT origin,scope FROM searches_v2 WHERE id=?',
            judgment.search_id
          )
        : undefined;
    const notes = this.store.all<{ at: number; message: string }>(
      'SELECT at,message FROM chat_notes WHERE citation_id=? ORDER BY id',
      row.id
    );
    return compactObject({
      c: row.ordinal,
      marker: marker.original,
      claim: marker.basis?.[row.claim_index]?.claim ?? marker.claims[row.claim_index]!,
      reference: row.version_id ? this.referenceLabel(row.version_id) : (facts.ref?.value ?? null),
      pdf: facts.link ? this.pdfPath(facts.link.hash) : undefined,
      status: facts.issue ?? undefined,
      publication: facts.publication.length ? facts.publication : undefined,
      verdict: judgment?.verdict ?? 'not_judged',
      reason: judgment?.reason,
      issues: judgment ? fromJson<string[]>(judgment.issues) : undefined,
      purpose: judgment?.purpose ?? undefined,
      coverage: judgment?.coverage,
      carried_from_earlier_revision: judgment?.actor === 'carry' ? true : undefined,
      evidence: judgment?.spans.map((span) =>
        compactObject({
          page: span.page,
          role: span.role,
          section: span.section,
          quote: span.quote,
          text_verified: span.verification === 'text_verified',
          why_unverified: span.cause ?? undefined,
        })
      ),
      search: scope ? { by: scope.origin, ...fromJson<object>(scope.scope) } : undefined,
      said_in_chat: notes.length
        ? notes.map((note) => ({ at: date(note.at), message: note.message, source: 'relayed_from_chat' }))
        : undefined,
    });
  }
}

/** Lab rules do not hold an export back. It says which claims fall short of them. */
function unmetLabRules(
  lab: NonNullable<Rules['lab']>['policy'],
  facts: ReturnType<typeof parseFacts>,
  coverage: string | undefined
) {
  if (facts.availability === 'bibliography_only') return [];
  const unmet: string[] = [];
  if (lab.requireFullText && facts.availability !== 'full_text') unmet.push('full_text');
  if (lab.abstractOnly === 'hold' && (facts.availability === 'abstract_only' || coverage === 'abstract_only'))
    unmet.push('abstract_only');
  const checked =
    facts.lookup.some((value) => /^(?:pubmed|crossref):ok$/u.test(value)) &&
    facts.lookup.every((value) => !/:(?:blocked|temporary_failure|invalid_response|offline)$/u.test(value));
  if (lab.requirePublicationCheck && !checked) unmet.push('publication_check');
  return unmet;
}

/** Drop absent fields so records stay small. */
export function compactObject<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
}
