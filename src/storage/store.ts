import { DatabaseSync, backup, type SQLInputValue } from 'node:sqlite';
import { chmodSync, existsSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { date, ensure, fromJson, id, json, now } from '../core/common.js';
import { canonical, exactPath, inside, privateDir } from '../core/files.js';

const SCHEMA_VERSION = 1;
const schema = `
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
  CREATE TABLE grants (
    id TEXT PRIMARY KEY, role TEXT NOT NULL, path TEXT NOT NULL, active INTEGER NOT NULL,
    created INTEGER NOT NULL, UNIQUE(role, path)
  ) STRICT;
  CREATE TABLE roots (
    id TEXT PRIMARY KEY REFERENCES grants(id), recursive INTEGER NOT NULL,
    generation INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'unindexed',
    finished INTEGER
  ) STRICT;
  CREATE TABLE blobs (
    hash TEXT PRIMARY KEY, extractor TEXT NOT NULL, page_count INTEGER NOT NULL,
    status TEXT NOT NULL, identity TEXT NOT NULL, cached INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE paths (
    root_id TEXT NOT NULL REFERENCES roots(id), name TEXT NOT NULL,
    stamp TEXT, hash TEXT REFERENCES blobs(hash), generation INTEGER NOT NULL,
    status TEXT NOT NULL, PRIMARY KEY(root_id, name)
  ) STRICT;
  CREATE INDEX paths_hash ON paths(hash, status);
  CREATE TABLE pages (
    hash TEXT NOT NULL REFERENCES blobs(hash), page INTEGER NOT NULL, label TEXT,
    raw TEXT NOT NULL, normalized TEXT NOT NULL, offsets TEXT NOT NULL, layout TEXT NOT NULL,
    PRIMARY KEY(hash, page)
  ) STRICT;
  CREATE VIRTUAL TABLE page_fts USING fts5(hash UNINDEXED, page UNINDEXED, start UNINDEXED,
    body, tokenize='unicode61');
  CREATE VIRTUAL TABLE page_grams USING fts5(hash UNINDEXED, page UNINDEXED,
    body, tokenize='trigram');
  CREATE TABLE works (id TEXT PRIMARY KEY, created INTEGER NOT NULL) STRICT;
  CREATE TABLE versions (
    id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES works(id),
    edition TEXT NOT NULL, bib TEXT NOT NULL, signature TEXT NOT NULL, created INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX versions_signature ON versions(signature);
  CREATE TABLE identifiers (
    type TEXT NOT NULL, value TEXT NOT NULL, version_id TEXT NOT NULL REFERENCES versions(id),
    PRIMARY KEY(type, value, version_id)
  ) STRICT;
  CREATE TABLE records (
    version_id TEXT NOT NULL REFERENCES versions(id), source TEXT NOT NULL, key TEXT NOT NULL,
    retrieved INTEGER NOT NULL, url TEXT, data TEXT NOT NULL, reason TEXT NOT NULL,
    PRIMARY KEY(version_id, source, key)
  ) STRICT;
  CREATE TABLE events (
    id TEXT PRIMARY KEY, version_id TEXT NOT NULL REFERENCES versions(id),
    kind TEXT NOT NULL, relation TEXT NOT NULL, source TEXT NOT NULL,
    retrieved INTEGER NOT NULL, detail TEXT NOT NULL,
    UNIQUE(version_id, kind, relation, source)
  ) STRICT;
  CREATE TABLE file_links (
    version_id TEXT NOT NULL REFERENCES versions(id), hash TEXT NOT NULL REFERENCES blobs(hash),
    first_page INTEGER NOT NULL, last_page INTEGER NOT NULL, method TEXT NOT NULL, status TEXT NOT NULL,
    PRIMARY KEY(version_id, hash, first_page)
  ) STRICT;
  CREATE INDEX links_hash ON file_links(hash, status);
  CREATE TABLE cache_files (
    hash TEXT PRIMARY KEY REFERENCES blobs(hash), grant_id TEXT REFERENCES grants(id),
    state TEXT NOT NULL, source TEXT NOT NULL
  ) STRICT;
  CREATE TABLE provider_cache (
    key TEXT PRIMARY KEY, status TEXT NOT NULL, data TEXT NOT NULL, retrieved INTEGER NOT NULL,
    last_success INTEGER, expires INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE provider_slots (host TEXT PRIMARY KEY, next INTEGER NOT NULL) STRICT;
  CREATE TABLE searches (
    id TEXT PRIMARY KEY, created INTEGER NOT NULL, query TEXT NOT NULL, sources TEXT NOT NULL,
    results TEXT NOT NULL, note TEXT
  ) STRICT;
  CREATE TABLE projects (
    id TEXT PRIMARY KEY, created INTEGER NOT NULL, grant_id TEXT NOT NULL REFERENCES grants(id),
    current_revision TEXT, current_style TEXT, current_audit TEXT, policy TEXT NOT NULL
  ) STRICT;
  CREATE TABLE revisions (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), created INTEGER NOT NULL,
    grant_id TEXT NOT NULL REFERENCES grants(id), input_hash TEXT NOT NULL, snapshot TEXT NOT NULL
  ) STRICT;
  CREATE INDEX revisions_project ON revisions(project_id, created);
  CREATE TABLE styles (
    id TEXT PRIMARY KEY, created INTEGER NOT NULL, grant_id TEXT REFERENCES grants(id),
    source_hash TEXT, rules TEXT NOT NULL
  ) STRICT;
  CREATE TABLE audits (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
    revision_id TEXT NOT NULL REFERENCES revisions(id), style_id TEXT NOT NULL REFERENCES styles(id),
    previous_id TEXT REFERENCES audits(id), state TEXT NOT NULL, created INTEGER NOT NULL,
    updated INTEGER NOT NULL, reason TEXT, summary TEXT NOT NULL
  ) STRICT;
  CREATE TABLE citations (
    id TEXT PRIMARY KEY, audit_id TEXT NOT NULL REFERENCES audits(id), ordinal INTEGER NOT NULL,
    marker_index INTEGER NOT NULL, claim_index INTEGER NOT NULL, ref_index INTEGER NOT NULL,
    signature TEXT NOT NULL, context TEXT NOT NULL, previous_id TEXT REFERENCES citations(id),
    version_id TEXT REFERENCES versions(id), blob_hash TEXT REFERENCES blobs(hash), facts TEXT NOT NULL
  ) STRICT;
  CREATE INDEX citations_audit ON citations(audit_id, ordinal);
  CREATE TABLE evidence (
    id TEXT PRIMARY KEY, citation_id TEXT NOT NULL REFERENCES citations(id), created INTEGER NOT NULL,
    actor TEXT NOT NULL, assessment TEXT NOT NULL, payload TEXT NOT NULL
  ) STRICT;
  CREATE INDEX evidence_citation ON evidence(citation_id, created);
  CREATE TABLE decisions (
    id TEXT PRIMARY KEY, citation_id TEXT NOT NULL REFERENCES citations(id),
    created INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL,
    carried_from TEXT REFERENCES decisions(id)
  ) STRICT;
  CREATE INDEX decisions_citation ON decisions(citation_id, created);
  CREATE TABLE approvals (
    id TEXT PRIMARY KEY, audit_id TEXT NOT NULL REFERENCES audits(id), created INTEGER NOT NULL,
    actor TEXT NOT NULL, fingerprint TEXT NOT NULL, state TEXT NOT NULL, reason TEXT
  ) STRICT;
  CREATE INDEX approvals_audit ON approvals(audit_id, created);
  CREATE TABLE jobs (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, target TEXT NOT NULL, state TEXT NOT NULL,
    owner TEXT, lease INTEGER, created INTEGER NOT NULL, updated INTEGER NOT NULL,
    attempts INTEGER NOT NULL, payload TEXT NOT NULL, summary TEXT NOT NULL, error TEXT
  ) STRICT;
  CREATE UNIQUE INDEX active_job ON jobs(kind, target) WHERE state IN ('queued','running','paused');
  CREATE TABLE job_items (
    job_id TEXT NOT NULL REFERENCES jobs(id), name TEXT NOT NULL, state TEXT NOT NULL,
    page_count INTEGER NOT NULL DEFAULT 0, extracted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(job_id, name)
  ) STRICT;
  CREATE TABLE exports (
    id TEXT PRIMARY KEY, audit_id TEXT NOT NULL REFERENCES audits(id),
    approval_id TEXT NOT NULL REFERENCES approvals(id), grant_id TEXT NOT NULL REFERENCES grants(id),
    created INTEGER NOT NULL, state TEXT NOT NULL, manifest TEXT NOT NULL, error TEXT
  ) STRICT;
  CREATE TABLE requests (
    method TEXT NOT NULL, id TEXT NOT NULL, fingerprint TEXT NOT NULL,
    owner TEXT NOT NULL, lease INTEGER NOT NULL, result TEXT,
    PRIMARY KEY(method, id)
  ) STRICT;
`;

export type GrantRole = 'library' | 'manuscript' | 'output' | 'style' | 'references' | 'note';
export type Grant = { id: string; role: GrantRole; path: string; active: number };
export type Policy = { externalMetadata: boolean; publicFullText: boolean; modelEvidence: boolean };
export const localPolicy: Policy = { externalMetadata: false, publicFullText: false, modelEvidence: false };

export class Store {
  private constructor(
    readonly db: DatabaseSync,
    readonly home: string,
    readonly filename: string,
    readonly projectDir?: string
  ) {}

  static async open(home: string, create = false, projectDir?: string) {
    const root =
      projectDir === undefined ? undefined : await exactPath(projectDir, 'directory', 'invalid_project');
    if (root) {
      const parent = dirname(home);
      ensure(
        basename(home) === '.med-ref' &&
          (parent === root || (await exactPath(parent, 'directory', 'invalid_data_home')) === root),
        'invalid_data_home',
        'Use the .med-ref folder inside the project.'
      );
      home = join(root, '.med-ref');
      if (create) {
        await mkdir(home, { mode: 0o700 }).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'EEXIST') throw error;
        });
      }
    }
    const directory = root
      ? await exactPath(home, 'directory', 'invalid_data_home')
      : create
        ? await privateDir(home)
        : await canonical(home, 'directory');
    ensure(
      root
        ? dirname(directory) === root && basename(directory).toLowerCase() === '.med-ref'
        : directory === home,
      'invalid_data_home',
      'Use a real project data folder.'
    );
    let rootBinding: string[] | undefined;
    if (root) {
      const info = lstatSync(root, { bigint: true });
      ensure(info.isDirectory(), 'invalid_project', 'Use a real project folder.');
      rootBinding = [root, info.dev.toString(), info.ino.toString()];
    }
    const pin = join(directory, 'library.id');
    for (const name of [
      'library.id',
      'library.sqlite3',
      'library.sqlite3-wal',
      'library.sqlite3-shm',
      'library.sqlite3-journal',
    ]) {
      const file = lstatSync(join(directory, name), { throwIfNoEntry: false });
      ensure(
        !file || (file.isFile() && file.nlink === 1),
        'invalid_database_path',
        'Use regular, unlinked project database files.'
      );
    }
    const pinned = existsSync(pin);
    if (pinned) {
      const file = lstatSync(pin);
      ensure(
        file.isFile() && !file.isSymbolicLink() && file.size < 128,
        'invalid_library_pin',
        'Restore the med-ref library identity from the original data directory.'
      );
    }
    const filename = join(directory, 'library.sqlite3');
    const existed = existsSync(filename);
    ensure(
      existed || !pinned,
      'database_missing',
      'Restore library.sqlite3 from a backup in this data directory.'
    );
    ensure(existed || create, 'project_required', 'Call open_project with the project folder.');
    if (existed) {
      const file = lstatSync(filename);
      ensure(
        file.isFile() && !file.isSymbolicLink(),
        'invalid_database_path',
        'Choose a local directory with a regular med-ref database.'
      );
      ensure(
        file.size > 0 || !pinned,
        'database_missing',
        'Restore the empty database from the original library backup.'
      );
    }
    const db = new DatabaseSync(filename, { timeout: 5000, allowExtension: false });
    const store = new Store(db, directory, filename, root);
    try {
      db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
      const version = store.one<{ user_version: number }>('PRAGMA user_version')!.user_version;
      ensure(
        version <= SCHEMA_VERSION,
        'newer_database',
        'Use the same or newer med-ref build in both hosts.'
      );
      if (pinned) {
        ensure(version !== 0, 'database_uninitialized', 'Restore the original library database.');
        const existingId = store.get<string>('library_id');
        ensure(
          readFileSync(pin, 'utf8').trim() === existingId,
          'library_id_mismatch',
          'Restore the project database and its matching identity file.'
        );
      }
      if (process.platform !== 'win32') chmodSync(filename, 0o600);
      db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
      store.tx(() => {
        const current = store.one<{ user_version: number }>('PRAGMA user_version')!.user_version;
        ensure(
          current <= SCHEMA_VERSION,
          'newer_database',
          'Use the same or newer med-ref build in both hosts.'
        );
        if (current === 0) {
          ensure(create, 'database_uninitialized', 'Open the project to initialize its database.');
          ensure(
            !store.one("SELECT name FROM sqlite_master WHERE type = 'table'"),
            'unknown_database',
            'Choose a fresh med-ref directory or restore its backup.'
          );
          db.exec(schema);
          store.run('INSERT INTO settings VALUES (?,?)', 'library_id', json(id()));
          store.run('INSERT INTO settings VALUES (?,?)', 'policy', json(localPolicy));
          if (rootBinding) store.set('project_root', rootBinding);
          db.exec('PRAGMA user_version = 1');
        } else {
          const binding = store.one<{ value: string }>("SELECT value FROM settings WHERE key='project_root'");
          const recovery = 'Restore the original project folder or move its .med-ref aside and reindex.';
          if (binding)
            ensure(root && fromJson<string[]>(binding.value)[0] === root, 'project_moved', recovery);
          if (root && rootBinding) {
            for (const row of store.all<Grant>('SELECT * FROM grants WHERE active=1')) {
              ensure(
                isAbsolute(row.path) && inside(root, row.path) && !inside(directory, row.path),
                'project_moved',
                recovery
              );
            }
            // Legacy projects and backups restored at the original path retain
            // history, but must not inherit transfer consent or cached results.
            if (binding?.value !== json(rootBinding)) {
              store.set('project_root', rootBinding);
              store.set('policy', localPolicy);
              store.set('policy_revision', id());
              store.run('DELETE FROM requests WHERE result IS NOT NULL');
            }
          }
        }
      });
      const libraryId = store.get<string>('library_id');
      if (!pinned) {
        try {
          writeFileSync(pin, libraryId + '\n', { flag: 'wx', mode: 0o600 });
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        }
      }
      ensure(
        readFileSync(pin, 'utf8').trim() === libraryId,
        'library_id_mismatch',
        'Restore the library database that matches the selected data directory.'
      );
      return store;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  one<T>(sql: string, ...args: SQLInputValue[]): T | undefined {
    return this.db.prepare(sql).get(...args) as T | undefined;
  }

  all<T>(sql: string, ...args: SQLInputValue[]): T[] {
    return this.db.prepare(sql).all(...args) as T[];
  }

  run(sql: string, ...args: SQLInputValue[]) {
    return Number(this.db.prepare(sql).run(...args).changes);
  }

  tx<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  get<T>(setting: string): T {
    return fromJson<T>(
      this.one<{ value: string }>('SELECT value FROM settings WHERE key = ?', setting)!.value
    );
  }

  set(setting: string, value: unknown) {
    this.run(
      'INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
      setting,
      json(value)
    );
  }

  grant(grantId: string, role?: GrantRole) {
    const row = this.one<Grant>('SELECT * FROM grants WHERE id=? AND active=1', grantId);
    ensure(
      row && (!role || row.role === role),
      'grant_required',
      'Select an input or output inside the project.'
    );
    return row;
  }

  about() {
    return {
      library_id: this.get<string>('library_id'),
      schema_version: SCHEMA_VERSION,
      sqlite: this.one<{ version: string }>('SELECT sqlite_version() AS version')!.version,
      journal_mode: this.one<{ journal_mode: string }>('PRAGMA journal_mode')!.journal_mode,
      fts5: Boolean(this.one("SELECT 1 FROM pragma_module_list WHERE name='fts5'")),
    };
  }

  async snapshot() {
    const folder = await privateDir(join(this.home, 'backups'));
    const filename = 'library-' + date(now()).replace(/[:.]/g, '-') + '-' + id().slice(0, 8) + '.sqlite3';
    const target = join(folder, filename);
    await backup(this.db, target);
    if (process.platform !== 'win32') chmodSync(target, 0o600);
    return filename;
  }

  close() {
    this.db.close();
  }
}
