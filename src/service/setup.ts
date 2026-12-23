// connect codex, remove codex, and the ChatGPT plugin's automatic install and update.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, realpathSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, win32 } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Hooks } from '../adapters/protocol.js';
import { ensure, failure, Fault, VERSION } from '../core/common.js';
import { codexFile, readCodex, registration, withoutRegistration, withRegistration, writeCodex } from './codex.js';
import { desktopOrigin, korean, notify } from './desktop.js';
import {
  applySettings,
  atomicWrite,
  configDir,
  privateFolder,
  protect,
  readSmall,
  readToken,
  settingsChanged,
  settingsFile,
  tokenFile,
  windowsPowerShell,
} from './paths.js';
import {
  installService,
  readState,
  removeService,
  serviceHooks,
  startOnOpen,
  updateNeeded,
  type ServiceState,
} from './service.js';

type Request = 'offer' | 'update';
const optOutFile = () => join(configDir(), 'opt-out');
const launchFile = () => join(configDir(), 'setup-launch');
const failureFile = () => join(configDir(), 'setup-failed');
const logFile = () => join(configDir(), 'setup.log');

/** The latest removal asked for from chat, and what became of it. */
type Removal = { id: string; state: 'pending' | 'failed' | 'cancelled' };
const removalFile = () => join(configDir(), 'removal.json');
const writeRemoval = (removal: Removal) => atomicWrite(removalFile(), JSON.stringify(removal) + '\n');
function readRemoval(): Removal | undefined {
  try {
    return JSON.parse(readSmall(removalFile()) || 'null') ?? undefined;
  } catch {
    return undefined;
  }
}
/** A later "on" calls off a removal that has not happened yet. The caller holds the setup lock. */
function cancelRemoval() {
  const removal = readRemoval();
  if (removal) writeRemoval({ ...removal, state: 'cancelled' });
}

export const optedOut = () => existsSync(optOutFile());
const setOptOut = () => atomicWrite(optOutFile(), 'off\n');
const clearOptOut = () => rmSync(optOutFile(), { force: true });

/** One installer or removal at a time, across the command line, the helpers and the service. */
function takeSetupLock(waitMs: number) {
  privateFolder();
  const lock = new DatabaseSync(join(configDir(), 'setup.lock'), { timeout: waitMs });
  try {
    lock.exec('BEGIN EXCLUSIVE');
  } catch {
    lock.close();
    throw new Fault('setup_busy', 'Another Citation Review setup is running. Retry in a moment.');
  }
  return lock;
}

async function withSetupLock<T>(waitMs: number, work: () => Promise<T>) {
  const lock = takeSetupLock(waitMs);
  try {
    return await work();
  } finally {
    lock.close();
  }
}

/** The service and its token are shared, so only the Codex folder they serve may change them. */
function requireOwnFolder(state: ServiceState | null) {
  if (!state) return;
  const owner = state.codexHome ?? join(homedir(), '.codex');
  const real = (path: string) => (existsSync(path) ? realpathSync.native(path) : resolve(path));
  ensure(
    real(owner) === real(dirname(codexFile())),
    'codex_home_in_use',
    'Citation Review is connected for the Codex folder ' +
      owner +
      '. To move it, run remove codex with CODEX_HOME set to that folder, then connect again.'
  );
}

/** Start the service and register it with Codex. The caller holds the setup lock.
 *  An explicit request also clears an earlier opt-out. */
async function install(source: string, explicit: boolean) {
  requireOwnFolder(readState());
  const file = codexFile();
  const original = readCodex(file);
  const existing = readToken();
  const { rest } = withoutRegistration(original, existing);
  const token = existing ?? randomBytes(32).toString('hex');
  // Refuse a configuration we cannot extend before changing anything.
  withRegistration(rest, token, serviceHooks.ports[0]!);
  if (!existing) {
    atomicWrite(tokenFile(), token + '\n');
    protect(tokenFile());
  }
  let changed = false;
  try {
    await installService(
      token,
      source,
      (state) => {
        changed = writeCodex(file, (current) => {
          const entry = withoutRegistration(current, token);
          return entry.port === state.port ? current : withRegistration(entry.rest, token, state.port);
        });
      },
      {
        restart: settingsChanged(),
        automatic: !explicit,
        validated: explicit ? clearOptOut : undefined,
        apply: applySettings,
      }
    );
  } catch (error) {
    // A token already written to config.toml stays, so that its block remains recognizably ours.
    if (!existing && !changed) rmSync(tokenFile(), { force: true });
    throw error;
  }
  rmSync(failureFile(), { force: true });
  return { connected: true, changed, port: readState()!.port };
}

export function connectCodex(source: string) {
  return withSetupLock(30_000, () => {
    cancelRemoval();
    return install(source, true);
  });
}

/** The Codex registration of this installation, which may be in a folder of its own. */
function installationRegistration(state: ServiceState | null) {
  const own = !process.env.CODEX_HOME && state?.codexHome;
  return registration(own ? join(own, 'config.toml') : codexFile());
}

/** "service on" asked of the running service: a removal that is still waiting is called off. */
export async function keepService() {
  if (!optedOut()) return;
  await withSetupLock(0, async () => {
    ensure(
      installationRegistration(readState()) === 'managed',
      'service_removed',
      'The service is already turned off. Turn it on again from a local chat.'
    );
    cancelRemoval();
    clearOptOut();
  });
}

export function serviceStatus() {
  let state: ServiceState | null = null;
  try {
    state = readState();
  } catch {
    // The registration still says what Codex would use.
  }
  const registered = installationRegistration(state);
  const removal = optedOut() && (state || registered === 'managed') ? readRemoval()?.state : undefined;
  if (removal === 'pending') return { service: 'turning_off' };
  if (removal === 'failed') return { service: 'removal_failed', note: 'Run remove codex in a terminal to finish.' };
  return { service: registered === 'managed' ? 'on' : registered === 'foreign' ? 'other_configuration' : 'off' };
}

/** What removal works on. Fails, before anything changes, on whatever would stop it. */
function removalPlan() {
  const state = readState();
  if (!process.env.CODEX_HOME && state?.codexHome) process.env.CODEX_HOME = state.codexHome;
  requireOwnFolder(state);
  const file = codexFile();
  const original = readCodex(file);
  const token = readToken();
  const { rest } = withoutRegistration(original, token);
  return { file, original, token, rest };
}

/** `remove codex`. The opt-out stays, so the installed plugin does not start the service again.
 *  fromService: this process was started by the service that it removes, for that request. */
export function disconnectCodex({ fromService = false, request }: { fromService?: boolean; request?: string } = {}) {
  return withSetupLock(30_000, async (): Promise<{ removed: boolean; superseded?: true }> => {
    if (fromService) {
      // A later "on" or "off" replaced the request that this helper was started for.
      const latest = readRemoval();
      if (latest?.id !== request || latest?.state === 'cancelled') return { removed: false, superseded: true };
    }
    const { file, original, token, rest } = removalPlan();
    const unregister = () => {
      if (rest !== original) writeCodex(file, (current) => withoutRegistration(current, token).rest);
    };
    const removed = removeService(unregister, setOptOut, fromService);
    rmSync(tokenFile(), { force: true });
    rmSync(settingsFile(), { force: true });
    rmSync(removalFile(), { force: true });
    return { removed: removed || Boolean(token) || rest !== original };
  });
}

export function updateReady() {
  try {
    return !optedOut() && registration() === 'managed' && (updateNeeded(readState()) || settingsChanged());
  } catch {
    return false;
  }
}

// Fixed codes only, so the file can be shared when something fails.
function log(event: string) {
  try {
    const history = readSmall(logFile()).split('\n').filter(Boolean).slice(-49);
    atomicWrite(logFile(), [...history, new Date().toISOString() + ' ' + event].join('\n') + '\n');
  } catch {
    // Logging must not change the outcome.
  }
}

const notices = {
  installed: [
    'Citation Review is ready. Quit ChatGPT completely, open it again, and use Citation Review in a new chat. It runs in the background on this computer.',
    'Citation Review를 준비했습니다. ChatGPT를 완전히 종료했다가 다시 연 뒤 새 채팅에서 Citation Review를 사용하세요. 이 컴퓨터에서 백그라운드로 실행됩니다.',
  ],
  updated: [
    `Citation Review was updated to version ${VERSION}. If it does not respond, quit ChatGPT completely and open it again.`,
    `Citation Review를 ${VERSION} 버전으로 업데이트했습니다. 응답이 없으면 ChatGPT를 완전히 종료했다가 다시 여세요.`,
  ],
};

export function failureNotice(code: string, undone = true) {
  const reason =
    code === 'codex_home_in_use'
      ? [
          'It is already connected to another Codex folder. Run remove codex first.',
          '다른 Codex 폴더에 이미 연결되어 있습니다. 먼저 remove codex를 실행하세요.',
        ]
      : /^(port_busy|service_not_ready)$/u.test(code)
        ? ['Another program may be using the service port.', '다른 프로그램이 서비스 포트를 쓰고 있는지 확인하세요.']
        : /^codex_/u.test(code)
          ? ['Check the Citation Review entry in the Codex config.toml file.', 'Codex 설정 파일(config.toml)의 기존 항목을 확인하세요.']
          : /^task_/u.test(code)
            ? ['Check your Task Scheduler permissions.', '작업 스케줄러 권한을 확인하세요.']
            : ['Check Node.js 22.23.4 or newer and login item permissions.', 'Node.js 22.23.4 이상과 로그인 항목 권한을 확인하세요.'];
  const left = undone ? ['', ''] : ['The previous state could not be restored. ', '이전 상태로 되돌리지 못했습니다. '];
  return [
    'Citation Review could not set up its background service. ' + left[0] + reason[0] + ' It retries the next time ChatGPT opens.',
    'Citation Review 백그라운드 서비스를 설정하지 못했습니다. ' + left[1] + reason[1] + ' 다음에 ChatGPT를 열면 다시 시도합니다.',
  ];
}

// The app server and the command line also start plugins, so CI, tests and remote shells never install.
export function unattended(env: NodeJS.ProcessEnv) {
  return (
    ['CI', 'CONTINUOUS_INTEGRATION', 'NODE_TEST_CONTEXT', 'SSH_TTY', 'SSH_CONNECTION', 'SSH_CLIENT', 'HEADLESS', 'CITATION_REVIEW_HEADLESS'].some(
      (name) => Boolean(env[name])
    ) || env.NODE_ENV === 'test'
  );
}

function launch(request: Request, signal?: AbortSignal): Promise<void> | void {
  const args = [process.argv[1]!, 'service-setup', request, String(process.ppid)];
  if (setupHooks.platform !== 'win32') {
    // Detached: the host closes discovery long before installation can finish.
    const child = spawn(process.execPath, args, { detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
    return;
  }
  return new Promise<void>((resolve) => {
    const child = spawn(process.execPath, args, { stdio: 'ignore', windowsHide: true });
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      resolve();
    };
    const cancel = () => {
      const shell = windowsPowerShell();
      if (shell && child.pid)
        spawnSync(win32.join(shell, '..', '..', '..', 'taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'], {
          windowsHide: true,
          timeout: 2500,
        });
      child.unref();
      done();
    };
    const timer = setTimeout(cancel, 150_000);
    signal?.addEventListener('abort', cancel, { once: true });
    child.once('error', done);
    child.once('exit', done);
  });
}

// Turning the service off from inside it needs a process that outlives the service.
// It throws rather than let the reply announce a removal that will not happen.
function disconnectLater() {
  const id = randomBytes(8).toString('hex');
  const lock = takeSetupLock(0);
  try {
    removalPlan();
    // The choice holds even if the helper never finishes.
    setOptOut();
    writeRemoval({ id, state: 'pending' });
  } finally {
    lock.close();
  }
  try {
    startRemoval();
  } catch (error) {
    writeRemoval({ id, state: 'failed' });
    throw error;
  }
}

function startRemoval() {
  const args = [process.argv[1]!, 'service-setup', 'off', String(process.pid)];
  // systemd stops everything a unit started, so the helper gets a unit of its own.
  if (setupHooks.platform === 'linux' && process.env.INVOCATION_ID) {
    const environment = ['HOME', 'CODEX_HOME', 'XDG_CONFIG_HOME', 'CITATION_REVIEW_CONFIG_DIR'].flatMap((name) =>
      process.env[name] ? ['--setenv=' + name + '=' + process.env[name]] : []
    );
    // Returns once the unit has started, and fails when it has not.
    const unit = ['--user', '--collect', '--quiet', ...environment, process.execPath, ...args];
    serviceHooks.command('systemd-run', unit);
    return;
  }
  const child = spawn(process.execPath, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', (error) => log(failure(error).code));
  // A process that did not start has no id.
  ensure(child.pid, 'removal_not_started', 'Could not start the removal. Run remove codex in a terminal.');
  child.unref();
}

export const setupHooks = {
  platform: process.platform as NodeJS.Platform,
  unattended,
  desktop: desktopOrigin,
  notify,
  korean,
  launch,
  disconnectLater,
};

const removalFailed = [
  'Citation Review could not finish turning off, and its background service may still be running. Run remove codex to finish.',
  'Citation Review를 끄지 못했습니다. 백그라운드 서비스가 아직 실행 중일 수 있습니다. remove codex를 실행해 마무리하세요.',
];

/** The helper behind "service off" asked in chat: wait for the reply to leave, then remove.
 *  Someone asked for this, so what holds back automatic setup (CI, SSH, headless) does not. */
export async function runDisconnect(wait = 1500) {
  const request = readRemoval()?.id;
  await new Promise((resolve) => setTimeout(resolve, wait));
  try {
    if ((await disconnectCodex({ fromService: true, request })).superseded) {
      log('remove_cancelled');
      return 'cancelled';
    }
  } catch (error) {
    log('remove_failed ' + failure(error).code);
    if (request && readRemoval()?.id === request) writeRemoval({ id: request, state: 'failed' });
    setupHooks.notify(removalFailed[setupHooks.korean() ? 1 : 0]!);
    return 'failed';
  }
  log('removed');
  return 'removed';
}

/** Why automatic setup has nothing to do, or null. */
function skipReason(request: Request) {
  if (optedOut()) return 'opted_out';
  const current = registration();
  if (current === 'foreign') return 'existing_config';
  if (request === 'offer' && current === 'managed') return 'installed';
  if (request === 'update' && !updateReady()) return 'current';
  return null;
}

/** The helper behind the plugin entries: at most one attempt for each ChatGPT launch. */
export async function runSetup(request: Request, parent: number, source: string) {
  if (setupHooks.unattended(process.env) || process.env.CITATION_REVIEW_DESKTOP_PLUGIN !== '1') return 'skipped';
  const desktop = setupHooks.desktop(parent);
  if (!desktop) return 'not_desktop';
  privateFolder();
  if (optedOut()) return 'opted_out';
  if (readSmall(launchFile()) === desktop) return 'already_checked';
  const reason = skipReason(request);
  if (reason) return reason;
  // Record the launch before installing, so a crash cannot install twice.
  atomicWrite(launchFile(), desktop + '\n');
  const language = setupHooks.korean() ? 1 : 0;
  try {
    const skipped = await withSetupLock(0, async () => {
      // remove codex or another setup may have finished since the checks above.
      const late = skipReason(request);
      if (!late) await install(source, false);
      return late;
    });
    if (skipped) return skipped;
  } catch (error) {
    const { code } = failure(error);
    if (code === 'setup_busy') return code;
    if (code === 'service_busy') {
      // Not a failure: a later discovery in this ChatGPT launch may try again.
      rmSync(launchFile(), { force: true });
      return code;
    }
    // A failed rollback is reported beside the failure that led to it.
    const cause = error instanceof Fault && error.cause ? failure(error.cause).code : undefined;
    if (cause) log(cause);
    log(code);
    // One notice for each kind of failure, not one at every launch.
    if (readSmall(failureFile()) !== code && setupHooks.notify(failureNotice(cause ?? code, !cause)[language]!))
      atomicWrite(failureFile(), code + '\n');
    return code;
  }
  const done = request === 'update' ? 'updated' : 'installed';
  log(done);
  setupHooks.notify(notices[done][language]!);
  return done;
}

/** For the two plugin entries in ChatGPT desktop. Reading files is all most launches do. */
export function discoveryHooks(request: Request): Hooks {
  const codex = (client: string | null) => client === 'codex-mcp-client' && !setupHooks.unattended(process.env);
  const wanted = () => {
    try {
      return request === 'offer' ? !optedOut() && registration() === 'absent' : updateReady();
    } catch {
      return false;
    }
  };
  if (setupHooks.platform !== 'win32') {
    return {
      onInitialize(client) {
        if (codex(client) && wanted()) void setupHooks.launch(request);
      },
    };
  }
  // Windows may end child processes when discovery finishes, so finish before answering.
  return {
    async beforeToolsList(client, signal) {
      if (!codex(client) || signal.aborted) return;
      if (request === 'update' && !optedOut()) {
        try {
          startOnOpen(process.ppid);
        } catch (error) {
          log(failure(error).code);
        }
      }
      if (wanted()) await setupHooks.launch(request, signal);
    },
  };
}
