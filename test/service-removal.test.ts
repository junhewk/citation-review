// Turning the service off from chat. Temporary folders and a stand-in service manager only:
// no real launchctl, systemctl, systemd-run or Task Scheduler call is ever made.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { Fault, wait } from '../src/core/common.js';
import { stateFile } from '../src/service/paths.js';
import { serviceHooks } from '../src/service/service.js';
import {
  connectCodex,
  disconnectCodex,
  optedOut,
  runDisconnect,
  setupHooks,
  unattended,
} from '../src/service/setup.js';
import { temporary } from './synthetic.js';

type Fixture = {
  root: string;
  source: string;
  config: string;
  toml: string;
  notices: string[];
  /** Every command the service manager received, with whether Codex still had our entry then. */
  calls: { line: string; registered: boolean }[];
  fail: boolean;
};

async function fixture(platform: NodeJS.Platform, work: (context: Fixture) => Promise<void>) {
  const environment = { ...process.env };
  const real = { ...serviceHooks };
  const helper = { ...setupHooks };
  const [execPath, script] = [process.execPath, process.argv[1]!];
  await temporary('citation-review-removal-', async (root) => {
    const context: Fixture = {
      root,
      source: join(root, 'build'),
      config: join(root, 'settings'),
      toml: join(root, 'codex', 'config.toml'),
      notices: [],
      calls: [],
      fail: false,
    };
    for (const name of Object.keys(process.env))
      if (/^(CITATION_REVIEW_|MED_REF_|INVOCATION_ID$)/u.test(name)) delete process.env[name];
    Object.assign(process.env, {
      HOME: join(root, 'home'),
      USERPROFILE: join(root, 'home'),
      CODEX_HOME: join(root, 'codex'),
      CITATION_REVIEW_CONFIG_DIR: context.config,
      XDG_CONFIG_HOME: join(root, 'xdg'),
      SystemRoot: 'C:\\Windows',
    });
    mkdirSync(context.source);
    writeFileSync(join(context.source, 'index.mjs'), '// build\n');
    serviceHooks.platform = platform;
    serviceHooks.command = (program, args) => {
      if (context.fail) throw new Fault('service_manager_failed', 'stand-in failure');
      const registered =
        existsSync(context.toml) && readFileSync(context.toml, 'utf8').includes('[mcp_servers.citation-review]');
      context.calls.push({ line: program + ' ' + args.join(' '), registered });
    };
    serviceHooks.checkPort = async () => {};
    serviceHooks.ready = async () => true;
    serviceHooks.busy = async () => false;
    serviceHooks.delay = () => wait(1);
    setupHooks.platform = platform;
    setupHooks.unattended = () => false;
    setupHooks.notify = (message) => (context.notices.push(message), true);
    setupHooks.korean = () => false;
    try {
      await work(context);
    } finally {
      Object.assign(serviceHooks, real);
      Object.assign(setupHooks, helper);
      process.execPath = execPath;
      process.argv[1] = script;
      for (const name of Object.keys(process.env)) if (!(name in environment)) delete process.env[name];
      Object.assign(process.env, environment);
    }
  });
}

test('service off from chat starts its helper or says why not, also over SSH', async () => {
  await fixture('darwin', async (context) => {
    await connectCodex(context.source);
    // A stand-in for the helper records how it was started.
    const started = join(context.root, 'started.json');
    process.argv[1] = join(context.root, 'helper.mjs');
    writeFileSync(
      process.argv[1],
      `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(started)}, JSON.stringify(process.argv.slice(2)));\n`
    );
    setupHooks.disconnectLater();
    assert.equal(optedOut(), true, 'the choice is kept before the helper has run');
    for (let attempt = 0; attempt < 500 && !existsSync(started); attempt++) await wait(20);
    await wait(20);
    assert.deepEqual(JSON.parse(readFileSync(started, 'utf8')), ['service-setup', 'off', String(process.pid)]);

    // What holds back automatic setup does not hold back a removal that was asked for.
    setupHooks.unattended = unattended;
    process.env.SSH_CONNECTION = '192.0.2.1 50000 192.0.2.2 22';
    assert.equal(await runDisconnect(0), 'removed');
    assert.equal(existsSync(stateFile()), false);

    // A helper that does not start is an error in the reply, not "turning off".
    await connectCodex(context.source);
    process.execPath = join(context.root, 'missing-node');
    assert.throws(() => setupHooks.disconnectLater(), { code: 'removal_not_started' });
    await wait(50);
    setupHooks.platform = 'linux';
    process.env.INVOCATION_ID = 'unit';
    context.fail = true;
    assert.throws(() => setupHooks.disconnectLater(), { code: 'service_manager_failed' });

    // So is a removal that the helper could never do, and then nothing is changed.
    rmSync(join(context.config, 'opt-out'));
    writeFileSync(context.toml, '[mcp_servers.citation-review]\ncommand = "mine"\n');
    assert.throws(() => setupHooks.disconnectLater(), { code: 'codex_entry_unmanaged' });
    assert.equal(optedOut(), false);
  });
});

test('a helper that fails says so and leaves a record', async () => {
  await fixture('darwin', async (context) => {
    await connectCodex(context.source);
    context.fail = true;
    assert.equal(await runDisconnect(0), 'failed');
    assert.equal(context.notices.length, 1);
    assert.match(context.notices[0]!, /may still be running.*remove codex/u);
    assert.match(readFileSync(join(context.config, 'setup.log'), 'utf8'), /remove_failed service_manager_failed/u);
    assert.equal(optedOut(), true);
    context.fail = false;
    assert.equal((await disconnectCodex()).removed, true, 'and it can be finished');
  });
});

test('removal by the service clears the client first and spares its own task and Node.js', async () => {
  await fixture('win32', async (context) => {
    // The plugin's own Node.js is copied with the server, and the service runs on that copy.
    const bundled = join(context.root, 'runtime', 'node');
    mkdirSync(join(context.root, 'runtime'));
    writeFileSync(bundled, 'node binary');
    serviceHooks.node = bundled;
    await connectCodex(context.source);
    const state = JSON.parse(readFileSync(stateFile(), 'utf8')) as { entry: string; node: string };
    const unregistering = () => context.calls.filter((call) => call.line.includes('Unregister-ScheduledTask'));

    // The helper was started by the service, so it runs on the service's executable.
    serviceHooks.node = state.node;
    assert.equal(await runDisconnect(0), 'removed');
    assert.equal(unregistering().length, 1);
    assert.equal(unregistering()[0]!.registered, false, 'Codex no longer points here when the task is touched');
    assert(!unregistering()[0]!.line.includes('Stop-ScheduledTask'), 'ending its own task could end the helper');
    assert(existsSync(state.entry) && existsSync(state.node), 'the running copy is left whole');
    assert.equal(existsSync(stateFile()), false);
    assert.equal(optedOut(), true);

    // Run from outside: the leftover goes.
    serviceHooks.node = bundled;
    await disconnectCodex();
    assert.equal(existsSync(join(context.config, 'server')), false);

    // And from a terminal the running task is still ended.
    await connectCodex(context.source);
    await disconnectCodex();
    assert(unregistering().at(-1)!.line.includes('Stop-ScheduledTask'));
    assert.deepEqual(readdirSync(context.config).filter((name) => name.startsWith('task-')), []);
  });
});
