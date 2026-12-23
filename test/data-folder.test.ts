// Nothing in the review data folder is followed out of the project.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { privateDir } from '../src/core/files.js';
import { schemaV1, Store } from '../src/storage/store.js';
import { directoryLink, temporary } from './synthetic.js';

test('a link in place of a data subfolder is refused and nothing is written through it', async () => {
  await temporary('citation-review-links-', async (root) => {
    const outside = join(root, 'outside');
    const data = join(root, 'project', '.citation-review');
    mkdirSync(outside);
    mkdirSync(join(root, 'project'));
    const store = await Store.open(data, true, join(root, 'project'));
    try {
      // Backups, worker files, conversion baselines and downloaded PDFs.
      for (const name of ['backups', 'work', 'baselines', 'public-pdf']) {
        await directoryLink(outside, join(data, name));
        await assert.rejects(privateDir(join(data, name)), { code: 'unsafe_data_folder' }, name);
      }
      await assert.rejects(store.snapshot(), { code: 'unsafe_data_folder' });
      assert.deepEqual(readdirSync(outside), []);
      unlinkSync(join(data, 'backups'));
      const name = await store.snapshot();
      assert(existsSync(join(data, 'backups', name)));
    } finally {
      store.close();
    }
  });
});

test('a linked migration lock is refused before the upgrade opens it', async (t) => {
  await temporary('citation-review-lock-', async (root) => {
    const data = join(root, '.citation-review');
    mkdirSync(data);
    const db = new DatabaseSync(join(data, 'library.sqlite3'));
    db.exec(schemaV1);
    db.exec(`INSERT INTO settings VALUES ('library_id','"old"'); INSERT INTO settings VALUES ('policy','{}');`);
    db.exec('PRAGMA user_version = 1');
    db.close();
    writeFileSync(join(data, 'library.id'), 'old\n');
    const outside = join(root, 'elsewhere.lock');
    try {
      symlinkSync(outside, join(data, 'migrate.lock'));
    } catch (error) {
      // Windows accounts without the symlink privilege cannot make file links.
      if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
      return t.skip('file links are not permitted here');
    }
    await assert.rejects(Store.open(data, false, root), { code: 'invalid_database_path' });
    assert.equal(existsSync(outside), false, 'the link target was not created');
    rmSync(join(data, 'migrate.lock'));
    (await Store.open(data, false, root)).close();
  });
});
