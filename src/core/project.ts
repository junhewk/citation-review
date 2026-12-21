import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { ensure } from './common.js';
import { Engine } from './engine.js';
import { canonical, exactPath, inside } from './files.js';
import type { GrantRole } from '../storage/store.js';

export async function projectFolder(selected: string) {
  const root = await exactPath(selected, 'directory', 'invalid_project');
  const home = await canonical(homedir(), 'directory').catch(() => homedir());
  ensure(
    root !== dirname(root) && root !== home && !root.toLowerCase().split(sep).includes('.med-ref'),
    'invalid_project',
    'Choose a specific working folder, outside .med-ref.'
  );
  return root;
}

export function openProject(assets: URL, root: string, create = true) {
  return Engine.open(assets, { home: join(root, '.med-ref'), projectDir: root, create });
}

export async function projectInput(engine: Engine, role: GrantRole, path: string) {
  ensure(
    !isAbsolute(path) &&
      !/^[a-z]:/iu.test(path) &&
      !path.includes('\0') &&
      !path.split(/[\\/]/u).some((part) => part === '..' || part.toLowerCase() === '.med-ref'),
    'outside_project',
    'Use a relative path inside the project, outside .med-ref.'
  );
  const root = engine.store.projectDir ?? dirname(engine.store.home);
  const selected = resolve(root, path);
  ensure(inside(root, selected), 'outside_project', 'Use a project-relative path.');
  return engine.localGrant(role, selected, root);
}
