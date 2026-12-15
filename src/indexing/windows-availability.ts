import { execFile } from 'node:child_process';
import { isAbsolute, join } from 'node:path';

export type Availability = 'ready' | 'offline' | 'unknown';

const PROBE_TIMEOUT_MS = 10_000;

// FILE_ATTRIBUTE_OFFLINE (0x1000) or FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS
// (0x00400000) marks a cloud placeholder that must be recalled before use.
const POWERSHELL_PROBE = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
$paths = [Console]::In.ReadToEnd() | ConvertFrom-Json
foreach ($path in $paths) {
  try {
    $attr = [int][IO.File]::GetAttributes($path)
    if ((($attr -band 0x1000) -ne 0) -or (($attr -band 0x00400000) -ne 0)) { 'o' } else { 'r' }
  } catch {
    'u'
  }
}
`;

export async function windowsFileAvailability(paths: string[]): Promise<Availability[]> {
  if (process.platform !== 'win32' || !paths.length) return paths.map(() => 'ready');
  const systemRoot = process.env.SystemRoot || 'C:\\Windows';
  if (!isAbsolute(systemRoot)) return paths.map(() => 'unknown');
  const powershell = join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const payload = Buffer.from(JSON.stringify(paths), 'utf8');
  return new Promise<Availability[]>((resolve) => {
    const child = execFile(
      powershell,
      ['-NoProfile', '-NonInteractive', '-NoLogo', '-Command', POWERSHELL_PROBE],
      {
        windowsHide: true,
        timeout: PROBE_TIMEOUT_MS,
        env: { SystemRoot: systemRoot, WINDIR: systemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP },
      },
      (error, stdout) => {
        const marks = error ? '' : stdout.replace(/\s+/gu, '');
        if (error || marks.length !== paths.length || /[^rou]/u.test(marks)) {
          resolve(paths.map(() => 'unknown'));
          return;
        }
        resolve(
          marks
            .split('')
            .map((mark): Availability => (mark === 'r' ? 'ready' : mark === 'o' ? 'offline' : 'unknown'))
        );
      }
    );
    const stdin = child.stdin;
    if (stdin) {
      stdin.on('error', () => {}); // spawn failures surface via the execFile error
      stdin.end(payload);
    }
  });
}
