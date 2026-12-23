// Upgrade a 0.2.0 project database to schema v2: one migrator at a time, a verified
// backup first, then every change in a single transaction.
import { chmodSync } from 'node:fs';
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { date, ensure, Fault, fromJson, id, json, now, sha, stable } from '../core/common.js';
import { privateDir } from '../core/files.js';
import { upgradeV2 } from './schema-v2.js';

/** Tests interrupt the upgrade here. */
export const migrationHooks = { afterBackup: () => {}, beforeCommit: () => {} };

const version = (db: DatabaseSync) =>
  (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;

export async function migrate(db: DatabaseSync, home: string) {
  const lock = new DatabaseSync(join(home, 'migrate.lock'), { timeout: 60_000 });
  try {
    try {
      lock.exec('BEGIN EXCLUSIVE');
    } catch {
      throw new Fault('database_busy', 'Another process is upgrading this project. Retry in a moment.');
    }
    if (version(db) !== 1) return null;
    ensure(
      !db.prepare("SELECT 1 FROM jobs WHERE state='running' AND lease>?").get(now()),
      'database_busy',
      'Another Citation Review process is working on this project. Retry in a moment.'
    );
    const folder = await privateDir(join(home, 'backups'));
    const name = 'before-v2-' + date(now()).replace(/[:.]/gu, '-') + '-' + id().slice(0, 8) + '.sqlite3';
    const copy = join(folder, name);
    // A 0.2.0 process that is still open takes no part in the migration lock.
    const generation = () => (db.prepare('PRAGMA data_version').get() as { data_version: number }).data_version;
    const backedUp = generation();
    await backup(db, copy);
    if (process.platform !== 'win32') chmodSync(copy, 0o600);
    // The copy keeps the journal mode of the original. Make it one self-contained file.
    const saved = new DatabaseSync(copy);
    try {
      saved.exec('PRAGMA journal_mode = DELETE');
      const check = saved.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
      ensure(check.integrity_check === 'ok', 'backup_failed', 'Check the disk and retry.');
    } finally {
      saved.close();
    }
    migrationHooks.afterBackup();
    apply(db, () =>
      ensure(
        generation() === backedUp,
        'database_busy',
        'Another Citation Review process changed this project during the backup. Retry in a moment.'
      )
    );
    return name;
  } finally {
    lock.close();
  }
}

function apply(db: DatabaseSync, unchanged: () => void) {
  db.exec('BEGIN IMMEDIATE');
  try {
    if (version(db) === 1) {
      // Checked under the write lock, so the backup holds exactly what is upgraded.
      unchanged();
      const duplicate = db
        .prepare(
          `SELECT 1 FROM citations GROUP BY audit_id, marker_index, claim_index, ref_index HAVING count(*) > 1
           UNION ALL SELECT 1 FROM citations GROUP BY audit_id, ordinal HAVING count(*) > 1`
        )
        .get();
      ensure(
        !duplicate,
        'migration_conflict',
        'The earlier review data repeats a citation position. It was left unchanged.'
      );
      db.exec(upgradeV2);
      observeLegacy(db);
      upgradePolicy(db);
      db.exec('DELETE FROM requests');
      ensure(
        !db.prepare('PRAGMA foreign_key_check').get() &&
          (db.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check === 'ok',
        'migration_failed',
        'The project database did not pass its checks. It was left unchanged.'
      );
      migrationHooks.beforeCommit();
      db.exec('PRAGMA user_version = 2');
    }
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

// Only what still exists can be recorded. Earlier overwritten values are gone.
function observeLegacy(db: DatabaseSync) {
  const insert = db.prepare(
    "INSERT INTO observations(version_id,source,source_key,observed,origin,body,digest) VALUES (?,?,?,?,'legacy_snapshot',?,?)"
  );
  const records = db.prepare('SELECT * FROM records ORDER BY version_id, source, key').all() as {
    version_id: string;
    source: string;
    key: string;
    retrieved: number;
    url: string | null;
    data: string;
    reason: string;
  }[];
  for (const row of records) {
    const body = json({ bib: fromJson(row.data), url: row.url ?? undefined, reason: row.reason });
    insert.run(row.version_id, row.source, row.key, row.retrieved, body, sha(body));
  }
  const events = db.prepare('SELECT * FROM events ORDER BY version_id, kind, relation, source').all() as {
    id: string;
    version_id: string;
    kind: string;
    relation: string;
    source: string;
    retrieved: number;
    detail: string;
  }[];
  for (const row of events) {
    const body = json({ event: { kind: row.kind, related: fromJson(row.relation), detail: row.detail } });
    insert.run(row.version_id, row.source, 'event:' + row.id, row.retrieved, body, sha(body));
  }
}

// Evidence is now always read by the chat's model, so that switch is removed. The lookup setting
// stays as stored: 0.2.0 left no trace when someone turned off what was already off, so such a
// choice cannot be told from the old default. A review says when lookups are off.
function upgradePolicy(db: DatabaseSync) {
  const stored = db.prepare("SELECT value FROM settings WHERE key='policy'").get() as
    | { value: string }
    | undefined;
  const current = fromJson<{ externalMetadata?: boolean }>(stored?.value ?? '{}');
  db.prepare('UPDATE settings SET value=? WHERE key=?').run(
    stable({ externalMetadata: Boolean(current.externalMetadata) }),
    'policy'
  );
  db.exec("UPDATE projects SET policy=json_remove(policy,'$.modelEvidence') WHERE json_valid(policy)");
}
