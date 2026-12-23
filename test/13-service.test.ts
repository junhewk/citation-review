// Background service install, update, rollback and removal in temporary folders.
// The service manager is a stand-in that serves in this process. No real launchctl,
// systemctl or Task Scheduler call is ever made.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { Server } from 'node:http';
import { createServer, type AddressInfo } from 'node:net';
import { basename, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { parse } from 'smol-toml';
import { listenHttp } from '../src/adapters/http.js';
import { projectServer } from '../src/adapters/mcp.js';
import type { McpServer } from '../src/adapters/protocol.js';
import { Fault, wait } from '../src/core/common.js';
import { Engine } from '../src/core/engine.js';
import { PRODUCT } from '../src/core/product.js';
import { withoutRegistration, withRegistration, readCodex, registration } from '../src/service/codex.js';
import { atomicWrite, fileHooks, instanceFile, readToken, settingsFile, stateFile } from '../src/service/paths.js';
import { serve } from '../src/service/serve.js';
import { LABEL, serviceHooks, updateNeeded, UNIT } from '../src/service/service.js';
import {
  connectCodex,
  disconnectCodex,
  discoveryHooks,
  failureNotice,
  optedOut,
  runDisconnect,
  runSetup,
  setupHooks,
  unattended,
  updateReady,
} from '../src/service/setup.js';
import { Jobs } from '../src/storage/jobs.js';
import { temporary } from './synthetic.js';

const fake: McpServer = { name: PRODUCT, version: '0', tools: [{ name: 'doctor' }], call: async () => ({}) };

async function freePort() {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

type Fixture = {
  root: string;
  source: string;
  config: string;
  codex: string;
  copies: () => string[];
  calls: string[];
  notices: string[];
  /** Builds containing this text never start listening. */
  broken: { build?: string };
  /** What the stand-in server answers to the busy check. */
  working: boolean;
};

/** Temporary HOME, CODEX_HOME and settings, a stand-in service manager and a tiny server build. */
async function fixture(platform: NodeJS.Platform, work: (context: Fixture) => Promise<void>) {
  const environment = { ...process.env };
  const real = { ...serviceHooks };
  const helper = { ...setupHooks };
  const files = { ...fileHooks };
  const running = new Set<Server>();
  await temporary('citation-review-service-', async (root) => {
    const context: Fixture = {
      root,
      source: join(root, 'build'),
      // Characters that launchd and systemd files must escape.
      config: join(root, 'settings & $data'),
      codex: join(root, 'codex'),
      copies: () => {
        const folder = join(context.config, 'server');
        return existsSync(folder) ? readdirSync(folder).sort() : [];
      },
      calls: [],
      notices: [],
      broken: {},
      working: false,
    };
    for (const name of Object.keys(process.env)) {
      if (/^(CITATION_REVIEW_|MED_REF_)/u.test(name)) delete process.env[name];
    }
    Object.assign(process.env, {
      HOME: join(root, 'home'),
      USERPROFILE: join(root, 'home'),
      CODEX_HOME: context.codex,
      CITATION_REVIEW_CONFIG_DIR: context.config,
      XDG_CONFIG_HOME: join(root, 'xdg'),
      SystemRoot: 'C:\\Windows',
    });
    mkdirSync(context.source);
    writeFileSync(join(context.source, 'index.mjs'), '// build one\n');
    const stop = () => {
      for (const server of running) {
        server.closeAllConnections();
        server.close();
      }
      running.clear();
    };
    const start = () => {
      const state = JSON.parse(readFileSync(stateFile(), 'utf8')) as { entry: string; port: number };
      assert(existsSync(state.entry), 'the private copy exists before the service starts');
      if (context.broken.build && readFileSync(state.entry, 'utf8').includes(context.broken.build)) return;
      const stand = { ...fake, busy: async () => context.working };
      void listenHttp(stand, readToken()!, state.port).then(({ server, instance }) => {
        running.add(server);
        atomicWrite(instanceFile(), instance);
      });
    };
    serviceHooks.platform = platform;
    serviceHooks.ports = [await freePort(), await freePort()];
    serviceHooks.delay = () => wait(2);
    serviceHooks.command = (program, args) => {
      const line = program.replaceAll('\\', '/').split('/').at(-1) + ' ' + args.join(' ');
      context.calls.push(line);
      if (program === 'launchctl' && args[0] === 'bootstrap') start();
      else if (program === 'launchctl' && args[0] === 'bootout') stop();
      else if (program === 'systemctl' && args.includes('enable')) start();
      else if (program === 'systemctl' && args.includes('stop')) stop();
      else if (line.startsWith('powershell.exe')) {
        const script = args.at(-1)!;
        if (script.includes('Start-ScheduledTask')) start();
        if (script.includes('Unregister-ScheduledTask')) stop();
      }
    };
    setupHooks.platform = platform;
    setupHooks.unattended = () => false;
    setupHooks.desktop = () => '100:launch';
    setupHooks.notify = (message) => (context.notices.push(message), true);
    setupHooks.korean = () => true;
    try {
      await work(context);
    } finally {
      stop();
      Object.assign(serviceHooks, real);
      Object.assign(setupHooks, helper);
      Object.assign(fileHooks, files);
      for (const name of Object.keys(process.env)) if (!(name in environment)) delete process.env[name];
      Object.assign(process.env, environment);
    }
  });
}

const original = [
  'model = "example"',
  '',
  '[plugins."citation-review@citation-review"]',
  'enabled = true',
  '',
  '[mcp_servers.other]',
  'command = "other"',
].join('\n');

/** Windows accounts without the symlink privilege cannot make file links, as in project-paths.test.ts. */
async function codexBlock(t: TestContext, link: typeof symlinkSync, platform: NodeJS.Platform) {
  await fixture('linux', async (context) => {
    const token = 'ef'.repeat(32);
    mkdirSync(context.codex);
    mkdirSync(context.config);
    writeFileSync(join(context.config, 'http.token'), token);
    const file = join(context.codex, 'config.toml');
    for (const text of ['', original, original + '\n', original.replaceAll('\n', '\r\n') + '\r\n']) {
      const port = serviceHooks.ports[1]!;
      const registered = withRegistration(text, token, port);
      const entry = (parse(registered).mcp_servers as any)[PRODUCT];
      assert.equal(entry.url, 'http://127.0.0.1:' + port + '/mcp');
      assert.equal(entry.http_headers.Authorization, 'Bearer ' + token);
      assert.deepEqual(withoutRegistration(registered, token), { rest: text, port });
      assert.throws(() => withoutRegistration(registered.replace('600', '60'), token), { code: 'codex_entry_unmanaged' });
      assert.throws(() => withoutRegistration(registered, null), { code: 'codex_entry_unmanaged' });
    }
    assert.throws(() => withRegistration('mcp_servers = { other = { command = "x" } }\n', token, 17873), {
      code: 'codex_config_unsupported',
    });
    assert.throws(() => withoutRegistration('[mcp_servers.citation-review]\ncommand = "mine"\n', token), {
      code: 'codex_entry_unmanaged',
    });
    assert.throws(() => withoutRegistration('not = = toml', token), { code: 'codex_config_invalid' });
    writeFileSync(file, '[mcp_servers."citation-review"]\nurl = "http://127.0.0.1:1/mcp"\n');
    assert.equal(registration(), 'foreign');
    writeFileSync(join(context.root, 'elsewhere.toml'), original);
    renameSync(file, file + '.old');
    try {
      link(join(context.root, 'elsewhere.toml'), file);
    } catch (error) {
      if (platform !== 'win32' || (error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
      t.diagnostic('File symlink creation denied by Windows. The link checks did not run.');
      return;
    }
    assert.throws(() => readCodex(file), { code: 'codex_config_unsupported' });
    assert.equal(registration(), 'foreign');
  });
}

test('the Codex block is added and removed without touching other settings', (t) =>
  codexBlock(t, symlinkSync, process.platform));

test('the Codex block checks pass where Windows denies file links', (t) =>
  codexBlock(
    t,
    () => {
      throw Object.assign(new Error('A required privilege is not held by the client'), { code: 'EPERM' });
    },
    'win32'
  ));

test('connect installs a private copy, updates it, rolls back failures and removes everything', async () => {
  await fixture('darwin', async (context) => {
    mkdirSync(context.codex);
    const file = join(context.codex, 'config.toml');
    writeFileSync(file, original);
    const state = () => JSON.parse(readFileSync(stateFile(), 'utf8'));
    const count = (text: string) => context.calls.filter((line) => line.includes(text)).length;

    const first = await connectCodex(context.source);
    assert.deepEqual([first.changed, first.port], [true, serviceHooks.ports[0]]);
    const token = readToken()!;
    const registered = readFileSync(file, 'utf8');
    assert(registered.startsWith(original + '\n'));
    assert(registered.includes('Bearer ' + token));
    if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
    const plist = readFileSync(join(process.env.HOME!, 'Library/LaunchAgents', LABEL + '.plist'), 'utf8');
    assert(plist.includes('<string>serve</string>'));
    assert(plist.includes('<string>' + context.config.replace('&', '&amp;') + '</string>'));
    assert(state().entry.startsWith(join(context.config, 'server', '0.3.2-')));
    assert.equal(count('launchctl bootstrap'), 1);

    const again = await connectCodex(context.source);
    assert.equal(again.changed, false);
    assert.equal(count('launchctl bootstrap'), 1, 'an unchanged healthy service is left running');

    // An older installed version is replaced and its copy removed.
    const installed = state();
    const older = join(context.config, 'server', '0.2.9-' + 'a'.repeat(16));
    renameSync(join(installed.entry, '..'), older);
    atomicWrite(stateFile(), JSON.stringify({ ...installed, entry: join(older, 'index.mjs') }));
    assert.equal(updateNeeded(state()), true);
    await connectCodex(context.source);
    assert.deepEqual(context.copies(), [state().entry.split('/').at(-2)]);
    assert.equal(updateNeeded(state()), false);
    assert.equal(readFileSync(file, 'utf8'), registered, 'the port and block stay the same');

    // A new build that does not start: the previous service comes back, settings unchanged.
    const before = state();
    writeFileSync(join(context.source, 'index.mjs'), '// broken build\n');
    context.broken.build = 'broken';
    await assert.rejects(connectCodex(context.source), { code: 'service_not_ready' });
    assert.deepEqual(state(), before);
    assert.equal(readFileSync(file, 'utf8'), registered);
    assert.deepEqual(context.copies(), [before.entry.split('/').at(-2)]);
    assert.equal(await serviceHooks.ready(token, before.port), true, 'the previous server serves again');
    context.broken.build = undefined;

    const removed = await disconnectCodex();
    assert.equal(removed.removed, true);
    assert.equal(readFileSync(file, 'utf8'), original);
    assert.equal(optedOut(), true);
    assert.equal(readToken(), null);
    assert.equal(existsSync(stateFile()), false);
    assert.deepEqual(context.copies(), []);
    assert.equal(existsSync(join(process.env.HOME!, 'Library/LaunchAgents', LABEL + '.plist')), false);
    assert.equal(await serviceHooks.ready(token, before.port), false);
  });
});

test('a Node.js inside the plugin folder is copied with the server', async () => {
  await fixture('darwin', async (context) => {
    // The classroom kit ships its own Node.js beside the server, inside the plugin folder.
    const bundled = join(context.root, 'runtime', 'node');
    mkdirSync(join(context.root, 'runtime'));
    writeFileSync(bundled, 'node binary');
    serviceHooks.node = bundled;
    await connectCodex(context.source);
    const state = JSON.parse(readFileSync(stateFile(), 'utf8'));
    assert.equal(state.node, join(state.entry, '..', 'runtime', 'node'));
    assert.equal(readFileSync(state.node, 'utf8'), 'node binary');
    assert.equal(updateNeeded(state), false);
  });
});

test('a busy port moves to the next one, and an unmanaged entry changes nothing', async () => {
  await fixture('linux', async (context) => {
    const blocker = createServer();
    await new Promise<void>((resolve) => blocker.listen(serviceHooks.ports[0], '127.0.0.1', resolve));
    try {
      mkdirSync(context.codex);
      const file = join(context.codex, 'config.toml');
      writeFileSync(file, '[mcp_servers.citation-review]\ncommand = "mine"\n');
      await assert.rejects(connectCodex(context.source), { code: 'codex_entry_unmanaged' });
      assert.equal(context.calls.length, 0);
      assert.equal(readToken(), null);
      writeFileSync(file, '');
      const result = await connectCodex(context.source);
      assert.equal(result.port, serviceHooks.ports[1]);
      const unit = readFileSync(join(process.env.XDG_CONFIG_HOME!, 'systemd/user', UNIT), 'utf8');
      assert.match(unit, /^ExecStart=".+" ".+index\.mjs" "serve" "--config-dir" ".+"$/mu);
      assert(unit.includes('"' + context.config.replace('$', '$$$$') + '"'));
      assert(context.calls.includes('systemctl --user daemon-reload'));
      await disconnectCodex();
      assert(context.calls.includes('systemctl --user disable ' + UNIT));
      assert.equal(readFileSync(file, 'utf8'), '');
    } finally {
      blocker.close();
    }
  });
});

test('Windows falls back to starting with ChatGPT when the sign-in trigger is denied', async () => {
  await fixture('win32', async (context) => {
    const manage = serviceHooks.command;
    let denied = false;
    serviceHooks.command = (program, args) => {
      if (args.at(-1)!.includes('New-ScheduledTaskTrigger')) {
        denied = true;
        // The real command maps exit code 5 to task_denied.
        throw new Fault('task_denied', 'denied');
      }
      manage(program, args);
    };
    await connectCodex(context.source);
    assert(denied);
    const state = JSON.parse(readFileSync(stateFile(), 'utf8'));
    assert.equal(state.startOnOpen, true);
    assert.equal(readFileSync(join(context.config, 'task-' + state.taskId), 'utf8'), 'enabled\n');
    const registrations = context.calls.filter((line) => line.includes('Register-ScheduledTask -TaskName'));
    assert.equal(registrations.length, 1);
    assert(!registrations[0]!.includes('-Trigger'));
    assert(registrations[0]!.includes('serve --windows-task ' + state.taskId));
    await disconnectCodex();
    assert(context.calls.some((line) => line.includes('Unregister-ScheduledTask')));
    assert.equal(existsSync(join(context.config, 'task-' + state.taskId)), false);
  });
});

test('the plugin installs once per ChatGPT launch and respects turning it off', async () => {
  await fixture('darwin', async (context) => {
    process.env.CITATION_REVIEW_DESKTOP_PLUGIN = '1';
    process.env.CITATION_REVIEW_PYTHON = '/opt/python/bin/python3';
    assert.equal(await runSetup('update', 100, context.source), 'current');
    assert.equal(await runSetup('offer', 100, context.source), 'installed');
    assert.equal(context.notices.length, 1);
    assert.match(context.notices[0]!, /ChatGPT/u);
    assert.deepEqual(JSON.parse(readFileSync(settingsFile(), 'utf8')), {
      PYTHON: '/opt/python/bin/python3',
    });
    assert.equal(await runSetup('offer', 100, context.source), 'already_checked');
    setupHooks.desktop = () => '100:next';
    assert.equal(await runSetup('offer', 100, context.source), 'installed');
    assert.equal(context.calls.filter((line) => line.includes('bootstrap')).length, 1, 'no reinstall');
    // A changed setting is applied by the update entry at the next launch.
    process.env.CITATION_REVIEW_PYTHON = '/opt/other/python3';
    setupHooks.desktop = () => '100:third';
    assert.equal(await runSetup('update', 100, context.source), 'updated');
    assert.equal(context.calls.filter((line) => line.includes('bootstrap')).length, 2);
    assert.equal(context.notices.length, 2);

    await disconnectCodex();
    setupHooks.desktop = () => '100:fourth';
    assert.equal(await runSetup('offer', 100, context.source), 'opted_out');
    assert.equal(await runSetup('update', 100, context.source), 'opted_out');
    assert.equal(context.calls.filter((line) => line.includes('bootstrap')).length, 2);
    // connect codex is new consent.
    await connectCodex(context.source);
    assert.equal(optedOut(), false);
  });
});

test('a failed install shows one notice and tries again at the next launch', async () => {
  await fixture('darwin', async (context) => {
    process.env.CITATION_REVIEW_DESKTOP_PLUGIN = '1';
    context.broken.build = 'build';
    assert.equal(await runSetup('offer', 100, context.source), 'service_not_ready');
    setupHooks.desktop = () => '100:next';
    assert.equal(await runSetup('offer', 100, context.source), 'service_not_ready');
    assert.equal(context.notices.length, 1);
    assert.equal(readToken(), null);
    assert.equal(existsSync(join(context.codex, 'config.toml')), false);
    assert.deepEqual(context.copies(), []);
    setupHooks.desktop = () => null;
    assert.equal(await runSetup('offer', 100, context.source), 'not_desktop');
    setupHooks.unattended = unattended;
    assert.equal(await runSetup('offer', 100, context.source), 'skipped', 'tests and CI never install');
  });
});

test('a failure notice names the cause it has', () => {
  assert.match(failureNotice('port_busy')[0]!, /port/u);
  assert.match(failureNotice('codex_config_unsupported')[0]!, /config\.toml/u);
  assert.match(failureNotice('unsupported_platform')[0]!, /Node\.js/u);
  assert.match(failureNotice('task_denied')[0]!, /Task Scheduler/u);
});

test('discovery starts the helper only for Codex in a state that needs it', async () => {
  await fixture('darwin', async (context) => {
    const launched: string[] = [];
    setupHooks.launch = (request) => void launched.push(request);
    discoveryHooks('offer').onInitialize!('claude-ai');
    discoveryHooks('offer').onInitialize!(null);
    assert.deepEqual(launched, []);
    discoveryHooks('offer').onInitialize!('codex-mcp-client');
    discoveryHooks('update').onInitialize!('codex-mcp-client');
    assert.deepEqual(launched, ['offer']);
    await connectCodex(context.source);
    discoveryHooks('offer').onInitialize!('codex-mcp-client');
    discoveryHooks('update').onInitialize!('codex-mcp-client');
    assert.deepEqual(launched, ['offer'], 'an installed current service needs nothing');
    await disconnectCodex();
    discoveryHooks('offer').onInitialize!('codex-mcp-client');
    assert.deepEqual(launched, ['offer'], 'turned off stays off');
  });
});

test('the service is turned off and on from chat, also while the service answers', async () => {
  await fixture('darwin', async (context) => {
    const assets = pathToFileURL(context.source + '/');
    const local = projectServer(assets);
    const inside = projectServer(assets, { service: true });
    const ask = (server: typeof local, value: string) =>
      server.call('manage', { action: 'service', value }) as Promise<Record<string, unknown>>;
    let later = 0;
    setupHooks.disconnectLater = () => void later++;
    try {
      const { note, ...idle } = await ask(local, 'status');
      assert.deepEqual(idle, { service: 'off', turned_off_by_user: undefined, answering: 'local', needed_here: false });
      assert.match(String(note), /connected without it/u);
      assert.equal((await ask(local, 'on')).service, 'on');
      assert.equal((await ask(inside, 'status')).service, 'on');
      assert.equal((await ask(inside, 'on')).service, 'on');
      // The running service answers first and is stopped afterwards by a helper.
      assert.equal((await ask(inside, 'off')).service, 'turning_off');
      assert.equal(later, 1);
      assert.equal((await ask(local, 'status')).service, 'on');
      assert.equal(await runDisconnect(0), 'removed');
      const { note: _, ...off } = await ask(local, 'status');
      assert.deepEqual(off, { service: 'off', turned_off_by_user: true, answering: 'local', needed_here: false });
      // Asking in chat overrides the earlier "off".
      assert.equal((await ask(local, 'on')).service, 'on');
      assert.equal(optedOut(), false);
      assert.equal((await ask(local, 'off')).service, 'off');
      assert.equal(optedOut(), true);
      await assert.rejects(ask(local, 'restart'), { code: 'invalid_value' });
    } finally {
      await local.close();
      await inside.close();
    }
  });
});

const readState = () => JSON.parse(readFileSync(stateFile(), 'utf8'));

test('config.toml and its backup are restricted to the user before the token goes in', async () => {
  await fixture('linux', async (context) => {
    mkdirSync(context.codex);
    const file = join(context.codex, 'config.toml');
    writeFileSync(file, original);
    const restricted: [string, number][] = [];
    const protect = fileHooks.protect;
    fileHooks.protect = (target, directory) => {
      restricted.push([basename(target).replace(/\.[0-9a-f]{12}\.tmp$/u, ''), statSync(target).size]);
      protect(target, directory);
    };
    await connectCodex(context.source);
    // Each new file was still empty when its access was restricted.
    assert.deepEqual(restricted, [
      ['config.toml.citation-review.bak', 0],
      ['config.toml', 0],
    ]);
    const backup = file + '.citation-review.bak';
    assert.equal(readFileSync(backup, 'utf8'), original);
    if (process.platform !== 'win32') assert.equal(statSync(backup).mode & 0o777, 0o600);
  });
});

test('a registration waits for the shared settings lock and keeps the entry added meanwhile', async () => {
  await fixture('linux', async (context) => {
    mkdirSync(context.codex);
    const file = join(context.codex, 'config.toml');
    writeFileSync(file, original + '\n');
    // Stands in for Evidence Review: under its lock it saves what it had read plus its own entry.
    const holder = `
      const fs = require('node:fs');
      const { DatabaseSync } = require('node:sqlite');
      const [lockFile, file] = process.argv.slice(1);
      const lock = new DatabaseSync(lockFile);
      lock.exec('BEGIN EXCLUSIVE');
      const read = fs.readFileSync(file, 'utf8');
      process.stdout.write('locked');
      setTimeout(() => {
        fs.writeFileSync(file, read + '\\n[mcp_servers.med-lit]\\ncommand = "med-lit"\\n');
        lock.close();
      }, 1000);`;
    const other = spawn(process.execPath, ['-e', holder, join(context.codex, 'config.med-lit.lock'), file]);
    const exited = once(other, 'exit');
    await once(other.stdout, 'data');
    await connectCodex(context.source);
    await exited;
    const servers = parse(readFileSync(file, 'utf8')).mcp_servers as object;
    assert.deepEqual(Object.keys(servers).sort(), ['citation-review', 'med-lit', 'other']);
  });
});

test('an edit made while the settings are being saved is not overwritten', async () => {
  await fixture('linux', async (context) => {
    mkdirSync(context.codex);
    const file = join(context.codex, 'config.toml');
    writeFileSync(file, original);
    const protect = fileHooks.protect;
    fileHooks.protect = (target, directory) => {
      protect(target, directory);
      // A program that takes no lock saves the file after the new text was prepared.
      if (/config\.toml\.[0-9a-f]{12}\.tmp$/u.test(target)) writeFileSync(file, 'model = "edited"\n');
    };
    await assert.rejects(connectCodex(context.source), { code: 'codex_config_changed' });
    assert.equal(readFileSync(file, 'utf8'), 'model = "edited"\n');
  });
});

test('removal deletes only the copies this program installed', async () => {
  await fixture('darwin', async (context) => {
    // The settings folder may be one that already holds someone else's server files.
    const server = join(context.config, 'server');
    mkdirSync(join(server, 'other-project'), { recursive: true });
    writeFileSync(join(server, 'other-project', 'main.js'), 'keep');
    writeFileSync(join(server, 'notes.txt'), 'keep');
    await connectCodex(context.source);
    // Left behind by a setup that was interrupted while copying.
    mkdirSync(join(server, '0.2.0-' + 'b'.repeat(16) + '.tmp-Ab12Cd'));
    await disconnectCodex();
    assert.deepEqual(context.copies(), ['notes.txt', 'other-project']);
    assert.equal(readFileSync(join(server, 'other-project', 'main.js'), 'utf8'), 'keep');
    rmSync(server, { recursive: true });
    await connectCodex(context.source);
    await disconnectCodex();
    assert.equal(existsSync(server), false, 'an empty folder is removed');
  });
});

test('a failed update keeps the earlier settings and is retried', async () => {
  await fixture('darwin', async (context) => {
    const saved = () => JSON.parse(readFileSync(settingsFile(), 'utf8'));
    const earlier = { PYTHON: '/old/python3', PUBMED_KEY: 'old-key' };
    const later = { PYTHON: '/new/python3', PUBMED_KEY: 'new-key' };
    process.env.CITATION_REVIEW_PYTHON = earlier.PYTHON;
    process.env.CITATION_REVIEW_PUBMED_KEY = earlier.PUBMED_KEY;
    await connectCodex(context.source);
    process.env.CITATION_REVIEW_PYTHON = later.PYTHON;
    process.env.CITATION_REVIEW_PUBMED_KEY = later.PUBMED_KEY;

    // The running service cannot be stopped.
    const manage = serviceHooks.command;
    serviceHooks.command = (program, args) => {
      if (args[0] === 'bootout') throw new Fault('service_manager_failed', 'synthetic');
      manage(program, args);
    };
    await assert.rejects(connectCodex(context.source), { code: 'service_manager_failed' });
    assert.deepEqual(saved(), earlier);
    assert.equal(updateReady(), true);

    // The new server does not start, so the previous one comes back with the earlier settings.
    const starts: object[] = [];
    serviceHooks.command = (program, args) => {
      if (args[0] !== 'bootstrap') return manage(program, args);
      starts.push(saved());
      if (starts.length > 1) manage(program, args);
    };
    await assert.rejects(connectCodex(context.source), { code: 'service_not_ready' });
    assert.deepEqual(starts, [later, earlier]);
    assert.deepEqual(saved(), earlier);
    assert.equal(updateReady(), true);
  });
});

test('a second Codex folder is refused before anything changes', async () => {
  await fixture('darwin', async (context) => {
    await connectCodex(context.source);
    const token = readToken();
    const state = readFileSync(stateFile(), 'utf8');
    const calls = context.calls.length;
    const second = join(context.root, 'second');
    process.env.CODEX_HOME = second;
    await assert.rejects(connectCodex(context.source), { code: 'codex_home_in_use' });
    await assert.rejects(disconnectCodex(), { code: 'codex_home_in_use' });
    assert.equal(existsSync(second), false);
    assert.deepEqual([context.calls.length, readToken(), optedOut()], [calls, token, false]);
    assert.equal(readFileSync(stateFile(), 'utf8'), state);
    process.env.CITATION_REVIEW_DESKTOP_PLUGIN = '1';
    assert.equal(await runSetup('offer', 100, context.source), 'codex_home_in_use');
    assert.match(context.notices[0]!, /다른 Codex 폴더/u);
    // Removing without CODEX_HOME reaches the connected folder, and then the other one can connect.
    delete process.env.CODEX_HOME;
    await disconnectCodex();
    assert.equal(readFileSync(join(context.codex, 'config.toml'), 'utf8'), '');
    process.env.CODEX_HOME = second;
    await connectCodex(context.source);
    assert.equal(registration(), 'managed');
  });
});

test('an interrupted update is completed at the next launch', async () => {
  await fixture('darwin', async (context) => {
    process.env.CITATION_REVIEW_DESKTOP_PLUGIN = '1';
    await connectCodex(context.source);
    writeFileSync(join(context.source, 'index.mjs'), '// build two\n');
    // Keep what is on disk at the moment the new server is started.
    let onDisk = '';
    const manage = serviceHooks.command;
    serviceHooks.command = (program, args) => {
      if (args[0] === 'bootstrap') onDisk = readFileSync(stateFile(), 'utf8');
      manage(program, args);
    };
    await connectCodex(context.source);
    // As if the installer had been ended right there: that state, and no server running.
    manage('launchctl', ['bootout']);
    writeFileSync(stateFile(), onDisk);
    assert.equal(updateReady(), true);
    assert.equal(await runSetup('update', 100, context.source), 'updated');
    assert.equal(readState().pending, undefined);
    assert.equal(await serviceHooks.ready(readToken()!, readState().port), true);
  });
});

test('a rollback that fails is reported and finished at the next launch', async () => {
  await fixture('darwin', async (context) => {
    process.env.CITATION_REVIEW_DESKTOP_PLUGIN = '1';
    await connectCodex(context.source);
    process.env.CITATION_REVIEW_PYTHON = '/other/python3';
    const manage = serviceHooks.command;
    serviceHooks.command = (program, args) => {
      if (args[0] === 'bootstrap') throw new Fault('service_manager_failed', 'synthetic');
      manage(program, args);
    };
    assert.equal(await runSetup('update', 100, context.source), 'rollback_failed');
    const log = readFileSync(join(context.config, 'setup.log'), 'utf8');
    assert.match(log, / service_manager_failed\n.+ rollback_failed\n/u);
    assert.match(context.notices[0]!, /되돌리지 못했습니다/u);
    assert(readState().pending);
    serviceHooks.command = manage;
    setupHooks.desktop = () => '100:next';
    assert.equal(await runSetup('update', 100, context.source), 'updated');
    assert.equal(readState().pending, undefined);
  });
});

test('automatic setup rechecks consent and the Codex settings once it holds the lock', async () => {
  await fixture('darwin', async (context) => {
    process.env.CITATION_REVIEW_DESKTOP_PLUGIN = '1';
    const optOut = join(context.config, 'opt-out');
    // korean() runs after the first checks and before the installation.
    setupHooks.korean = () => (atomicWrite(optOut, 'off\n'), true);
    assert.equal(await runSetup('offer', 100, context.source), 'opted_out');
    rmSync(optOut);
    setupHooks.desktop = () => '100:next';
    setupHooks.korean = () => {
      mkdirSync(context.codex);
      writeFileSync(join(context.codex, 'config.toml'), '[mcp_servers.citation-review]\ncommand = "mine"\n');
      return true;
    };
    assert.equal(await runSetup('offer', 100, context.source), 'existing_config');
    assert.deepEqual([context.calls.length, context.notices.length, readToken()], [0, 0, null]);
  });
});

test('Windows starts the fallback task only with consent and from ChatGPT desktop', async () => {
  await fixture('win32', async (context) => {
    process.env.CITATION_REVIEW_DESKTOP_PLUGIN = '1';
    setupHooks.launch = () => {};
    const manage = serviceHooks.command;
    const starts: { script: string; timeout?: number }[] = [];
    serviceHooks.command = (program, args, allowed, timeout) => {
      const script = args.at(-1)!;
      if (script.includes('New-ScheduledTaskTrigger')) throw new Fault('task_denied', 'synthetic');
      // The start-on-open script is only recorded: the stand-in server is already listening.
      if (script.includes('Start-ScheduledTask -InputObject')) starts.push({ script, timeout });
      else manage(program, args, allowed, timeout);
    };
    await connectCodex(context.source);
    const discover = () => discoveryHooks('update').beforeToolsList!('codex-mcp-client', new AbortController().signal);
    await discover();
    assert.equal(starts.length, 1);
    const { script, timeout } = starts[0]!;
    // The desktop check ends the script before anything is started.
    const gate = script.indexOf('if (!$desktop) { exit 0 }');
    assert(gate > 0 && gate < script.indexOf('Start-ScheduledTask'));
    assert(script.includes("$item.Name -eq 'ChatGPT.exe'"));
    assert(script.includes('$parent = ' + process.ppid + '\n'));
    assert(script.includes('$job.Triggers.Count -eq 0'));
    assert(timeout! <= 15_000);
    // Turned off: not even a shell is started.
    atomicWrite(join(context.config, 'opt-out'), 'off\n');
    const calls = context.calls.length;
    await discover();
    assert.deepEqual([starts.length, context.calls.length], [1, calls]);
  });
});

test('serve releases the port when it cannot record its instance marker', async () => {
  await fixture('linux', async (context) => {
    // A folder where the marker belongs makes writing it fail.
    mkdirSync(join(context.config, 'instance', 'taken'), { recursive: true });
    writeFileSync(join(context.config, 'http.token'), 'ab'.repeat(32));
    const port = serviceHooks.ports[0]!;
    writeFileSync(join(context.config, 'service.json'), JSON.stringify({ entry: '', node: process.execPath, port }));
    const listen = Server.prototype.listen;
    const opened: Server[] = [];
    Server.prototype.listen = function (this: Server, ...args: unknown[]) {
      opened.push(this);
      return Reflect.apply(listen, this, args);
    } as unknown as typeof listen;
    try {
      await assert.rejects(serve(new URL('.', import.meta.url), ['--config-dir', context.config]), (error) =>
        ['EISDIR', 'ENOTEMPTY', 'EEXIST', 'EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException).code!)
      );
      assert.deepEqual(
        opened.map((server) => server.listening),
        [false]
      );
    } finally {
      Server.prototype.listen = listen;
      for (const server of opened) server.close();
    }
  });
});

test('an automatic update waits while the running service is working', async () => {
  await fixture('darwin', async (context) => {
    process.env.CITATION_REVIEW_DESKTOP_PLUGIN = '1';
    await connectCodex(context.source);
    process.env.CITATION_REVIEW_PYTHON = '/other/python3';
    context.working = true;
    const calls = context.calls.length;
    assert.equal(await runSetup('update', 100, context.source), 'service_busy');
    assert.deepEqual([context.calls.length, context.notices.length], [calls, 0], 'the service is left alone');
    assert.equal(existsSync(settingsFile()), false);
    // The same ChatGPT launch tries again once the work is done.
    context.working = false;
    assert.equal(await runSetup('update', 100, context.source), 'updated');
    // connect codex is an explicit request and does not wait.
    context.working = true;
    process.env.CITATION_REVIEW_PYTHON = '/third/python3';
    await connectCodex(context.source);
  });
});

test('the busy check needs the token and covers requests and background work', async () => {
  const token = 'cd'.repeat(32);
  const running: (() => void)[] = [];
  let working = false;
  const slow = {
    ...fake,
    call: () => new Promise<object>((resolve) => running.push(() => resolve({}))),
    busy: async () => working,
  };
  const { server } = await listenHttp(slow, token, 0);
  try {
    const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
    const headers: Record<string, string> = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    const post = (body: object) =>
      fetch(url + '/mcp', { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', ...body }) });
    const check = async () => (await fetch(url + '/busy', { headers })).json();
    assert.equal((await fetch(url + '/busy')).status, 401);
    assert.deepEqual(await check(), { busy: false });
    const hello = await post({ id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } });
    await hello.text();
    headers['Mcp-Session-Id'] = hello.headers.get('mcp-session-id')!;
    await post({ method: 'notifications/initialized' });
    const call = post({ id: 2, method: 'tools/call', params: { name: 'doctor', arguments: {} } });
    while (!running.length) await wait(2);
    assert.deepEqual(await check(), { busy: true }, 'a request is in progress');
    running[0]!();
    await (await call).text();
    assert.deepEqual(await check(), { busy: false });
    working = true;
    assert.deepEqual(await check(), { busy: true }, 'the server reports background work');
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test('requests and jobs of open projects count as busy', async () => {
  await temporary('citation-review-busy-', async (root) => {
    const mcp = projectServer(new URL('.', import.meta.url));
    const jobs = Object.getOwnPropertyDescriptor(Jobs.prototype, 'busy')!;
    const doctor = Engine.prototype.doctor;
    // The request is held inside its work, so the check cannot run before or after it.
    let release = () => {};
    let entered = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const inside = new Promise<void>((resolve) => (entered = resolve));
    Engine.prototype.doctor = async function (this: Engine) {
      entered();
      await held;
      return doctor.call(this);
    };
    try {
      assert.equal(await mcp.busy(), false);
      const request = mcp.call('manage', { action: 'doctor', project_dir: root });
      await Promise.race([inside, request]);
      assert.equal(await mcp.busy(), true, 'a request is in progress');
      release();
      await request;
      assert.equal(await mcp.busy(), false);
      Object.defineProperty(Jobs.prototype, 'busy', { configurable: true, get: () => true });
      assert.equal(await mcp.busy(), true, 'a background job is running');
    } finally {
      release();
      Engine.prototype.doctor = doctor;
      Object.defineProperty(Jobs.prototype, 'busy', jobs);
      await mcp.close?.();
    }
  });
});

test('the plugin description says what installing it changes and how to turn it off', () => {
  const manifest = join(process.cwd(), 'plugins', 'citation-review', '.codex-plugin', 'plugin.json');
  const plugin = JSON.parse(readFileSync(manifest, 'utf8'));
  for (const text of [plugin.description, plugin.interface.longDescription] as string[])
    for (const word of ['백그라운드 서비스', '자동', '로그인', 'config.toml', 'Work', '꺼 줘'])
      assert(text.includes(word), word);
});

test('connect and remove leave a settings.json this program did not write', async () => {
  await fixture('darwin', async (context) => {
    mkdirSync(context.config, { recursive: true });
    const other = join(context.config, 'settings.json');
    const written = '{"PYTHON":"/somewhere/else/python","theme":"dark"}';
    writeFileSync(other, written);
    process.env.CITATION_REVIEW_PYTHON = '/opt/python/bin/python3';
    await connectCodex(context.source);
    assert.deepEqual(JSON.parse(readFileSync(settingsFile(), 'utf8')), { PYTHON: '/opt/python/bin/python3' });
    await disconnectCodex();
    assert.equal(existsSync(settingsFile()), false);
    assert.equal(readFileSync(other, 'utf8'), written);
  });
});
