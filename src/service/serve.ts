// `serve`: the background service, kept running by launchd, systemd or Task Scheduler.
import { once } from 'node:events';
import { closeSync, existsSync, ftruncateSync, openSync, writeSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { listenHttp } from '../adapters/http.js';
import { projectServer } from '../adapters/mcp.js';
import { ensure } from '../core/common.js';
import { atomicWrite, instanceFile, loadSettings, PORTS, readToken } from './paths.js';
import { readState } from './service.js';

const PROJECT_IDLE_MS = 10 * 60_000;
const GRACE_MS = 10_000;

export async function serve(assets: URL, args: string[]) {
  let marker: string | undefined;
  // Tests and release checks ask for any free port (0) and read back the one in use.
  let requested: number | undefined;
  if (args.length === 4 && args[0] === '--config-dir' && args[2] === '--port' && /^\d{1,5}$/u.test(args[3]!)) {
    requested = Number(args[3]);
    args = args.slice(0, 2);
  }
  if (process.platform === 'win32' && args.length === 2 && args[0] === '--windows-task' && /^[a-f0-9]{32}$/u.test(args[1]!)) {
    process.env.CITATION_REVIEW_CONFIG_DIR = process.cwd();
    marker = join(process.cwd(), 'task-' + args[1]);
    if (!existsSync(marker)) return;
  } else if (args.length === 2 && args[0] === '--config-dir') {
    process.env.CITATION_REVIEW_CONFIG_DIR = args[1];
  } else ensure(!args.length, 'invalid_command', 'Use serve, optionally with --config-dir and a folder.');
  loadSettings();
  const token = readToken();
  ensure(token, 'token_missing', 'Run connect codex first.');
  const mcp = projectServer(assets, { idleMs: PROJECT_IDLE_MS, service: true });
  const { server, instance } = await listenHttp(mcp, token, requested ?? readState()?.port ?? PORTS[0]!);
  const stop = () => {
    server.close();
    server.closeIdleConnections();
    setTimeout(() => server.closeAllConnections(), GRACE_MS).unref();
  };
  let watch: ReturnType<typeof setInterval> | undefined;
  try {
    atomicWrite(instanceFile(), instance);
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    if (requested !== undefined)
      process.stderr.write(`listening on 127.0.0.1:${(server.address() as AddressInfo).port}\n`);
    if (marker) {
      const enabled = marker;
      // Record the running process without ever recreating a removed enable file.
      try {
        const handle = openSync(enabled, 'r+');
        try {
          ftruncateSync(handle);
          writeSync(handle, String(process.pid));
        } finally {
          closeSync(handle);
        }
      } catch (error) {
        if (existsSync(enabled)) throw error;
        stop();
      }
      // The supervisor holds our stdin, so its end means the task was stopped.
      process.stdin.once('end', stop).once('close', stop).once('error', stop).resume();
      watch = setInterval(() => {
        if (!existsSync(enabled)) stop();
      }, 500);
      watch.unref();
    }
    await once(server, 'close');
  } finally {
    // After a failed start an open listener would keep this process alive, holding the port.
    if (server.listening) {
      server.close();
      server.closeAllConnections();
    }
    clearInterval(watch);
    if (marker) process.stdin.destroy();
    await mcp.close?.();
  }
}
