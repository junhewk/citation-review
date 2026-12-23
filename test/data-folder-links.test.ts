// A project that stays open must not follow a link put where its folders were, also when the
// link leads back to the very same files.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { projectServer } from '../src/adapters/mcp.js';
import { Engine } from '../src/core/engine.js';
import { privateDir } from '../src/core/files.js';
import { directoryLink, folder, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);

/** Move a folder away and put a link to it in its place. */
async function relink(path: string, moved: string) {
  await rename(path, moved);
  await directoryLink(moved, path);
}

for (const [label, replaced] of [
  ['the data folder', ['work', 'project', '.citation-review']],
  ['the project folder', ['work', 'project']],
  ['a folder above the project', ['work']],
] as [string, string[]][])
  test('an open project refuses a link in place of ' + label, async () => {
    await temporary('citation-review-links-', async (base) => {
      const root = await folder(base, 'work/project');
      const server = projectServer(assets, { service: true });
      const ask = (action: string, extra: object = {}) =>
        server.call('manage', { action, project_dir: root, ...extra });
      try {
        await ask('lookups', { value: 'off' });
        await ask('status');
        await relink(join(base, ...replaced), join(base, 'elsewhere'));
        await assert.rejects(ask('status'), { code: /^(?:invalid_project|invalid_data_home|path_changed)$/u });
      } finally {
        await server.close();
      }
    });
  });

test('nothing is written into the review data folder through a link', async () => {
  for (const replaced of [['project', '.citation-review'], ['project']])
    await temporary('citation-review-links-', async (base) => {
      const root = await folder(base, 'project');
      const engine = await Engine.open(assets, { home: join(root, '.citation-review'), create: true, projectDir: root });
      try {
        const outside = join(base, 'outside');
        await relink(join(base, ...replaced), outside);
        const data = replaced.length === 2 ? outside : join(outside, '.citation-review');
        const before = (await readdir(data)).filter((name) => !name.startsWith('library.sqlite3')).sort();
        await assert.rejects(engine.store.snapshot(), { code: 'data_folder_changed' });
        await assert.rejects(engine.documents.scan(await note(base)), { code: 'data_folder_changed' });
        assert.deepEqual((await readdir(data)).filter((name) => !name.startsWith('library.sqlite3')).sort(), before);
      } finally {
        await engine.close();
      }
    });
});

/** A binary DOC goes through a working folder before anything else is looked at. */
async function note(base: string) {
  const path = join(base, 'old.doc');
  // The signature of the old format and nothing else.
  await writeFile(path, Buffer.from('d0cf11e0a1b11ae1'.padEnd(1024, '0'), 'hex'));
  return path;
}

test('a private folder is not made through a linked folder above it', async () => {
  await temporary('citation-review-links-', async (base) => {
    const target = await folder(base, 'target');
    await directoryLink(target, join(base, 'data'));
    for (const path of [join(base, 'data', 'work'), join(base, 'data', 'deeper', 'work')])
      await assert.rejects(privateDir(path), { code: 'unsafe_data_folder' });
    assert.deepEqual(await readdir(target), []);
    const made = await privateDir(join(base, 'real', 'work'));
    assert(existsSync(made));
  });
});
