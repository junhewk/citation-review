import { constants, type BigIntStats } from 'node:fs';
import { access, lstat, mkdir, open, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join, parse, resolve, sep } from 'node:path';
import { ensure, envPath, Fault, sha } from './common.js';

export function inside(root: string, path: string) {
  // Canonical names preserve case distinctions on case-sensitive volumes.
  const parent = resolve(root);
  const target = resolve(path);
  return target === parent || target.startsWith(parent.endsWith(sep) ? parent : parent + sep);
}
export async function canonical(path: string, kind: 'file' | 'directory') {
  ensure(isAbsolute(path), 'absolute_path_required', 'Specify an absolute project folder.');
  const result = await realpath(path).catch(() => null);
  ensure(result, 'path_unavailable', 'Check the project path and reconnect the drive.');
  const info = await lstat(result);
  ensure(
    kind === 'file' ? info.isFile() : info.isDirectory(),
    'invalid_path_type',
    'Check whether this path should be a file or folder.'
  );
  return result;
}
export async function exactPath(path: string, kind: 'file' | 'directory', code = 'path_changed') {
  ensure(isAbsolute(path), 'absolute_path_required', 'Specify an absolute project folder.');
  const { root } = parse(path);
  const parts = path.slice(root.length).split(sep === '\\' ? /[\\/]/u : '/');
  const recovery = 'Use a project path without symbolic links or parent traversal.';
  ensure(!parts.includes('..'), code, recovery);
  let current = root;
  for (const part of parts) {
    if (!part || part === '.') continue;
    current = join(current, part);
    const info = await lstat(current).catch(() => null);
    ensure(info, 'path_unavailable', 'Check the project path and reconnect the drive.');
    ensure(!info.isSymbolicLink(), code, recovery);
  }
  return canonical(path, kind);
}
export async function privateDir(path: string) {
  await mkdir(path, { recursive: true, mode: 0o700 });
  return canonical(path, 'directory');
}
export function stamp(info: BigIntStats) {
  return [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(':');
}
export async function stableFile(path: string, max: number, root = dirname(path)) {
  ensure(inside(root, path) && path !== root, 'outside_grant', 'Use a file inside the project.');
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
