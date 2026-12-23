// Streamable HTTP transport and the `serve` process, on loopback with temporary folders only.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { INSTANCE_HEADER, listenHttp } from '../src/adapters/http.js';
import { projectServer } from '../src/adapters/mcp.js';
import type { McpServer } from '../src/adapters/protocol.js';
import { listening, offline, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
const token = 'ab'.repeat(32);
const echo: McpServer = {
  name: 'citation-review',
  version: '0',
  tools: [{ name: 'echo' }],
  call: async (_name, args) => ({ args }),
};

function client(url: string) {
  let session = '';
  let sequence = 0;
  const post = (body: unknown, headers: Record<string, string> = {}, auth = token) =>
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + auth,
        ...(session ? { 'Mcp-Session-Id': session } : {}),
        ...headers,
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  const rpc = async (method: string, params?: object) => {
    const response = await post({ jsonrpc: '2.0', id: ++sequence, method, params });
    const id = response.headers.get('mcp-session-id');
    if (id) session = id;
    assert.equal(response.status, 200, method);
    return (await response.json()) as any;
  };
  const tool = async (name: string, args: object) => {
    const reply = await rpc('tools/call', { name, arguments: args });
    return { isError: reply.result.isError === true, value: JSON.parse(reply.result.content[0].text) };
  };
  return {
    post,
    rpc,
    tool,
    get session() {
      return session;
    },
    set session(value) {
      session = value;
    },
    async connect() {
      const hello = await rpc('initialize', {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'synthetic', version: '1' },
      });
      assert.equal(hello.result.protocolVersion, '2025-06-18');
      const notified = await post({ jsonrpc: '2.0', method: 'notifications/initialized' });
      assert.equal(notified.status, 202);
      return hello.result;
    },
  };
}

const status = (url: string, headers: Record<string, string>, method = 'POST') =>
  new Promise<number>((resolve, reject) => {
    const request = httpRequest(url, { method, headers }, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    });
    request.on('error', reject);
    request.end('{}');
  });

test('HTTP refuses other hosts, browsers, missing tokens and oversized or malformed requests', async (t) => {
  let now = 1_000_000;
  const { server, instance } = await listenHttp(echo, token, 0, { maxSessions: 2, idleMs: 1000, now: () => now });
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const port = (server.address() as AddressInfo).port;
  const url = 'http://127.0.0.1:' + port + '/mcp';
  const auth = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };

  const anonymous = await fetch(url, { method: 'POST', body: '{}' });
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.headers.get(INSTANCE_HEADER), instance);
  assert.equal((await client(url).post({}, {}, 'cd'.repeat(32))).status, 401);
  assert.equal(await status(url, { ...auth, Host: 'attacker.example:' + port }), 403);
  assert.equal(await status(url, { ...auth, Host: '127.0.0.1:' + (port + 1) }), 403);
  assert.equal(await status(url, { ...auth, Origin: 'http://127.0.0.1:' + port }), 403);
  assert.equal(await status(url.replace('/mcp', '/other'), auth), 404);
  assert.equal(await status(url, auth, 'GET'), 405);
  assert.equal((await client(url).post('{}', { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await client(url).post('x'.repeat(1024 * 1024 + 1))).status, 413);
  const broken = await client(url).post('{');
  assert.deepEqual([broken.status, ((await broken.json()) as any).error.code], [400, -32700]);
  assert.equal((await client(url).post([{ jsonrpc: '2.0', method: 'ping', id: 1 }])).status, 400);

  const a = client(url);
  const session = client(url);
  await a.connect();
  // A request before the initialized notification is answered with an error.
  const early = await session.rpc('initialize', { protocolVersion: '2025-11-25' });
  assert.equal(early.result.serverInfo.name, 'citation-review');
  assert.equal((await session.rpc('tools/list')).error.code, -32002);
  assert.deepEqual((await a.rpc('tools/list')).result.tools, [{ name: 'echo' }]);
  assert.deepEqual((await a.tool('echo', { n: 1 })).value, { args: { n: 1 } });
  const wrongVersion = await a.post({ jsonrpc: '2.0', id: 9, method: 'ping' }, { 'MCP-Protocol-Version': '2024-11-05' });
  assert.equal(wrongVersion.status, 400);
  // Two sessions are open and the limit is two.
  const third = await client(url).post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } });
  assert.equal(third.status, 503);
  const ended = await fetch(url, { method: 'DELETE', headers: { ...auth, 'Mcp-Session-Id': session.session } });
  assert.equal(ended.status, 200);
  assert.equal((await session.post({ jsonrpc: '2.0', id: 3, method: 'ping' })).status, 404);
  now += 5000;
  assert.equal((await a.post({ jsonrpc: '2.0', id: 4, method: 'ping' })).status, 404, 'idle sessions expire');
});

test('serve answers over HTTP with the same tools as stdio', async (t) => {
  await temporary('citation-review-serve-', async (root) => {
    const project = join(root, 'project');
    const settings = join(root, 'settings');
    await mkdir(project);
    writeFileSync(join(project, 'draft.md'), 'A claim [note Sample].\n');
    await mkdir(settings, { mode: 0o700 });
    writeFileSync(join(settings, 'http.token'), token + '\n', { mode: 0o600 });
    const child = spawn(
      process.execPath,
      [...(await offline(root)), fileURLToPath(new URL('index.mjs', assets)), 'serve', '--config-dir', settings, '--port', '0'],
      { cwd: root, env: { ...process.env, HOME: join(root, 'home'), USERPROFILE: join(root, 'home') } }
    );
    const exited = new Promise<number | null>((resolve) => child.once('exit', resolve));
    t.after(() => {
      child.kill();
    });
    let stderr = '';
    child.stderr.setEncoding('utf8').on('data', (text) => (stderr += text));
    const port = await listening(child);
    const instance = readFileSync(join(settings, 'instance'), 'utf8');
    const url = 'http://127.0.0.1:' + port + '/mcp';
    assert.equal((await fetch(url)).headers.get(INSTANCE_HEADER), instance, stderr);

    const mcp = client(url);
    const hello = await mcp.connect();
    assert.equal(hello.serverInfo.name, 'citation-review');
    assert.deepEqual(
      (await mcp.rpc('tools/list')).result.tools.map((item: { name: string }) => item.name),
      ['review', 'evidence', 'record', 'export', 'manage']
    );
    const opened = await mcp.tool('review', { project_dir: project, manuscript: 'draft.md' });
    assert.equal(opened.isError, false, JSON.stringify(opened.value));
    // A second session reaches the same open project through the run.
    const other = client(url);
    await other.connect();
    const seen = await other.tool('manage', { action: 'status', run: opened.value.run });
    assert.equal(seen.value.manuscript, 'draft.md', JSON.stringify(seen.value));
    child.kill('SIGTERM');
    const code = await exited;
    if (process.platform !== 'win32') assert.equal(code, 0, stderr);
  });
});

test('a long-running server releases idle projects and never serves a replaced folder', async () => {
  await temporary('citation-review-release-', async (root) => {
    const mcp = projectServer(assets);
    try {
      writeFileSync(join(root, 'draft.md'), 'A claim without a marker.\n');
      const open = async () =>
        (await mcp.call('review', { project_dir: root, manuscript: 'draft.md' })) as { run: string };
      let run = (await open()).run;
      const status = () => mcp.call('manage', { action: 'status', run });
      await status();
      await mcp.release(0);
      await status();
      // The run reopens the same database after release, but never creates a new one.
      await mcp.release(0);
      rmSync(join(root, '.citation-review'), { recursive: true, force: true });
      await assert.rejects(status(), { code: 'project_required' });
      assert.equal(existsSync(join(root, '.citation-review')), false);
      run = (await open()).run;
      await status();
      // Both data folders appearing later must still stop a review.
      await mkdir(join(root, '.med-ref'));
      await assert.rejects(open(), { code: 'two_data_folders' });
    } finally {
      await mcp.close?.();
    }
  });
});
