// Upgrading a 0.2.0 project database on disk: backup first, one transaction, history kept.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Engine } from '../src/core/engine.js';
import { review } from '../src/core/review.js';
import { migrationHooks } from '../src/storage/migrate.js';
import { schemaV1, Store } from '../src/storage/store.js';
import { temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
const data = (root: string) => join(root, '.citation-review');
const open = (root: string) => Store.open(data(root), false, root);

/** A project as 0.2.0 left it: one reviewed claim, its decision, approval and export. */
function legacy(root: string, options: { chosen?: boolean; runningJob?: boolean; duplicate?: boolean } = {}) {
  mkdirSync(data(root));
  writeFileSync(join(root, 'draft.md'), 'The effect was small [PMID 99000001].\n');
  mkdirSync(join(root, 'output'));
  const db = new DatabaseSync(join(data(root), 'library.sqlite3'));
  db.exec('PRAGMA journal_mode = WAL');
  db.exec(schemaV1);
  const add = (table: string, ...values: (string | number | null)[]) =>
    db.prepare('INSERT INTO ' + table + ' VALUES (' + values.map(() => '?').join(',') + ')').run(...values);
  const binding = lstatSync(root, { bigint: true });
  add('settings', 'library_id', JSON.stringify('legacy-library'));
  add(
    'settings',
    'policy',
    JSON.stringify({ externalMetadata: false, publicFullText: false, modelEvidence: true })
  );
  if (options.chosen) add('settings', 'policy_revision', '1');
  add('settings', 'project_root', JSON.stringify([root, binding.dev.toString(), binding.ino.toString()]));
  const bib = JSON.stringify({
    title: 'Effect study',
    kind: 'article',
    authors: ['Kim J'],
    year: '2025',
    identifiers: [{ type: 'pmid', value: '99000001' }],
  });
  add('works', 'work', 1);
  add('versions', 'version', 'work', 'published', bib, 'signature', 1);
  add('identifiers', 'pmid', '99000001', 'version');
  add('records', 'version', 'imported', 'key', 1, null, bib, 'imported');
  add('events', 'event', 'version', 'corrected_by', '{"type":"pmid","value":"99000009"}', 'pubmed', 1, 'Erratum');
  add('grants', 'manuscript', 'manuscript', join(root, 'draft.md'), 1, 1);
  add('grants', 'output', 'output', join(root, 'output'), 1, 1);
  add('projects', 'project', 1, 'manuscript', 'revision', 'style', 'audit', '{"modelEvidence":true}');
  const snapshot = JSON.stringify({ markers: [], entries: [], diagnostics: [], bibliographyParagraphs: [] });
  add('revisions', 'revision', 'project', 1, 'manuscript', 'hash', snapshot);
  add('styles', 'style', 1, null, null, '{}');
  add('audits', 'audit', 'project', 'revision', 'style', null, 'approved', 1, 1, null, '{}');
  add('citations', 'citation', 'audit', 1, 0, 0, 0, 'signature', 'context', null, 'version', null, '{}');
  if (options.duplicate)
    add('citations', 'twin', 'audit', 1, 0, 0, 0, 'signature', 'context', null, 'version', null, '{}');
  add('evidence', 'evidence', 'citation', 1, 'agent', '{"status":"supports"}', '{}');
  add('decisions', 'decision', 'citation', 1, 'Tester', 'approve', '', null);
  add('approvals', 'approval', 'audit', 1, 'Tester', 'fingerprint', 'active', null);
  add('exports', 'export', 'audit', 'approval', 'output', 1, 'exported', '{}', null);
  add('requests', 'audit', 'request', 'fingerprint', 'owner', 1, '{}');
  if (options.runningJob)
    add('jobs', 'job', 'index', 'root', 'running', 'owner', Date.now() + 600_000, 1, 1, 1, '{}', '{}', null);
  db.exec('PRAGMA user_version = 1');
  db.close();
  writeFileSync(join(data(root), 'library.id'), 'legacy-library\n', { mode: 0o600 });
}

/** Read the database file without opening it through the engine. */
function inspect<T>(path: string, work: (db: DatabaseSync) => T) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return work(db);
  } finally {
    db.close();
  }
}
const schema = (path: string) =>
  inspect(path, (db) => ({
    version: (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version,
    upgraded: !!db.prepare("SELECT 1 FROM sqlite_master WHERE name='observations'").get(),
  }));
const database = (root: string) => join(data(root), 'library.sqlite3');
const backups = (root: string) =>
  existsSync(join(data(root), 'backups')) ? readdirSync(join(data(root), 'backups')).sort() : [];

// The same file also runs as the second process of the tests below.
const child = process.env.MIGRATION_CHILD;
if (child) {
  const root = process.env.MIGRATION_ROOT!;
  if (child === 'killed') migrationHooks.beforeCommit = () => void process.kill(process.pid, 'SIGKILL');
  (await open(root)).close();
} else {
  const inChild = (mode: 'killed' | 'open', root: string) => {
    const env: NodeJS.ProcessEnv = { ...process.env, MIGRATION_CHILD: mode, MIGRATION_ROOT: root };
    delete env.NODE_TEST_CONTEXT;
    const process_ = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env, stdio: 'pipe' });
    let stderr = '';
    process_.stderr.setEncoding('utf8').on('data', (text) => (stderr += text));
    return new Promise<{ code: number | null; signal: NodeJS.Signals | null; stderr: string }>((resolve) =>
      process_.once('exit', (code, signal) => resolve({ code, signal, stderr }))
    );
  };

  test('the upgrade backs up first, keeps the history and respects an earlier choice', async () => {
    await temporary('citation-review-migrate-', async (root) => {
      legacy(root, { chosen: true });
      const engine = await Engine.open(assets, { home: data(root), projectDir: root });
      try {
        assert.deepEqual(schema(database(root)), { version: 2, upgraded: true });
        const [copy, ...more] = backups(root);
        assert.match(copy!, /^before-v2-.*\.sqlite3$/u);
        assert.deepEqual(more, []);
        const saved = join(data(root), 'backups', copy!);
        assert.deepEqual(schema(saved), { version: 1, upgraded: false });
        if (process.platform !== 'win32') assert.equal(statSync(saved).mode & 0o777, 0o600);
        const count = (table: string) =>
          engine.store.one<{ n: number }>('SELECT count(*) n FROM ' + table)!.n;
        for (const table of ['citations', 'evidence', 'decisions', 'approvals', 'exports_v1'])
          assert.equal(count(table), 1, table);
        assert.equal(count('requests'), 0);
        assert.deepEqual(
          engine.store.all('SELECT source,origin FROM observations ORDER BY source'),
          [
            { source: 'imported', origin: 'legacy_snapshot' },
            { source: 'pubmed', origin: 'legacy_snapshot' },
          ].map((row) => Object.assign(Object.create(null), row))
        );
        // The person had turned lookups off; that stays. The removed switch is gone.
        assert.deepEqual(engine.policy(), { externalMetadata: false });
        assert.equal(
          engine.store.one<{ policy: string }>('SELECT policy FROM projects')!.policy,
          '{}'
        );
        const history = engine.audits.history('project', 0, 10);
        assert.deepEqual(
          history.audits.map((audit) => [audit.state, audit.citations, audit.exports.length]),
          [['approved', 1, 1]]
        );
        // The upgraded project takes a new review.
        const result = (await review(engine, { manuscript: 'draft.md' })) as any;
        assert.equal(result.total, 1, JSON.stringify(result));
        assert.equal(result.lookups, 'off');
        assert.equal(engine.audits.history('project', 0, 10).audits.length, 2);
      } finally {
        await engine.close();
      }
      (await open(root)).close();
      assert.equal(backups(root).length, 1, 'an upgraded database is not copied again');
    });
  });

  test('lookups stay off when an earlier opt-out cannot be told from the old default', async () => {
    await temporary('citation-review-migrate-', async (root) => {
      // 0.2.0 recorded nothing when someone ran "policy off" on a project that was already off.
      legacy(root);
      const store = await open(root);
      assert.deepEqual(store.get('policy'), { externalMetadata: false });
      store.close();
    });
  });

  test('an interrupted upgrade leaves the 0.2.0 database as it was', async () => {
    await temporary('citation-review-migrate-', async (root) => {
      legacy(root);
      migrationHooks.beforeCommit = () => {
        throw new Error('interrupted');
      };
      try {
        await assert.rejects(open(root), /interrupted/u);
      } finally {
        migrationHooks.beforeCommit = () => {};
      }
      assert.deepEqual(schema(database(root)), { version: 1, upgraded: false });
      assert.equal(backups(root).length, 1);
      (await open(root)).close();
      assert.deepEqual(schema(database(root)), { version: 2, upgraded: true });
      assert.equal(backups(root).length, 2);
    });
  });

  test('a process killed during the upgrade leaves the database usable', async () => {
    await temporary('citation-review-migrate-', async (root) => {
      legacy(root);
      const ended = await inChild('killed', root);
      if (process.platform !== 'win32') assert.equal(ended.signal, 'SIGKILL', ended.stderr);
      else assert.notEqual(ended.code, 0);
      assert.deepEqual(schema(database(root)), { version: 1, upgraded: false });
      (await open(root)).close();
      assert.deepEqual(schema(database(root)), { version: 2, upgraded: true });
    });
  });

  test('two processes upgrade one database once', async () => {
    await temporary('citation-review-migrate-', async (root) => {
      legacy(root);
      const ended = await Promise.all([inChild('open', root), inChild('open', root)]);
      assert.deepEqual(
        ended.map((item) => item.code),
        [0, 0],
        ended.map((item) => item.stderr).join('\n')
      );
      assert.deepEqual(schema(database(root)), { version: 2, upgraded: true });
      assert.equal(backups(root).length, 1);
    });
  });

  test('busy or inconsistent data is left unchanged', async () => {
    await temporary('citation-review-migrate-', async (base) => {
      for (const [name, options, code] of [
        ['busy', { runningJob: true }, 'database_busy'],
        ['twice', { duplicate: true }, 'migration_conflict'],
      ] as const) {
        const root = join(base, name);
        mkdirSync(root);
        legacy(root, options);
        await assert.rejects(open(root), { code });
        assert.deepEqual(schema(database(root)), { version: 1, upgraded: false });
      }
    });
  });
}
