import { lstat, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { ensure } from './common.js';
import { Engine } from './engine.js';
import { canonical, exactPath, inside } from './files.js';
import { DATA_FOLDER, isDataFolder } from './product.js';
import type { GrantRole } from '../storage/store.js';

export async function projectFolder(selected: string) {
  const root = await exactPath(selected, 'directory', 'invalid_project');
  const home = await canonical(homedir(), 'directory').catch(() => homedir());
  ensure(
    root !== dirname(root) && root !== home && !root.split(sep).some(isDataFolder),
    'invalid_project',
    'Choose a specific working folder, outside its review data folder.'
  );
  return root;
}

export function openProject(assets: URL, root: string, create = true) {
  // The store redirects to an existing .med-ref folder.
  return Engine.open(assets, { home: join(root, DATA_FOLDER), projectDir: root, create });
}

/** Where a relative path points, refusing anything outside the project or in its data folder. */
export function projectPath(engine: Engine, path: string) {
  ensure(
    !isAbsolute(path) &&
      !/^[a-z]:/iu.test(path) &&
      !path.includes('\0') &&
      !path.split(/[\\/]/u).some((part) => part === '..' || isDataFolder(part)),
    'outside_project',
    'Use a relative path inside the project, outside its review data folder.'
  );
  const root = engine.store.projectDir ?? dirname(engine.store.home);
  const selected = resolve(root, path);
  ensure(inside(root, selected), 'outside_project', 'Use a project-relative path.');
  return { root, selected };
}

export async function projectInput(engine: Engine, role: GrantRole, path: string) {
  const { root, selected } = projectPath(engine, path);
  return engine.localGrant(role, selected, root);
}

/** A folder for new files, created one level at a time and never through a link. */
export async function outputFolder(engine: Engine, path: string) {
  const { root, selected } = projectPath(engine, path);
  let current = root;
  for (const part of relative(root, selected).split(sep).filter(Boolean)) {
    current = join(current, part);
    await mkdir(current).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error;
    });
    ensure((await lstat(current)).isDirectory(), 'outside_project', 'Use a real folder inside the project.');
  }
  return engine.localGrant('output', selected, root);
}
