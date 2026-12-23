// Finds a Node.js that can run the server. Uses only what every Node.js version has.
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';

const MINIMUM = [22, 23, 4];

const parts = (version: string) => version.trim().replace(/^v/u, '').split('.').map(Number);
const compare = (a: number[], b: number[]) => a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!;

export function supported(version: string) {
  // A prerelease such as 24.0.0-nightly has no plain patch number and is not used.
  const value = parts(version);
  return value.length === 3 && value.every(Number.isInteger) && compare(value, MINIMUM) >= 0;
}

const list = (folder: string) => {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
};
const isFile = (path: string) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

/** Where Node.js is usually found: this person's own first, then the copies that ChatGPT brings. */
export function nodeCandidates(
  env: NodeJS.ProcessEnv = process.env,
  home = homedir(),
  platform: NodeJS.Platform = process.platform
) {
  const windows = platform === 'win32';
  const name = windows ? 'node.exe' : 'node';
  const path = Object.entries(env).find(([key]) => key.toUpperCase() === 'PATH')?.[1] ?? '';
  const versions = (folder: string, rest: string[]) =>
    list(folder)
      .filter((version) => /^v?\d+\.\d+\.\d+$/u.test(version))
      .sort((a, b) => compare(parts(b), parts(a)))
      .map((version) => join(folder, version, ...rest, name));
  const runtime = join(home, '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'node');
  const found = [
    ...path
      .split(delimiter)
      .filter((folder) => isAbsolute(folder))
      .map((folder) => join(folder, name)),
    ...(windows
      ? [
          ...(env.NVM_HOME ? versions(env.NVM_HOME, []) : []),
          ...[env.ProgramFiles, env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs')]
            .filter((folder): folder is string => !!folder)
            .map((folder) => join(folder, 'nodejs', name)),
        ]
      : [
          ...versions(join(env.NVM_DIR || join(home, '.nvm'), 'versions', 'node'), ['bin']),
          '/opt/homebrew/bin/node',
          '/usr/local/bin/node',
          '/usr/bin/node',
        ]),
    ...(platform === 'darwin'
      ? ['/Applications', join(home, 'Applications')].map((folder) =>
          join(folder, 'ChatGPT.app', 'Contents', 'Resources', 'node')
        )
      : []),
    join(runtime, 'bin', name),
    join(runtime, name),
  ];
  return [...new Set(found)];
}

const versionOf = (node: string) => {
  const result = spawnSync(node, ['--version'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
  return result.status === 0 ? result.stdout : '';
};

export function findNode(candidates = nodeCandidates()) {
  return candidates.find((node) => isFile(node) && supported(versionOf(node))) ?? null;
}

/** Run this same command under another Node.js, with the same input, output and exit code. */
export function relaunch(node: string) {
  const child = spawn(node, process.argv.slice(1), {
    stdio: 'inherit',
    windowsHide: true,
    env: { ...process.env, CITATION_REVIEW_RELAUNCHED: '1' },
  });
  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  for (const signal of signals) process.on(signal, () => child.kill(signal));
  child.on('error', (error) => {
    process.stderr.write(JSON.stringify({ code: 'node_start_failed', recovery: error.message }) + '\n');
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
    for (const name of signals) process.removeAllListeners(name);
  });
}
