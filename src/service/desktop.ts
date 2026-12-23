// Used only by the short-lived setup helper, never on the MCP request path.
import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';
import { windowsPowerShell } from './paths.js';

function run(program: string, args: string[], { timeout = 5000, env = process.env } = {}) {
  const result = spawnSync(program, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
    timeout,
    env,
  });
  return { status: result.status, output: result.stdout?.trim() ?? '' };
}

export const desktopHooks = { run, platform: process.platform as NodeJS.Platform };

// Fetch only names and ids for the launcher chain, never command lines or environments.
function windowsChain(pid: number) {
  return `$ErrorActionPreference = 'Stop'
$session = [Diagnostics.Process]::GetCurrentProcess().SessionId
$filter = "SessionId = $session AND (Name = 'ChatGPT.exe' OR Name = 'node.exe' OR Name LIKE 'codex%.exe' OR Name = 'ChatGPT Helper.exe')"
$byId = @{}
Get-CimInstance Win32_Process -Filter $filter -Property Name,ProcessId,ParentProcessId,CreationDate | ForEach-Object {
  $byId[[int]$_.ProcessId] = $_
}
$parent = ${pid}
for ($i = 0; $i -lt 6; $i++) {
  $item = $byId[[int]$parent]
  if (!$item) { break }
  if ($item.Name -eq 'ChatGPT.exe') {
    '{0}:{1}' -f $item.ProcessId, $item.CreationDate.ToUniversalTime().Ticks
    break
  }
  $parent = $item.ParentProcessId
}`;
}

/** PowerShell that ends the script unless ChatGPT desktop is behind the given launch. */
export const requireDesktop = (pid: number) => `
$desktop = & {
${windowsChain(pid)}
}
if (!$desktop) { exit 0 }`;

/** The ChatGPT desktop process behind this launch as "pid:start time", or null. Local
 *  Codex and the command line also call themselves codex-mcp-client. */
export function desktopOrigin(pid: number): string | null {
  if (!Number.isSafeInteger(pid) || pid <= 1) return null;
  const { platform } = desktopHooks;
  if (platform === 'win32') {
    const shell = windowsPowerShell();
    if (!shell) return null;
    const { status, output } = desktopHooks.run(
      shell,
      ['-NoProfile', '-NonInteractive', '-Command', windowsChain(pid)],
      { timeout: 18_000 }
    );
    return status === 0 && /^\d+:\d+$/u.test(output) ? output : null;
  }
  for (let i = 0; i < 6 && pid > 1; i++) {
    const { status, output } = desktopHooks.run(
      '/bin/ps',
      ['-ww', '-p', String(pid), '-o', 'ppid=', '-o', 'lstart=', '-o', 'comm='],
      { env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' } }
    );
    const match = /^(\d+)\s+(\w{3}\s+\w{3}\s+\d{1,2}\s+\d\d:\d\d:\d\d\s+\d{4})\s+(.+)$/u.exec(output);
    if (status !== 0 || !match) break;
    const executable = match[3]!.trim();
    if (
      (platform === 'darwin' && executable.endsWith('/ChatGPT.app/Contents/MacOS/ChatGPT')) ||
      (platform === 'linux' && /^chatgpt$/iu.test(basename(executable)))
    )
      return pid + ':' + match[2];
    if (!/^(codex|codex-cli|node|ChatGPT Helper.*)$/u.test(basename(executable))) break;
    pid = Number(match[1]);
  }
  return null;
}

export function korean() {
  if (desktopHooks.platform === 'darwin') {
    const { output } = desktopHooks.run('/usr/bin/defaults', ['read', '-g', 'AppleLanguages']);
    if (output) return /^\(\s*"?ko\b/iu.test(output);
  }
  return /^ko\b/iu.test(Intl.DateTimeFormat().resolvedOptions().locale);
}

/** A notice from the operating system that closes itself. Returns whether it was shown. */
export function notify(message: string) {
  const title = 'Citation Review';
  const { platform } = desktopHooks;
  if (platform === 'darwin') {
    const quote = (text: string) => '"' + text.replaceAll('\\', '\\\\').replaceAll('"', '\\"') + '"';
    const script = `display dialog ${quote(message)} with title ${quote(title)} buttons {"OK"} default button 1 giving up after 30`;
    return desktopHooks.run('/usr/bin/osascript', ['-e', script], { timeout: 40_000 }).status === 0;
  }
  if (platform === 'win32') {
    const shell = windowsPowerShell();
    if (!shell) return false;
    const script =
      "(New-Object -ComObject WScript.Shell).Popup($env:CITATION_REVIEW_NOTICE, 30, 'Citation Review', 64) | Out-Null";
    return (
      desktopHooks.run(shell, ['-NoProfile', '-NonInteractive', '-Command', script], {
        timeout: 40_000,
        env: { ...process.env, CITATION_REVIEW_NOTICE: message },
      }).status === 0
    );
  }
  const shown = desktopHooks.run('zenity', ['--info', '--timeout=30', '--title=' + title, '--text=' + message], {
    timeout: 40_000,
  }).status;
  // zenity exits 5 when the dialog times out.
  return shown === 0 || shown === 5 || desktopHooks.run('notify-send', [title, message]).status === 0;
}
