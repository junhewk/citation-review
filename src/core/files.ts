import { constants, type BigIntStats } from 'node:fs';
import { access, lstat, mkdir, open, realpath } from 'node:fs/promises';
import { homedir, platform } from 'node:os';
import { dirname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import { ensure, envPath, Fault, sha } from './common.js';

export function defaultHome() {
  const override = envPath('MED_REF_HOME');
  if (override) {
    ensure(isAbsolute(override), 'invalid_data_home', 'Set MED_REF_HOME to an absolute local directory.');
    return normalize(override);
  }
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Application Support', 'med-ref');
  if (platform() === 'win32')
    return join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'med-ref');
  const xdg = process.env.XDG_DATA_HOME;
  return join(xdg && isAbsolute(xdg) ? xdg : join(homedir(), '.local', 'share'), 'med-ref');
}
export function inside(root: string, path: string) {
  const tail = relative(root, path);
  return tail !== '..' && !tail.startsWith('..' + sep) && !isAbsolute(tail);
}
export async function canonical(path: string, kind: 'file' | 'directory') {
  ensure(isAbsolute(path), 'absolute_path_required', 'Choose an absolute local path in the setup window.');
  const result = await realpath(path).catch(() => null);
  ensure(result, 'path_unavailable', 'Reconnect the drive or reselect the file or folder in setup.');
  const info = await lstat(result);
  ensure(
    kind === 'file' ? info.isFile() : info.isDirectory(),
    'invalid_path_type',
    'Select the required type in setup.'
  );
  return result;
}
export async function exactPath(path: string, kind: 'file' | 'directory') {
  const found = await canonical(path, kind);
  ensure(relative(found, path) === '', 'path_changed', 'Reselect the moved file or folder in local setup.');
  return found;
}
export async function privateDir(path: string) {
  await mkdir(path, { recursive: true, mode: 0o700 });
  return canonical(path, 'directory');
}
export function stamp(info: BigIntStats) {
  return [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(':');
}
export async function stableFile(path: string, max: number, root = dirname(path)) {
  ensure(inside(root, path) && path !== root, 'outside_grant', 'Select the file in local setup.');
  await exactPath(path, 'file');
  const handle = await open(
    path,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)
  );
  try {
    const before = await handle.stat({ bigint: true });
    ensure(
      before.isFile() && before.size <= BigInt(max),
      'file_size_limit',
      'Choose a smaller regular file.'
    );
    const bytes = Buffer.alloc(Number(before.size));
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    await exactPath(path, 'file');
    const after = await lstat(path, { bigint: true });
    ensure(
      offset === bytes.length && stamp(before) === stamp(after),
      'file_changed',
      'Wait for the file to finish saving and retry.'
    );
    return { bytes, hash: sha(bytes), stamp: stamp(after) };
  } finally {
    await handle.close();
  }
}
export async function resolveChild(root: string, name: string) {
  const path = resolve(root, name);
  ensure(inside(root, path) && path !== root, 'outside_grant', 'Use a file from the registered folder.');
  await exactPath(root, 'directory');
  return exactPath(path, 'file');
}
export async function optionalExecutable(name: string) {
  const path = envPath(name);
  if (!path) return null;
  ensure(
    isAbsolute(path),
    'absolute_worker_path_required',
    'Set the optional worker to its absolute executable path.'
  );
  await access(path, constants.X_OK).catch(() => {
    throw new Fault(
      'worker_unavailable',
      'Check the optional worker installation and execution permissions.'
    );
  });
  return path;
}
