// Windows Task Scheduler: a limited, interactive task for the current user. No registry writes.
import { join, relative } from 'node:path';
import { ensure } from '../core/common.js';
import { configDir, windowsPowerShell } from './paths.js';

export const quotePS = (value: string) => "'" + value.replaceAll("'", "''") + "'";
export const TASK_NAME = "$task = 'Citation Review ' + [Security.Principal.WindowsIdentity]::GetCurrent().User.Value";

/** Task Scheduler expands environment variables in action fields, so the settings folder is
 *  passed as the working directory and the command names only files inside it. */
export function windowsTask(state: { node: string; entry: string; taskId?: string }) {
  const directory = configDir();
  const program = windowsPowerShell();
  ensure(program, 'task_failed', 'Cannot find Windows PowerShell. Check SystemRoot.');
  ensure(
    state.taskId && /^[a-f0-9]{32}$/u.test(state.taskId),
    'service_state_invalid',
    'Check the existing Citation Review task, then retry.'
  );
  const entry = relative(directory, state.entry).replaceAll('/', '\\');
  ensure(
    /^server\\\d+\.\d+\.\d+-[0-9a-f]{16}\\index\.mjs$/u.test(entry) &&
      !/[%\u201c\u201d\u2018\u2019\u201a\u201b"\r\n]|\$\(/u.test(directory + state.node),
    'service_state_invalid',
    'The service folder path is not supported by Task Scheduler.'
  );
  const marker = 'task-' + state.taskId;
  // A supervisor restarts the server after a crash while the enable file exists. It holds the
  // server's stdin pipe, so the server can tell when the supervisor is gone.
  const script = [
    "$ErrorActionPreference = 'Stop';",
    '$info = New-Object System.Diagnostics.ProcessStartInfo;',
    '$info.FileName = ' + quotePS(state.node) + ';',
    "$info.Arguments = '" + entry + ' serve --windows-task ' + state.taskId + "';",
    '$info.UseShellExecute = $false;',
    '$info.CreateNoWindow = $true;',
    '$info.RedirectStandardInput = $true;',
    "$enabled = [IO.Path]::Combine([Environment]::CurrentDirectory, '" + marker + "');",
    '$delay = 1;',
    'while ([IO.File]::Exists($enabled)) {',
    '  $started = [DateTime]::UtcNow;',
    '  try {',
    '    $server = [Diagnostics.Process]::Start($info);',
    '    try { $server.WaitForExit() } finally { $server.Dispose() }',
    '  } catch [System.ComponentModel.Win32Exception] { };',
    '  if (!([IO.File]::Exists($enabled))) { break };',
    '  if (([DateTime]::UtcNow - $started).TotalSeconds -ge 60) { $delay = 1 };',
    '  Start-Sleep -Seconds $delay;',
    '  $delay = [Math]::Min(30, $delay * 2)',
    '}',
  ].join(' ');
  return {
    program,
    args: '-NoProfile -NonInteractive -WindowStyle Hidden -Command "' + script + '"',
    directory,
    marker: join(directory, marker),
  };
}

type Task = ReturnType<typeof windowsTask>;

/** Exit 5 means access denied, so the caller can fall back without reading localized messages. */
export function taskScript(script: string) {
  return `$ErrorActionPreference = 'Stop'
try {
${script}
} catch {
  if ($_.CategoryInfo.Category -eq 'PermissionDenied' -or $_.Exception -is [UnauthorizedAccessException] -or
      $_.Exception.HResult -in -2147024891,-2147023582 -or $_.FullyQualifiedErrorId -match '0x80070005|0x80070522') { exit 5 }
  exit 1
}`;
}

export function registrationScript(task: Task, logon: boolean) {
  const description =
    'Run the Citation Review local server for ChatGPT ' +
    (logon ? 'at sign-in' : 'when ChatGPT starts') +
    '. Restart it after a crash. Remove with remove codex.';
  return `
if (Get-ScheduledTask -TaskName $task -TaskPath '\\' -ErrorAction SilentlyContinue) { throw 'Task already exists' }
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$action = New-ScheduledTaskAction -Execute ${quotePS(task.program)} -Argument ${quotePS(task.args)} -WorkingDirectory ${quotePS(task.directory)}
$principal = New-ScheduledTaskPrincipal -UserId $sid -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$description = ${quotePS(description)}
${logon ? '$trigger = New-ScheduledTaskTrigger -AtLogOn -User $sid' : ''}
Register-ScheduledTask -TaskName $task -Description $description -Action $action ${logon ? '-Trigger $trigger ' : ''}-Principal $principal -Settings $settings`;
}

export function ownedTaskScript(task: Task) {
  return `
$job = Get-ScheduledTask -TaskName $task -TaskPath '\\' -ErrorAction SilentlyContinue
if ($job) {
  $action = $job.Actions[0]
  $managed = $action.Execute -eq ${quotePS(task.program)} -and $action.Arguments -ceq ${quotePS(task.args)} -and $action.WorkingDirectory -eq ${quotePS(task.directory)}
  if ($job.Actions.Count -ne 1 -or -not $managed) { throw 'Unmanaged scheduled task' }
}`;
}
