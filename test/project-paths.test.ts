import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { cp, realpath, rename, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { openProject, projectFolder, projectInput } from '../src/core/project.js';
import { Store } from '../src/storage/store.js';
import { directoryLink, folder, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
const policy = { externalMetadata: true, publicFullText: true, modelEvidence: true };

test('project input aliases resolve to one grant with on-disk names', async () => {
  await temporary('med-ref-paths-', async (base) => {
    const root = await folder(base, '연구'.normalize('NFD'));
    const dir = '자료'.normalize('NFD');
    const name = 'Draft 원고.md'.normalize('NFD');
    const input = join(await folder(root, dir), name);
    await writeFile(input, 'A manuscript.');

    const aliasRoot = join(base, '연구');
    const selected = existsSync(aliasRoot) ? aliasRoot : root;
    assert.equal(await projectFolder(selected), await realpath(root));
    const engine = await openProject(assets, selected);
    try {
      const grant = await projectInput(engine, 'manuscript', join(dir, name));
      assert.equal(engine.store.grant(grant).path, await realpath(input));
      for (const alias of [join(dir, name).normalize('NFC'), join(dir, name.toLowerCase())]) {
        if (existsSync(join(root, alias))) {
          assert.equal(await projectInput(engine, 'manuscript', alias), grant);
        } else {
          await assert.rejects(projectInput(engine, 'manuscript', alias), { code: 'path_unavailable' });
        }
      }
    } finally {
      await engine.close();
    }
  });
});

test('project paths reject symlinks, traversal and the reserved data folder', async (t) => {
  await temporary('med-ref-unlinked-', async (base) => {
    const root = await folder(base, 'project');
    const inputs = await folder(root, 'inputs');
    const input = join(inputs, 'draft.md');
    await writeFile(input, 'A manuscript.');
    await directoryLink(inputs, join(root, 'linked-dir'));
    const linkedRoot = join(base, 'linked-project');
    await directoryLink(root, linkedRoot);
    await assert.rejects(projectFolder(linkedRoot), { code: 'invalid_project' });

    const engine = await openProject(assets, root);
    try {
      const reserved = await folder(inputs, '.MED-REF');
      const hidden = join(reserved, 'draft.md');
      await writeFile(hidden, 'A private document.');
      const blocked = ['linked-dir/draft.md', 'inputs/../inputs/draft.md', 'inputs/.MED-REF/draft.md'];
      await assert.rejects(projectInput(engine, 'library', 'linked-dir'), { code: 'outside_project' });
      try {
        await symlink(input, join(root, 'linked.md'), 'file');
        blocked.push('linked.md');
      } catch (error) {
        if (process.platform !== 'win32' || (error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
        t.diagnostic('File symlink creation denied by Windows. Tested junctions at both path positions.');
      }
      for (const path of blocked) {
        await assert.rejects(projectInput(engine, 'manuscript', path), { code: 'outside_project' });
      }
      await assert.rejects(engine.localGrant('manuscript', hidden), { code: 'outside_project' });
      const library = await projectInput(engine, 'library', '.');
      assert.equal(engine.store.grant(library).path, root);
    } finally {
      await engine.close();
    }
  });
});

test('project permissions stay bound to the original directory even without grants', async () => {
  await temporary('med-ref-project-binding-', async (base) => {
    const source = await folder(base, 'source');
    const copy = await folder(base, 'copy');
    const engine = await openProject(assets, source);
    try {
      engine.localPolicy(policy);
      assert.equal(engine.projectStatus().grants.length, 0);
    } finally {
      await engine.close();
    }

    const copyHome = join(copy, '.med-ref');
    await cp(join(source, '.med-ref'), copyHome, { recursive: true });
    await assert.rejects(openProject(assets, copy), { code: 'project_moved' });
    await assert.rejects(Engine.open(assets, { home: copyHome }), { code: 'project_moved' });

    const original = await openProject(assets, source, false);
    try {
      assert.deepEqual(original.policy(), policy);
    } finally {
      await original.close();
    }
    await rename(source, join(base, 'parked'));
    await folder(base, 'source');
    await cp(copyHome, join(source, '.med-ref'), { recursive: true });
    const restored = await openProject(assets, source);
    try {
      assert.deepEqual(restored.policy(), {
        externalMetadata: false,
        publicFullText: false,
        modelEvidence: false,
      });
    } finally {
      await restored.close();
    }
  });
});

test('an older unbound project retains its identity without inheriting transfer permissions', async () => {
  await temporary('med-ref-legacy-project-', async (root) => {
    const home = join(root, '.med-ref');
    const store = await Store.open(home, true);
    const libraryId = store.get<string>('library_id');
    try {
      store.set('policy', policy);
    } finally {
      store.close();
    }
    const migrated = await openProject(assets, root);
    try {
      assert.equal(migrated.store.get('library_id'), libraryId);
      assert.deepEqual(migrated.policy(), {
        externalMetadata: false,
        publicFullText: false,
        modelEvidence: false,
      });
      migrated.localPolicy(policy);
    } finally {
      await migrated.close();
    }
    const reopened = await openProject(assets, root);
    try {
      assert.deepEqual(reopened.policy(), policy);
    } finally {
      await reopened.close();
    }
  });
});
