import { constants } from 'node:fs';
import { copyFile, link, mkdtemp, rm, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { z } from 'zod';
import { canonical, exactPath, inside, privateDir, stableFile } from './files.js';
import {
  clean,
  compact,
  ensure,
  failure,
  Fault,
  fromJson,
  id,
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
import { EXTRACTOR, PDF_MAX } from '../indexing/pdf-types.js';
import {
  Catalog,
  explicitReference,
  reference,
  sourceRecordSchema,
  type Bib,
  type Reference,
  type Version,
} from '../providers/catalog.js';
import { parseExchange, writeExchange } from '../providers/exchange.js';
import { RemoteSources, type LiteratureSources, type Lookup, type Provider } from '../providers/remote.js';
import { Jobs } from '../storage/jobs.js';
import { Store, type Grant, type GrantRole, type Policy } from '../storage/store.js';
import { Audits, publicString, type AuditRow } from '../verification/audit.js';
import { analyze } from '../verification/manuscript.js';
import {
  labRulesSchema,
  oralScience,
  rulesSchema,
  standardStyle,
  type Rules,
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
type Approval = { id: string; fingerprint: string; actor: string; created: number };

export class Engine {
  readonly documents: Documents;
  readonly extractor: Extractor;
  readonly catalog: Catalog;
  readonly jobs: Jobs;
  readonly index: Indexer;
  readonly audits: Audits;
  private readonly sources: LiteratureSources;

  constructor(
    readonly store: Store,
    assets: URL,
    sources?: LiteratureSources
  ) {
    this.extractor = new Extractor(assets);
    this.documents = new Documents(store.home, assets);
    this.catalog = new Catalog(store);
    this.jobs = new Jobs(store);
    this.index = new Indexer(store, this.jobs, this.catalog, this.extractor);
    this.sources = sources ?? new RemoteSources(store);
    this.audits = new Audits(store, this.jobs, this.catalog, this.index, {
      resolve: (ref, external, fullText, signal, projectId) =>
        this.resolveForAudit(ref, external, fullText, signal, projectId),
      validateInputs: (audit, refresh) => this.validateAudit(audit, refresh),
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
      policy: this.store.get<Policy>('policy'),
      next: 'project_status',
    };
  }

  offlineOnly() {
    return (
      this.store.one<{ value: string }>("SELECT value FROM settings WHERE key='offline_only'")?.value ===
      'true'
    );
  }

  policy() {
    const policy = this.store.get<Policy>('policy');
    return this.offlineOnly() ? { ...policy, externalMetadata: false, publicFullText: false } : policy;
  }

  policyStamp() {
    return (
      this.store.one<{ value: string }>("SELECT value FROM settings WHERE key='policy_revision'")?.value ??
      'initial'
    );
  }

  localPolicy(policy: Policy) {
    const next = this.offlineOnly() ? { ...policy, externalMetadata: false, publicFullText: false } : policy;
    this.store.tx(() => {
      if (stable(this.policy()) === stable(next)) return;
      this.store.set('policy', next);
      this.store.set('policy_revision', id());
      this.store.run('DELETE FROM requests WHERE result IS NOT NULL');
    });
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
        inside(root, path) && !relative(root, path).toLowerCase().split(sep).includes('.med-ref'),
        'outside_project',
        'Use a file or directory inside the project, outside .med-ref.'
      );
    }
    ensure(
      !inside(this.store.home, path) &&
        (kind !== 'directory' ||
          !inside(path, this.store.home) ||
          (path === dirname(this.store.home) && basename(this.store.home).toLowerCase() === '.med-ref')),
      'data_home_grant_overlap',
      'Keep project inputs and outputs outside .med-ref.'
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
      if (grant.role === 'library')
        this.store.run("UPDATE roots SET status='unindexed' WHERE id=?", grant.id);
    });
  }

  projectStatus(offset = 0, size = 30) {
    const grants = this.store.all<{ id: string; role: GrantRole; path: string; ordinal: number }>(
      'SELECT id,role,path,ROW_NUMBER() OVER (PARTITION BY role ORDER BY created,id) ordinal FROM grants WHERE active=1 ORDER BY created,id LIMIT ? OFFSET ?',
      size + 1,
      offset
    );
    const projects = this.store.all<{ project_id: string; audit_id: string | null }>(
      'SELECT id project_id, current_audit audit_id FROM projects ORDER BY created DESC, id LIMIT ? OFFSET ?',
      size + 1,
      offset
    );
    return {
      ...this.store.about(),
      policy: this.policy(),
      projects: projects.slice(0, size),
      grants: grants.slice(0, size).map((row) => ({
        grant_id: row.id,
        role: row.role,
        ordinal: row.ordinal,
        extension: row.role === 'library' || row.role === 'output' ? null : extname(row.path).toLowerCase(),
      })),
      roots: this.index
        .roots()
        .slice(offset, offset + size)
        .map((root) => ({ root_id: root.id, status: root.status, recursive: !!root.recursive })),
      next_cursor: grants.length > size || projects.length > size ? offset + size : null,
      next: 'register_library',
    };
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
      return { imported: 1, version_ids: [version.id], warnings: [], next: 'scan_manuscript' };
    }
    const extension = extname(grant.path).toLowerCase();
    const imported =
      extension === '.json'
        ? { records: parse(z.array(sourceRecordSchema).max(5000), JSON.parse(content)), warnings: [] }
        : parseExchange(content, extension === '.ris' ? 'ris' : extension === '.xml' ? 'xml' : 'bib');
    const versions = this.store.tx(() => {
      this.store.grant(grantId, 'references');
      return imported.records.map((record) => this.catalog.put(record, 'imported'));
    });
    return {
      imported: versions.length,
      version_ids: versions.slice(0, 50).map((item) => item.id),
      ambiguous: versions.filter((item) =>
        item.bib.identifiers.some((ref) => this.catalog.find(ref).length > 1)
      ).length,
      warnings: imported.warnings.slice(0, 30).map(publicString),
      next: 'resolve_reference',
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
          'Read the selected guidelines and supply the structured journal rules.'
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
      next: 'start_audit',
    };
  }

  async styleContext(grantId: string, page: number, offset: number, size: number) {
    ensure(
      this.audits.modelAllowed(),
      'local_review_required',
      'Read the selected rules locally in the project.'
    );
    const grant = this.store.grant(grantId, 'style');
    const file = await stableFile(grant.path, STYLE_MAX);
    let text: string;
    let pages = 1;
    if (extname(grant.path).toLowerCase() === '.pdf') {
      const pdf = await this.extractor.extract(file.bytes);
      pages = pdf.pages.length;
      ensure(page <= pages, 'invalid_page', 'Select a physical page within the rules document.');
      text = pdf.pages[page - 1].raw;
    } else {
      ensure(page === 1, 'invalid_page', 'Use page 1 for a text rules file.');
      text = utf8(file.bytes);
    }
    ensure(
      this.audits.modelAllowed(),
      'local_review_required',
      'Read the selected rules locally in the project.'
    );
    return {
      page,
      pages,
      source_hash: file.hash,
      offset,
      text: publicString(text.slice(offset, offset + size)),
      next_cursor: offset + size < text.length ? offset + size : null,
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
      if (projectId) this.audits.project(projectId);
      const existing = projectId
        ? this.audits.project(projectId)
        : this.store.one<{ id: string; current_revision: string | null; current_audit: string | null }>(
            'SELECT id,current_revision,current_audit FROM projects WHERE grant_id=? ORDER BY created DESC LIMIT 1',
            grantId
          );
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
        next: 'prepare_style',
      };
    });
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

  private async resolveForAudit(
    ref: Reference,
    external: boolean,
    fullText: boolean,
    signal: AbortSignal,
    projectId?: string
  ) {
    const normalized = reference(ref.type, ref.value);
    if (!normalized) return { ids: [], lookup: [] };
    const synthetic =
      (normalized.type === 'doi' && normalized.value.startsWith('10.0000/')) ||
      this.catalog
        .find(normalized)
        .some((version) =>
          version.bib.identifiers.some((id) => id.type === 'doi' && id.value.startsWith('10.0000/'))
        );
    const externalAllowed = (!synthetic || !(this.sources instanceof RemoteSources)) && !signal.aborted;
    const lookup =
      external && this.policy().externalMetadata && externalAllowed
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
    let availability: string | undefined;
    if (
      ids.length === 1 &&
      fullText &&
      this.policy().publicFullText &&
      externalAllowed &&
      !this.catalog.activeLinks(ids[0].id).length &&
      !ids[0].bib.bibliographyOnly
    ) {
      const found = await this.sources.publicCopy(ids[0].bib);
      availability = found.status;
      if (found.bytes && this.policy().publicFullText && !signal.aborted) {
        try {
          const hash = sha(found.bytes);
          const result = await this.extractor.extract(found.bytes, signal);
          this.store.tx(() => this.index.saveBlob(hash, result, true));
          const matches = this.store.one(
            "SELECT 1 FROM file_links WHERE hash=? AND version_id=? AND status IN ('matched','confirmed')",
            hash,
            ids[0].id
          );
          if (matches && this.policy().publicFullText) {
            const directory = await privateDir(join(this.store.home, 'public-pdf'));
            const cachedPath = join(directory, hash + '.pdf');
            await writeFile(cachedPath, found.bytes, { mode: 0o600, flag: 'wx' }).catch((error) => {
              if (error.code !== 'EEXIST') throw error;
            });
            const cached = await stableFile(cachedPath, PDF_MAX, directory).catch(() => null);
            if (cached?.hash !== hash)
              this.store.run("UPDATE cache_files SET state='corrupt' WHERE hash=?", hash);
            ensure(
              cached?.hash === hash,
              'public_cache_integrity_failed',
              'Retry after restoring the med-ref cache directory.'
            );
            this.store.run(
              'INSERT OR REPLACE INTO cache_files VALUES (?,NULL,?,?)',
              hash,
              'ready',
              found.source ?? 'public_repository'
            );
          } else availability = 'identity_not_confirmed';
        } catch (error) {
          availability = failure(error).code;
        }
      }
    }
    return {
      ids,
      lookup: lookup.length
        ? lookup.map((item) => item.source + ':' + item.status)
        : ['publication_status_unchecked'],
      availability,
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
      if (visited.has(key) || !['pmid', 'doi', 'pmcid'].includes(ref.type)) continue;
      const known = this.catalog.find(ref);
      if (
        this.sources instanceof RemoteSources &&
        (ref.value.startsWith('10.0000/') ||
          known.some((version) =>
            version.bib.identifiers.some((item) => item.type === 'doi' && item.value.startsWith('10.0000/'))
          ))
      )
        continue;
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
    const show = this.audits.modelAllowed();
    const events = this.catalog.events(version.id);
    return {
      version_id: version.id,
      work_id: version.workId,
      edition: version.edition,
      kind: version.bib.kind,
      pdf_count: this.catalog.activeLinks(version.id).length,
      publication_events: events.map((item) => item.kind),
      title: show ? publicString(version.bib.title) : undefined,
      authors: show ? version.bib.authors.map(publicString) : undefined,
      year: show ? version.bib.year : undefined,
      identifiers: show
        ? version.bib.identifiers.filter((ref) => !['note', 'local'].includes(ref.type))
        : undefined,
      sources: [
        ...new Map(
          this.catalog
            .records(version.id)
            .map((row) => [row.source, { source: row.source, retrieved: row.retrieved }])
        ).values(),
      ],
    };
  }

  async resolveReference(ref: Reference, external = false, fullText = false) {
    const result = await this.resolveForAudit(ref, external, fullText, new AbortController().signal);
    return {
      versions: result.ids.map((item) => this.versionSummary(item)),
      lookup: result.lookup,
      availability: result.availability,
      index_incomplete: this.index.statusIncomplete(),
      next: result.ids.length === 1 ? 'scan_manuscript' : 'project_status',
    };
  }

  async searchLiterature(query: string, sources: ('local' | Provider)[], offset: number, size: number) {
    const local = sources.includes('local') ? this.catalog.search(query, offset, size + 1) : [];
    const wanted = sources.filter((source): source is Provider => source !== 'local');
    const remote =
      wanted.length && this.policy().externalMetadata
        ? await this.sources.search(publicString(query), wanted, size, offset)
        : [];
    const imported = await this.saveLookups(remote);
    const all = new Map([...local.slice(0, size), ...imported].map((version) => [version.id, version]));
    const searchId = id();
    this.store.run(
      'INSERT INTO searches VALUES (?,?,?,?,?,NULL)',
      searchId,
      now(),
      query,
      json(sources),
      json([...all.keys()])
    );
    return {
      search_id: searchId,
      candidates: [...all.values()].slice(0, 40).map((item) => this.versionSummary(item)),
      sources: remote.map(({ source, status, checked, lastSuccess }) => ({
        source,
        status,
        checked,
        last_success: lastSuccess,
      })),
      external_blocked: wanted.length > 0 && !this.policy().externalMetadata,
      next_cursor:
        local.length > size || remote.some((item) => item.records.length === size) ? offset + size : null,
      next: 'resolve_reference',
    };
  }

  localLink(versionId: string, hash: string, first: number, last: number) {
    ensure(
      this.index.paths(hash).length ||
        this.store.one("SELECT 1 FROM cache_files WHERE hash=? AND state='ready'", hash),
      'unregistered_pdf',
      'Select a PDF from the current registered index.'
    );
    this.store.tx(() => this.catalog.attach(versionId, hash, first, last, 'human'));
  }

  localMetadata(input: unknown, reason: string) {
    ensure(
      compact(reason),
      'metadata_reason_required',
      'Record the source or reason for the bibliographic choice.'
    );
    return this.catalog.save(parse(sourceRecordSchema, input), 'manual', { reason });
  }

  localDraft(auditId: string) {
    const plan = this.audits.plan(auditId, false);
    const { rules } = this.audits.style(this.audits.audit(auditId).style_id);
    return {
      bibliography: plan.plan.bibliography,
      rules: clean(rules.journal),
      diagnostic: 'Draft for local review',
    };
  }

  async validateAudit(audit: AuditRow, refreshPublication: boolean) {
    const invalidate = (code: string, recovery: string): never => {
      this.store.tx(() => this.audits.expire(audit.id, code));
      throw new Fault(code, recovery);
    };
    const unavailable = (code: string, recovery: string): never => {
      this.store.run('UPDATE audits SET reason=?,updated=? WHERE id=?', code, now(), audit.id);
      throw new Fault(code, recovery);
    };
    const project = this.audits.project(audit.project_id);
    if (
      project.current_audit !== audit.id ||
      project.current_revision !== audit.revision_id ||
      project.current_style !== audit.style_id
    )
      invalidate('audit_superseded', 'Start a new audit on the current manuscript and style.');
    const rev = this.audits.revision(audit.revision_id).row;
    const { row: style, rules } = this.audits.style(audit.style_id);
    const manuscript = await this.inputHash(rev.grant_id, 'manuscript', MANUSCRIPT_MAX);
    if (manuscript === null)
      unavailable('manuscript_unavailable', 'Reconnect the manuscript location or restore its local grant.');
    if (manuscript !== rev.input_hash)
      invalidate('manuscript_changed', 'Rescan the manuscript and review its changes.');
    if (style.grant_id) {
      const hash = await this.inputHash(style.grant_id, 'style', STYLE_MAX);
      if (hash === null)
        unavailable('style_unavailable', 'Reconnect the style source or restore its local grant.');
      if (hash !== style.source_hash)
        invalidate('style_changed', 'Prepare the updated journal rules and start a new audit.');
    }
    if (rules.lab) {
      const hash = await this.inputHash(rules.lab.grantId, 'style', STYLE_MAX);
      if (hash === null)
        unavailable('lab_rules_unavailable', 'Reconnect the lab rules file or restore its local grant.');
      if (hash !== rules.lab.sourceHash)
        invalidate('lab_rules_changed', 'Prepare the updated lab rules and start a new audit.');
    }
    const rows = this.audits.citations(audit.id);
    const hashes = [
      ...new Set(
        rows
          .filter((row) => this.audits.decision(row.id)?.action !== 'exclude')
          .flatMap((row) => row.blob_hash ?? [])
      ),
    ];
    for (const hash of hashes) {
      const state = await this.index.inspectBlob(hash);
      if (state === 'changed')
        invalidate('pdf_changed', 'Refresh the PDF index and review the evidence again.');
      if (state === 'unavailable')
        unavailable('pdf_unavailable', 'Reconnect the original PDF location and retry the approval check.');
    }
    if (refreshPublication) {
      const roots = this.index.roots().map((root) => this.index.refresh(root.id));
      for (const jobId of roots) await this.jobs.wait(jobId);
      if (this.policy().externalMetadata && fromJson<{ external?: boolean }>(audit.summary).external) {
        const ids = new Set(rows.flatMap((row) => row.version_id ?? []));
        for (const versionId of ids) {
          const version = this.catalog.version(versionId);
          const ref = version.bib.identifiers.find((item) => item.type === 'pmid' || item.type === 'doi');
          if (
            !ref ||
            (this.sources instanceof RemoteSources &&
              version.bib.identifiers.some(
                (item) => item.type === 'doi' && item.value.startsWith('10.0000/')
              ))
          )
            continue;
          const statuses = await this.sources.resolve(ref, true);
          await this.saveLookups(statuses);
          if (
            statuses.some((item) =>
              ['blocked', 'temporary_failure', 'invalid_response', 'offline'].includes(item.status)
            )
          ) {
            unavailable(
              'publication_recheck_unavailable',
              'Retry publication lookup when the source is reachable.'
            );
          }
        }
      }
    }
    try {
      this.audits.assertRecordedIdentity(audit);
    } catch (error) {
      const issue = failure(error);
      invalidate(issue.code, issue.recovery);
    }
    if (this.audits.project(audit.project_id).current_audit !== audit.id)
      invalidate('audit_superseded', 'Open the current audit.');
    this.store.run(
      "UPDATE audits SET reason=NULL WHERE id=? AND reason IN ('manuscript_unavailable','pdf_unavailable','style_unavailable','lab_rules_unavailable')",
      audit.id
    );
    if (refreshPublication)
      this.store.run(
        "UPDATE audits SET reason=NULL WHERE id=? AND reason='publication_recheck_unavailable'",
        audit.id
      );
  }

  private async inputHash(grantId: string, role: GrantRole, max: number) {
    try {
      const grant = this.store.grant(grantId, role);
      return (await stableFile(grant.path, max)).hash;
    } catch {
      return null;
    }
  }

  async reviewStatus(auditId: string) {
    const current = this.audits.audit(auditId);
    let approval = this.store.one<Approval>(
      "SELECT id,fingerprint,actor,created FROM approvals WHERE audit_id=? AND state='valid' ORDER BY created DESC LIMIT 1",
      auditId
    );
    let temporarilyBlocked = false;
    if (approval) {
      try {
        await this.validateAudit(current, false);
        temporarilyBlocked = this.audits.audit(auditId).reason === 'publication_recheck_unavailable';
        if (this.audits.fingerprint(auditId) !== approval.fingerprint) {
          this.store.tx(() => this.audits.expire(auditId, 'review_inputs_changed'));
          approval = undefined;
        }
      } catch (error) {
        temporarilyBlocked = failure(error).code.endsWith('_unavailable');
        if (!temporarilyBlocked) approval = undefined;
      }
    }
    const audit = this.audits.audit(auditId);
    const blocked = this.audits
      .citations(auditId)
      .filter(
        (row) => !['approve', 'exception', 'exclude'].includes(this.audits.decision(row.id)?.action ?? '')
      ).length;
    return {
      audit_id: auditId,
      state: audit.state,
      reason: audit.reason,
      approved: !!approval && !temporarilyBlocked,
      approval_preserved: !!approval && temporarilyBlocked,
      approval_id: approval?.id,
      requires_decision: blocked,
      next: temporarilyBlocked
        ? 'restore_inputs'
        : approval
          ? 'export_manuscript'
          : audit.reason
            ? 'start_audit'
            : 'open_review',
    };
  }

  async export(
    auditId: string,
    outputId: string,
    mode: 'manuscript' | 'references',
    formats: ('ris' | 'bib')[]
  ) {
    const audit = this.audits.audit(auditId);
    const output = this.store.grant(outputId, 'output');
    const approval = this.store.one<Approval>(
      "SELECT id,fingerprint,actor,created FROM approvals WHERE audit_id=? AND state='valid' ORDER BY created DESC LIMIT 1",
      auditId
    );
    ensure(
      approval && ['approved', 'exported'].includes(audit.state),
      'human_approval_required',
      'Obtain final approval in the local review window.'
    );
    const validate = async (refresh: boolean) => {
      await this.validateAudit(audit, refresh);
      const valid = this.store.one("SELECT 1 FROM approvals WHERE id=? AND state='valid'", approval.id);
      if (!valid || this.audits.fingerprint(audit.id) !== approval.fingerprint) {
        this.store.tx(() => this.audits.expire(audit.id, 'review_inputs_changed'));
        throw new Fault('review_inputs_changed', 'Rerun the audit and review the changed inputs.');
      }
      ensure(
        this.store.grant(outputId, 'output').path === output.path,
        'output_grant_changed',
        'Specify an existing output folder inside the project.'
      );
      await exactPath(output.path, 'directory');
    };
    await validate(true);
    const exportId = id();
    const prefix = 'med-ref-' + exportId.slice(0, 14);
    const staging = await mkdtemp(join(output.path, '.med-ref-'));
    const published = new Map<string, { hash: string; size: number }>();
    this.store.run(
      "INSERT INTO exports VALUES (?,?,?,?,?,'staging','{}',NULL)",
      exportId,
      audit.id,
      approval.id,
      outputId,
      now()
    );
    try {
      const planned = this.audits.plan(audit.id, true);
      const artifacts: { extension: string; content: Uint8Array }[] = [];
      const result = this.audits.revision(audit.revision_id).result;
      let validation: object | null = null;
      if (mode === 'manuscript') {
        const rev = this.audits.revision(audit.revision_id).row;
        const grant = this.store.grant(rev.grant_id, 'manuscript');
        const copy = await this.documents.apply(grant.path, result.scan, planned.plan);
        artifacts.push({ extension: copy.extension, content: copy.data });
        validation = copy.validation;
      }
      const warnings: string[] = [];
      for (const extension of new Set(formats)) {
        const exchange = writeExchange(
          planned.exchangeVersions.map((version) => version.bib),
          extension
        );
        artifacts.push({ extension, content: bytes(clean(exchange.text)) });
        warnings.push(...exchange.warnings.map(clean));
      }
      ensure(artifacts.length > 0, 'empty_export', 'Choose the manuscript or an exchange format to export.');
      const files = artifacts.map((item) => ({
        file: prefix + '.' + item.extension,
        format: item.extension,
        sha256: sha(item.content),
      }));
      const report = {
        export_id: exportId,
        approval_id: approval.id,
        audit_id: audit.id,
        revision_id: audit.revision_id,
        style_id: audit.style_id,
        files,
        manuscript_validation: validation,
        visual_status: mode === 'manuscript' ? 'requires_local_inspection' : null,
        original_hash: result.scan.hash,
        bibliography_count: planned.versions.length,
        exchange_count: planned.exchangeVersions.length,
        conversion: result.scan.conversion,
        warnings,
        publication_checks: this.audits.publicationChecks(audit.id),
        unresolved: this.audits.citations(audit.id).flatMap((row) => {
          const info = this.audits.assessmentSummary(row);
          return info.decision?.action === 'exception' || info.decision?.action === 'exclude'
            ? [
                {
                  position: row.marker_index + 1,
                  reason: clean(info.decision.reason),
                  action: info.decision.action,
                  issue: info.issue,
                },
              ]
            : [];
        }),
      };
      artifacts.push({ extension: 'json', content: bytes(JSON.stringify(report, null, 2) + '\n') });
      for (const item of artifacts) {
        assertOutputText(item.content, item.extension);
        await writeFile(join(staging, prefix + '.' + item.extension), item.content, {
          mode: 0o600,
          flag: 'wx',
        });
      }
      await validate(false);
      for (const item of artifacts) {
        const filename = prefix + '.' + item.extension;
        const destination = join(output.path, filename);
        await exactPath(output.path, 'directory');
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
      await validate(false);
      this.store.tx(() => {
        ensure(
          this.audits.project(audit.project_id).current_audit === audit.id &&
            this.store.one("SELECT 1 FROM approvals WHERE id=? AND state='valid'", approval.id) &&
            this.audits.fingerprint(audit.id) === approval.fingerprint,
          'review_inputs_changed',
          'Rerun the audit and review the changed inputs.'
        );
        this.store.run("UPDATE exports SET state='exported',manifest=? WHERE id=?", json(report), exportId);
        this.store.run("UPDATE audits SET state='exported',updated=? WHERE id=?", now(), audit.id);
      });
      return {
        export_id: exportId,
        approval_id: approval.id,
        state: 'exported',
        files,
        report: prefix + '.json',
        warnings: warnings.length,
        exceptions: report.unresolved.length,
        visual_status: report.visual_status,
      };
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
}
