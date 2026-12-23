// "service off" and "service on" asked in chat one after the other, and what status says in
// between. The service manager is a stand-in and everything lives in a temporary home.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { projectServer } from '../src/adapters/mcp.js';
import { Fault } from '../src/core/common.js';
import { stateFile } from '../src/service/paths.js';
import { serviceHooks } from '../src/service/service.js';
import { connectCodex, optedOut, runDisconnect, setupHooks } from '../src/service/setup.js';
import { temporary } from './synthetic.js';

type Context = { codex: string; toml: string; config: string; fail: boolean; call: (value: string) => Promise<any>; inside: (value: string) => Promise<any> };

async function fixture(work: (context: Context) => Promise<void>) {
  const environment = { ...process.env };
  const real = { ...serviceHooks };
  const helper = { ...setupHooks };
  const script = process.argv[1]!;
  await temporary('citation-review-transitions-', async (root) => {
    for (const name of Object.keys(process.env))
      if (/^(CITATION_REVIEW_|MED_REF_|INVOCATION_ID$)/u.test(name)) delete process.env[name];
    const codex = join(root, 'custom-codex');
    const config = join(root, 'settings');
    Object.assign(process.env, {
      HOME: join(root, 'home'),
      USERPROFILE: join(root, 'home'),
      CODEX_HOME: codex,
      CITATION_REVIEW_CONFIG_DIR: config,
      XDG_CONFIG_HOME: join(root, 'xdg'),
    });
    const source = join(root, 'build');
    mkdirSync(source);
    writeFileSync(join(source, 'index.mjs'), '// build\n');
    // The helper that "off" starts does nothing here: each test runs it in this process.
    process.argv[1] = join(root, 'helper.mjs');
    writeFileSync(process.argv[1], '');
    const context = { codex, toml: join(codex, 'config.toml'), config, fail: false } as Context;
    serviceHooks.platform = 'darwin';
    serviceHooks.command = () => {
      if (context.fail) throw new Fault('service_manager_failed', 'stand-in failure');
    };
    serviceHooks.checkPort = async () => {};
    serviceHooks.ready = async () => true;
    serviceHooks.busy = async () => false;
    serviceHooks.delay = () => wait(1);
    setupHooks.platform = 'darwin';
    setupHooks.notify = () => true;
    const assets = pathToFileURL(source + '/');
    const local = projectServer(assets);
    const served = projectServer(assets, { service: true });
    const ask = (server: typeof local, value: string) => server.call('manage', { action: 'service', value });
    context.call = (value) => ask(local, value);
    context.inside = (value) => ask(served, value);
    try {
      await connectCodex(source);
      await work(context);
    } finally {
      await local.close();
      await served.close();
      Object.assign(serviceHooks, real);
      Object.assign(setupHooks, helper);
      process.argv[1] = script;
      for (const name of Object.keys(process.env)) if (!(name in environment)) delete process.env[name];
      Object.assign(process.env, environment);
    }
  });
}

const registered = (context: Context) =>
  existsSync(context.toml) && readFileSync(context.toml, 'utf8').includes('[mcp_servers.citation-review]');

test('"on" right after "off" keeps the service, though the removal was already under way', async () => {
  await fixture(async (context) => {
    assert.equal((await context.inside('off')).service, 'turning_off');
    assert.equal((await context.inside('status')).service, 'turning_off');
    const helper = runDisconnect(200);
    await wait(20);
    assert.equal((await context.inside('on')).service, 'on');
    assert.equal(await helper, 'cancelled');
    assert(existsSync(stateFile()) && registered(context), 'nothing was removed');
    assert.equal(optedOut(), false);
    assert.equal((await context.inside('status')).service, 'on');
  });
  // The same from a chat outside the service, before the helper has even started.
  await fixture(async (context) => {
    await context.inside('off');
    assert.equal((await context.call('on')).service, 'on');
    assert.equal(await runDisconnect(0), 'cancelled');
    assert(existsSync(stateFile()) && registered(context));
  });
});

test('of "off", "on", "off" only the last request removes the service', async () => {
  await fixture(async (context) => {
    await context.inside('off');
    const first = runDisconnect(100);
    await wait(10);
    await context.inside('on');
    await context.inside('off');
    const second = runDisconnect(300);
    assert.equal(await first, 'cancelled', 'the later request has its own wait for the reply');
    assert(registered(context));
    assert.equal(await second, 'removed');
    assert.equal(registered(context), false);
    assert.equal((await context.call('status')).service, 'off');
  });
});

test('status reads the installation in its own Codex folder and says how a removal ended', async () => {
  await fixture(async (context) => {
    // The service is started without CODEX_HOME.
    delete process.env.CODEX_HOME;
    assert.equal((await context.inside('status')).service, 'on');
    assert.equal((await context.call('status')).service, 'on');
    context.fail = true;
    process.env.CODEX_HOME = context.codex;
    await context.inside('off');
    assert.equal(await runDisconnect(0), 'failed');
    delete process.env.CODEX_HOME;
    const failed = await context.inside('status');
    assert.equal(failed.service, 'removal_failed', JSON.stringify(failed));
    assert.equal(failed.turned_off_by_user, true);
    // Turning it on again calls the removal off.
    context.fail = false;
    process.env.CODEX_HOME = context.codex;
    assert.equal((await context.call('on')).service, 'on');
    assert.equal((await context.call('status')).service, 'on');
  });
});
