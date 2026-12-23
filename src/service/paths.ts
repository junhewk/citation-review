// Private settings of the background service: token, state, saved settings and the installed copy.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, win32 } from 'node:path';
import { ensure, Fault } from '../core/common.js';
import { offlineEnvironment, setting } from '../core/product.js';

/** Ports a new installation binds, first free one wins. Evidence Review uses 17853, 18853,
 *  19853, 27853 and 47853, so none of these may ever be listed here. */
export const PORTS = [17873, 18873, 19873, 27873];
export const endpoint = (port: number) => 'http://127.0.0.1:' + port + '/mcp';

export function configDir() {
  return (
    process.env.CITATION_REVIEW_CONFIG_DIR ||
    join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'citation-review')
  );
}
export const tokenFile = () => join(configDir(), 'http.token');
export const stateFile = () => join(configDir(), 'service.json');
export const instanceFile = () => join(configDir(), 'instance');
// Named for this program: a folder chosen with CITATION_REVIEW_CONFIG_DIR may hold another
// settings.json, which is never read, replaced or removed.
export const settingsFile = () => join(configDir(), 'citation-review-settings.json');
export const serverCopies = () => join(configDir(), 'server');

/** A small regular file, or '' when it is missing or something else. */
export function readSmall(file: string) {
  const info = lstatSync(file, { throwIfNoEntry: false });
  return info?.isFile() && info.size <= 65536 ? readFileSync(file, 'utf8').trim() : '';
}

export function privateFolder(directory = configDir()) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  protect(directory, true);
  return directory;
}

/** secret: restrict the new file to this user before anything is written into it.
 *  beforeRename: a last check, run right before the old file is replaced. */
export function atomicWrite(
  file: string,
  text: string,
  mode = 0o600,
  { secret = false, beforeRename }: { secret?: boolean; beforeRename?: () => void } = {}
) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temporary = file + '.' + randomBytes(6).toString('hex') + '.tmp';
  try {
    writeFileSync(temporary, '', { mode, flag: 'wx' });
    // On Windows a new file takes the access rules of its folder, which others may share.
    if (secret) fileHooks.protect(temporary);
    writeFileSync(temporary, text, { flag: 'r+', flush: true });
    for (let attempt = 0; ; attempt++) {
      beforeRename?.();
      try {
        renameSync(temporary, file);
        return;
      } catch (error) {
        // Windows refuses to replace a file that another program has open for a moment.
        if (process.platform !== 'win32' || attempt >= 20) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
      }
    }
  } finally {
    rmSync(temporary, { force: true });
  }
}

/** Never search the working directory or PATH for the Windows system shell. */
export function windowsPowerShell() {
  const root = [process.env.SystemRoot, process.env.windir].find((value) => value && /^[a-z]:[\\/]/iu.test(value));
  return root ? win32.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : null;
}

// Replace only the DACL: full access for the current user, no inheritance from parents.
const PRIVATE_ACL = `
$ErrorActionPreference = 'Stop'
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$item = Get-Item -LiteralPath $env:CITATION_REVIEW_ACL_TARGET -Force
$access = [Security.AccessControl.AccessControlSections]::Access
$acl = $item.GetAccessControl($access)
$acl.SetSecurityDescriptorSddlForm(('D:P(A;{0};FA;;;{1})' -f $env:CITATION_REVIEW_ACL_INHERITANCE, $sid), $access)
$item.SetAccessControl($acl)
`;

export function protect(target: string, directory = false) {
  if (process.platform !== 'win32') {
    chmodSync(target, directory ? 0o700 : 0o600);
    return;
  }
  const shell = windowsPowerShell();
  const result = shell
    ? spawnSync(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', PRIVATE_ACL], {
        env: {
          ...process.env,
          CITATION_REVIEW_ACL_TARGET: target,
          CITATION_REVIEW_ACL_INHERITANCE: directory ? 'OICI' : '',
        },
        stdio: 'ignore',
        windowsHide: true,
        timeout: 30_000,
      })
    : null;
  ensure(result?.status === 0, 'private_settings_failed', 'Could not restrict the settings to this user.');
}

/** Tests replace this to watch when access is restricted. */
export const fileHooks = { protect };

export function readToken() {
  const info = lstatSync(tokenFile(), { throwIfNoEntry: false });
  if (!info) return null;
  const token = info.isFile() ? readFileSync(tokenFile(), 'utf8').trim() : '';
  if (!/^[a-f0-9]{64}$/u.test(token))
    throw new Fault('invalid_token_file', 'Remove the service token file and run connect codex again.');
  return token;
}

// The service starts with a minimal environment, so keep the settings it was installed with.
const SETTINGS = ['PYTHON', 'PUBMED_KEY', 'OPENALEX_KEY', 'OFFLINE'] as const;

/** This process's own value of a setting. Offline is saved as 1 or 0, so that 0 can turn it off. */
function own(name: (typeof SETTINGS)[number]) {
  const value = setting(name);
  return name === 'OFFLINE' && value ? (offlineEnvironment() ? '1' : '0') : value;
}

function savedSettings(): Partial<Record<(typeof SETTINGS)[number], string>> {
  try {
    return JSON.parse(readSmall(settingsFile()) || '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

/** True when this process carries a setting that the service does not have yet. */
export function settingsChanged() {
  const saved = savedSettings();
  return SETTINGS.some((name) => own(name) && own(name) !== saved[name]);
}

/** Save the settings of this process for the service. Returns how to put the earlier file back. */
export function applySettings(): () => void {
  if (!settingsChanged()) return () => {};
  const before = readSmall(settingsFile());
  const next = savedSettings();
  for (const name of SETTINGS) {
    const value = own(name);
    if (value) next[name] = value;
  }
  atomicWrite(settingsFile(), JSON.stringify(next) + '\n');
  return () => (before ? atomicWrite(settingsFile(), before + '\n') : rmSync(settingsFile(), { force: true }));
}

export function loadSettings() {
  for (const [name, value] of Object.entries(savedSettings())) {
    if (SETTINGS.includes(name as (typeof SETTINGS)[number]) && !setting(name as (typeof SETTINGS)[number]))
      process.env['CITATION_REVIEW_' + name] = value;
  }
}
