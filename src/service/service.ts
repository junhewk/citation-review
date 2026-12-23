// A per-user background server. The plugin folder can change or disappear at any time,
// so the service runs a private copy of the built server.
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { homedir, uptime } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { INSTANCE_HEADER } from '../adapters/http.js';
import { LATEST_PROTOCOL } from '../adapters/protocol.js';
import { ensure, failure, Fault, VERSION, wait } from '../core/common.js';
import { inside } from '../core/files.js';
import { PRODUCT } from '../core/product.js';
import { requireDesktop } from './desktop.js';
import {
  atomicWrite,
  configDir,
  endpoint,
  instanceFile,
  PORTS,
  readSmall,
  serverCopies,
  stateFile,
  windowsPowerShell,
} from './paths.js';
import { ownedTaskScript, quotePS, registrationScript, TASK_NAME, taskScript, windowsTask } from './windows.js';

export const LABEL = 'org.citation-review.mcp';
export const UNIT = LABEL + '.service';
export type ServiceState = {
  entry: string;
  node: string;
  port: number;
  codexHome?: string;
  taskId?: string;
  /** Windows refused a sign-in trigger, so the plugin starts the task when ChatGPT opens. */
  startOnOpen?: boolean;
  /** Present while an installation is unfinished, with the last finished one to go back to. */
  pending?: { previous: ServiceState | null };
};

function command(program: string, args: string[], allowed: number[] = [], timeout = 30_000) {
  const result = spawnSync(program, args, { timeout, windowsHide: true, stdio: 'ignore' });
  if (result.status === 0 || allowed.includes(result.status ?? -1)) return;
  if (serviceHooks.platform === 'win32' && result.status === 5)
    throw new Fault('task_denied', 'Windows denied the task request. Check Task Scheduler permissions.');
  throw new Fault('service_manager_failed', 'Could not manage the background service with ' + basename(program) + '.');
}

async function checkPort(port: number) {
  const probe = createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', () => reject(new Fault('port_busy', 'Another program is using the service port.')));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()));
  });
}

/** Whether the port is held by the server that recorded the instance marker. Sends no token. */
async function ours(url: string, options: RequestInit) {
  const instance = readSmall(instanceFile());
  const probe = await fetch(url, options);
  await probe.body?.cancel();
  return probe.status === 401 && Boolean(instance) && probe.headers.get(INSTANCE_HEADER) === instance;
}

/** Whether our running service has requests or background jobs in hand. */
async function busy(token: string, port: number) {
  const options = { redirect: 'error' as const, signal: AbortSignal.timeout(5000) };
  try {
    if (!(await ours(endpoint(port), options))) return false;
    const headers = { Authorization: 'Bearer ' + token };
    const reply = await fetch(new URL('/busy', endpoint(port)), { ...options, headers });
    return ((await reply.json()) as { busy?: boolean }).busy === true;
  } catch (error) {
    // A server that cannot answer in time is working, not idle.
    return (error as Error).name === 'TimeoutError';
  }
}

/** Confirm who holds the port before sending the token, then run a real handshake. */
async function ready(token: string, port: number) {
  const url = endpoint(port);
  try {
    const options = { redirect: 'error' as const, signal: AbortSignal.timeout(1500) };
    if (!(await ours(url, options))) return false;
    const headers: Record<string, string> = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    const post = (body: object) =>
      fetch(url, { ...options, method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', ...body }) });
    const hello = await post({
      id: 1,
      method: 'initialize',
      params: { protocolVersion: LATEST_PROTOCOL, capabilities: {}, clientInfo: { name: PRODUCT + '-setup' } },
    });
    const session = hello.headers.get('mcp-session-id');
    const answer = (await hello.json()) as { result?: { serverInfo?: { name?: string } } };
    if (!session || answer.result?.serverInfo?.name !== PRODUCT) return false;
    headers['Mcp-Session-Id'] = session;
    try {
      await post({ method: 'notifications/initialized' });
      const list = (await (await post({ id: 2, method: 'tools/list' })).json()) as { result?: { tools?: unknown[] } };
      return Boolean(list.result?.tools?.length);
    } finally {
      await fetch(url, { ...options, method: 'DELETE', headers });
    }
  } catch {
    return false;
  }
}

/** Tests replace these with stand-ins, so they never reach the real service manager. */
export const serviceHooks = {
  platform: process.platform as NodeJS.Platform,
  command,
  checkPort,
  ready,
  busy,
  delay: wait,
  ports: PORTS,
  node: process.execPath,
};

function powershell(script: string, timeout?: number) {
  const program = windowsPowerShell();
  ensure(program, 'task_failed', 'Cannot find Windows PowerShell. Check SystemRoot.');
  serviceHooks.command(program, ['-NoProfile', '-NonInteractive', '-Command', taskScript(script)], [], timeout);
}

function serviceFile() {
  return serviceHooks.platform === 'darwin'
    ? join(homedir(), 'Library', 'LaunchAgents', LABEL + '.plist')
    : join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'systemd', 'user', UNIT);
}

const plistValue = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const unitValue = (value: string) => JSON.stringify(value.replaceAll('%', '%%').replaceAll('$', '$$$$'));

async function start(state: ServiceState) {
  ensure(existsSync(state.node), 'node_missing', 'Install Node.js 22.23.4 or newer and run connect codex again.');
  if (serviceHooks.platform === 'win32') {
    const task = windowsTask(state);
    const register = (logon: boolean) => powershell(TASK_NAME + registrationScript(task, logon));
    try {
      register(!state.startOnOpen);
    } catch (error) {
      if (state.startOnOpen || !(error instanceof Fault) || error.code !== 'task_denied') throw error;
      state.startOnOpen = true;
      writeState(state);
      register(false);
    }
    atomicWrite(task.marker, 'enabled\n');
    powershell(TASK_NAME + "\nStart-ScheduledTask -TaskName $task -TaskPath '\\'");
    return;
  }
  const args = [state.node, state.entry, 'serve', '--config-dir', configDir()];
  const file = serviceFile();
  if (serviceHooks.platform === 'darwin') {
    atomicWrite(
      file,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${LABEL}</string>
<key>ProgramArguments</key><array>
${args.map((arg) => '<string>' + plistValue(arg) + '</string>').join('\n')}
</array>
<key>RunAtLoad</key><true/>
<key>KeepAlive</key><true/>
</dict></plist>
`,
      0o644
    );
    // launchd can still be unloading the previous job for a moment after bootout.
    for (let attempt = 0; ; attempt++) {
      try {
        serviceHooks.command('launchctl', ['bootstrap', 'gui/' + process.getuid!(), file]);
        return;
      } catch (error) {
        if (attempt >= 2) throw error;
        await serviceHooks.delay(1000);
      }
    }
  }
  atomicWrite(
    file,
    `[Unit]
Description=Citation Review local MCP server

[Service]
ExecStart=${args.map(unitValue).join(' ')}
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
`,
    0o644
  );
  serviceHooks.command('systemctl', ['--user', 'daemon-reload']);
  serviceHooks.command('systemctl', ['--user', 'enable', '--now', UNIT]);
}

function stop(state: ServiceState, onStopped?: () => void, fromService = false) {
  if (serviceHooks.platform === 'win32') {
    const task = windowsTask(state);
    // Without the enable file the server exits by itself and the supervisor does not restart it.
    rmSync(task.marker, { force: true });
    // A helper that the service started belongs to the task, so ending the task could end it.
    const end = fromService ? '' : "\n  if ($job.State -eq 'Running') { Stop-ScheduledTask -InputObject $job }";
    powershell(
      TASK_NAME +
        ownedTaskScript(task) +
        `
if ($job) {${end}
  Unregister-ScheduledTask -InputObject $job -Confirm:$false
}`
    );
    onStopped?.();
  } else {
    const file = serviceFile();
    const present = existsSync(file);
    // launchd keeps a loaded job even when its file is gone, so always ask it to stop.
    // Exit codes 3 and 113 mean the job is not loaded.
    if (serviceHooks.platform === 'darwin')
      serviceHooks.command('launchctl', ['bootout', 'gui/' + process.getuid!() + '/' + LABEL], [3, 113]);
    else if (present) serviceHooks.command('systemctl', ['--user', 'stop', UNIT], [5]);
    // From here on, even a failed cleanup means the previous service has to be started again.
    onStopped?.();
    if (present) {
      try {
        if (serviceHooks.platform === 'linux') serviceHooks.command('systemctl', ['--user', 'disable', UNIT]);
      } finally {
        unlinkSync(file);
        if (serviceHooks.platform === 'linux') serviceHooks.command('systemctl', ['--user', 'daemon-reload']);
      }
    }
  }
  rmSync(instanceFile(), { force: true });
}

export function readState(): ServiceState | null {
  const text = readSmall(stateFile());
  if (!text && !existsSync(stateFile())) return null;
  let state: Partial<ServiceState> | undefined;
  try {
    state = JSON.parse(text) as Partial<ServiceState>;
  } catch {
    state = undefined;
  }
  const usable = (value?: Partial<ServiceState> | null) =>
    typeof value?.entry === 'string' &&
    typeof value.node === 'string' &&
    serviceHooks.ports.includes(value.port as number);
  ensure(
    usable(state) && (!state?.pending?.previous || usable(state.pending.previous)),
    'service_state_invalid',
    'The service state file is damaged. Remove service.json from the settings folder and retry.'
  );
  return state as ServiceState;
}

const writeState = (state: ServiceState) => atomicWrite(stateFile(), JSON.stringify(state) + '\n');
const finished = ({ pending: _, ...state }: ServiceState): ServiceState => state;

/** The version named by a copy inside our own folder, or null. Never guess. */
function copyVersion({ entry }: Pick<ServiceState, 'entry'>) {
  if (basename(entry) !== 'index.mjs' || dirname(dirname(entry)) !== serverCopies()) return null;
  const match = /^(\d+)\.(\d+)\.(\d+)-[a-f0-9]{16}$/u.exec(basename(dirname(entry)));
  return match ? match.slice(1).map(Number) : null;
}

/** Unfinished, strictly newer than the installed copy, or the installed copy can no longer start.
 *  Never downgrades a finished installation, so two plugin copies cannot replace each other in turn. */
export function updateNeeded(state: ServiceState | null) {
  if (!state || state.pending || !existsSync(state.entry) || !existsSync(state.node)) return true;
  const installed = copyVersion(state);
  if (!installed) return false;
  const current = VERSION.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (current[i] !== installed[i]) return current[i]! > installed[i]!;
  return false;
}

function discard(state: ServiceState) {
  if (copyVersion(state)) rmSync(dirname(state.entry), { recursive: true, force: true });
}

function digest(folder: string) {
  const hash = createHash('sha256');
  const names = readdirSync(folder, { recursive: true, encoding: 'utf8' }).sort();
  for (const name of names) {
    const file = join(folder, name);
    if (basename(name) === '.DS_Store' || !lstatSync(file).isFile()) continue;
    hash.update(name.replaceAll('\\', '/') + '\0').update(readFileSync(file));
  }
  return hash.digest('hex').slice(0, 16);
}

function stage(source: string, target: string) {
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  const staging = mkdtempSync(target + '.tmp-');
  try {
    cpSync(source, staging, { recursive: true, filter: (path) => basename(path) !== '.DS_Store' });
    renameSync(staging, target);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/** A service file or task without our state: replace ours, refuse anything else. */
function claim() {
  if (serviceHooks.platform === 'win32') {
    powershell(
      TASK_NAME + "\nif (Get-ScheduledTask -TaskName $task -TaskPath '\\' -ErrorAction SilentlyContinue) { throw 'Task already exists' }"
    );
    return;
  }
  const file = serviceFile();
  if (!existsSync(file)) return;
  const text = readFileSync(file, 'utf8');
  ensure(
    text.includes(serviceHooks.platform === 'darwin' ? plistValue(serverCopies()) : serverCopies()),
    'service_exists',
    'A different Citation Review service file already exists. Remove it, then retry.'
  );
  stop({ entry: '', node: '', port: 0 });
}

async function pickPort() {
  for (const port of serviceHooks.ports) {
    try {
      await serviceHooks.checkPort(port);
      return port;
    } catch {
      // Try the next one. The error below covers them all.
    }
  }
  throw new Fault('port_busy', 'All service ports are in use: ' + serviceHooks.ports.join(', ') + '.');
}

async function waitForPort(port: number) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await serviceHooks.checkPort(port);
    } catch (error) {
      if (attempt >= 150) throw error;
      await serviceHooks.delay(100);
    }
  }
}

async function activate(state: ServiceState, token: string) {
  if (serviceHooks.platform === 'win32') state.taskId = randomBytes(16).toString('hex');
  writeState(state);
  await start(state);
  for (let attempt = 0; attempt < 100; attempt++) {
    await serviceHooks.delay(100);
    if (await serviceHooks.ready(token, state.port)) return;
  }
  throw new Fault('service_not_ready', 'The background service did not start. Check Node.js and the port, then retry.');
}

/** Install or update the service from a built server folder. register() writes the client settings.
 *  The installation stays marked unfinished until register() succeeds, so that a later launch can
 *  complete an interrupted one. A failure restores the previous service and settings. */
export async function installService(
  token: string,
  source: string,
  register: (state: ServiceState) => void,
  {
    restart = false,
    automatic = false,
    validated,
    apply,
  }: {
    restart?: boolean;
    /** Nobody asked for this run, so it waits while the running service is working. */
    automatic?: boolean;
    validated?: () => void;
    /** Changes what the new server reads. Returns how to undo that. */
    apply?: () => () => void;
  } = {}
) {
  ensure(
    ['darwin', 'linux', 'win32'].includes(serviceHooks.platform),
    'unsupported_platform',
    'The background service needs macOS, Windows or Linux.'
  );
  ensure(existsSync(join(source, 'index.mjs')), 'server_missing', 'Run connect codex from a built server.');
  const entry = join(serverCopies(), VERSION + '-' + digest(source), 'index.mjs');
  // A Node.js that ships inside the plugin folder disappears with the next plugin update,
  // so the service keeps a copy of that one too.
  const bundled = inside(realpathSync(dirname(source)), serviceHooks.node);
  const node = bundled ? join(dirname(entry), 'runtime', basename(serviceHooks.node)) : serviceHooks.node;
  const installed = readState();
  // What to go back to: the last installation that finished.
  const previous = installed?.pending ? installed.pending.previous : installed;
  validated?.();
  if (
    !restart &&
    installed &&
    !installed.pending &&
    installed.entry === entry &&
    installed.node === node &&
    existsSync(entry) &&
    existsSync(node) &&
    (await serviceHooks.ready(token, installed.port))
  ) {
    register(installed);
    return;
  }
  if (automatic && installed && (await serviceHooks.busy(token, installed.port)))
    throw new Fault('service_busy', 'Citation Review is working. It updates at a later start.');
  if (!installed) claim();
  const desired: ServiceState = {
    entry,
    node,
    port: installed?.port ?? (await pickPort()),
    codexHome: process.env.CODEX_HOME ? resolve(process.env.CODEX_HOME) : undefined,
    pending: { previous },
  };
  const created = !existsSync(entry);
  if (created) stage(source, dirname(entry));
  if (!existsSync(node)) {
    mkdirSync(dirname(node), { recursive: true, mode: 0o700 });
    // Copy under another name first, so an interrupted copy is never taken for a whole one.
    copyFileSync(serviceHooks.node, node + '.tmp');
    chmodSync(node + '.tmp', 0o755);
    renameSync(node + '.tmp', node);
  }
  let stopped = false;
  let activating = false;
  let revert: (() => void) | undefined;
  try {
    if (installed) {
      writeState({ ...installed, pending: { previous } });
      stop(installed, () => (stopped = true));
      try {
        await waitForPort(desired.port);
      } catch {
        // The old port can stay busy for good, so move to another one.
        desired.port = await pickPort();
      }
    }
    revert = apply?.();
    activating = true;
    await activate(desired, token);
    register(desired);
  } catch (error) {
    // Undo in reverse order: the new server, what it read, then the previous server.
    let cleared = !activating;
    if (activating) {
      try {
        stop(desired, () => (cleared = true));
      } catch {
        // Reported below. `cleared` says whether the new server is gone.
      }
    }
    let undone = cleared;
    try {
      revert?.();
    } catch {
      undone = false;
    }
    // Never start the previous server beside a new one that could not be stopped.
    if (previous && stopped && cleared && existsSync(previous.entry)) {
      try {
        await waitForPort(previous.port).catch(() => {});
        const restored = { ...previous, node: existsSync(previous.node) ? previous.node : node, pending: { previous } };
        await activate(restored, token);
        writeState(finished(restored));
      } catch {
        undone = false;
      }
    }
    // The unfinished state stays while something of ours may still be registered.
    if (!previous && cleared && (!installed || stopped)) rmSync(stateFile(), { force: true });
    if (created && cleared && entry !== previous?.entry) discard(desired);
    if (undone) throw error;
    const message = 'Setup failed (' + failure(error).code + ') and could not be undone. Run connect codex again.';
    throw Object.assign(new Fault('rollback_failed', message), { cause: error });
  }
  // Ready and registered: the installation is finished.
  writeState(finished(desired));
  // Copies that no state names any more.
  for (const old of [installed, previous]) if (old && old.entry !== entry) discard(old);
}

/** Delete only the folders this program made. The settings folder may hold other files. */
function removeCopies() {
  if (!statSync(serverCopies(), { throwIfNoEntry: false })?.isDirectory()) return;
  // Windows cannot delete the Node.js that this process runs on. That copy is left whole, for a
  // removal run from outside it: a partly deleted one would block the next installation.
  const running = (folder: string) =>
    serviceHooks.platform === 'win32' && inside(folder.toLowerCase(), serviceHooks.node.toLowerCase());
  for (const name of readdirSync(serverCopies())) {
    // Installed copies, and staging folders that an interrupted setup left behind.
    const copy = name.replace(/\.tmp-\w{6}$/u, '');
    const folder = join(serverCopies(), name);
    // A server that is still exiting can hold its files for some seconds on Windows.
    if (copyVersion({ entry: join(serverCopies(), copy, 'index.mjs') }) && !running(folder))
      rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  if (!readdirSync(serverCopies()).length) rmdirSync(serverCopies());
}

export function removeService(unregister: () => void, validated?: () => void, fromService = false) {
  const state = readState();
  validated?.();
  // The client settings go first, so nothing points at the service if stopping it ends this
  // process. The state stays until the end, so removal can be run again.
  unregister();
  if (state) stop(state, undefined, fromService);
  removeCopies();
  if (!state) return false;
  rmSync(stateFile(), { force: true });
  return true;
}

/** Windows without a sign-in trigger: start the enabled task unless its server is running,
 *  and only for a launch that comes from the ChatGPT desktop app. */
export function startOnOpen(parent: number) {
  if (serviceHooks.platform !== 'win32') return;
  const state = readState();
  if (!state?.startOnOpen) return;
  const task = windowsTask(state);
  const marker = lstatSync(task.marker, { throwIfNoEntry: false });
  if (!marker?.isFile()) return;
  // No shell on repeated launches. A process id from before the last boot is stale.
  if (marker.mtimeMs > Date.now() - uptime() * 1000) {
    const pid = Number(readSmall(task.marker));
    if (Number.isSafeInteger(pid) && pid > 1) {
      try {
        process.kill(pid, 0);
        return;
      } catch {
        // Not running any more.
      }
    }
  }
  powershell(
    TASK_NAME +
      requireDesktop(parent) +
      ownedTaskScript(task) +
      `
if ($job -and $job.State -eq 'Ready' -and $job.Triggers.Count -eq 0 -and [IO.File]::Exists(${quotePS(task.marker)})) {
  Start-ScheduledTask -InputObject $job
}`,
    // Discovery waits for this, so a cold start of PowerShell gets a shorter limit.
    15_000
  );
}
