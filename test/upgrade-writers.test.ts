// A 0.2.0 process that is still open takes no part in the migration lock.
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { migrationHooks } from '../src/storage/migrate.js';
import { schemaV1, Store } from '../src/storage/store.js';
import { temporary } from './synthetic.js';

test('a write made while the backup is taken stops the upgrade, and the next backup has it', async () => {
  await temporary('citation-review-writers-', async (root) => {
    const data = join(root, '.citation-review');
    const file = join(data, 'library.sqlite3');
    mkdirSync(data);
    const db = new DatabaseSync(file);
    db.exec('PRAGMA journal_mode = WAL');
    db.exec(schemaV1);
    db.exec(`INSERT INTO settings VALUES ('library_id','"old"'); INSERT INTO settings VALUES ('policy','{}');`);
    db.exec('PRAGMA user_version = 1');
    db.close();
    writeFileSync(join(data, 'library.id'), 'old\n');
    const read = <T>(path: string, sql: string) => {
      const open = new DatabaseSync(path, { readOnly: true });
      try {
        return open.prepare(sql).get() as T;
      } finally {
        open.close();
      }
    };

    migrationHooks.afterBackup = () => {
      const other = new DatabaseSync(file);
      other.exec("INSERT INTO settings VALUES ('written_meanwhile','1')");
      other.close();
    };
    try {
      await assert.rejects(Store.open(data, false, root), { code: 'database_busy' });
    } finally {
      migrationHooks.afterBackup = () => {};
    }
    assert.equal(read<{ user_version: number }>(file, 'PRAGMA user_version').user_version, 1);

    (await Store.open(data, false, root)).close();
    assert.equal(read<{ user_version: number }>(file, 'PRAGMA user_version').user_version, 2);
    const newest = readdirSync(join(data, 'backups')).sort().at(-1)!;
    const saved = read<{ n: number }>(
      join(data, 'backups', newest),
      "SELECT count(*) n FROM settings WHERE key='written_meanwhile'"
    );
    assert.equal(saved.n, 1);
  });
});
