// Streamable HTTP with plain JSON replies on 127.0.0.1. The server never sends events of its own.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { Fault } from '../core/common.js';
import {
  connection,
  isMessage,
  MESSAGE_LIMIT,
  PROTOCOL_VERSIONS,
  rpcError,
  type McpServer,
} from './protocol.js';

export const INSTANCE_HEADER = 'x-citation-review-instance';
const SESSION_IDLE_MS = 60 * 60 * 1000;
const MAX_SESSIONS = 256;
const MAX_ACTIVE = 48;

type Session = {
  handle: ReturnType<typeof connection>;
  version: string;
  lastUsed: number;
  active: number;
};

export async function listenHttp(
  mcp: McpServer & { busy?(): Promise<boolean> },
  token: string,
  port: number,
  { idleMs = SESSION_IDLE_MS, maxSessions = MAX_SESSIONS, now = Date.now } = {}
) {
  const instance = randomBytes(16).toString('hex');
  const expected = Buffer.from('Bearer ' + token);
  const sessions = new Map<string, Session>();
  let active = 0;
  function expire() {
    const cutoff = now() - idleMs;
    for (const [id, session] of sessions) {
      if (!session.active && session.lastUsed < cutoff) sessions.delete(id);
    }
  }

  async function handle(request: IncomingMessage, response: ServerResponse) {
    function finish(status: number, body?: unknown) {
      response.statusCode = status;
      if (body !== undefined) response.setHeader('Content-Type', 'application/json');
      response.end(body === undefined ? undefined : JSON.stringify(body));
    }
    response.setHeader('Cache-Control', 'no-store');
    const headers = request.headersDistinct;
    const host = request.headers.host;
    const local = request.socket.localPort;
    // Browsers send Origin on cross-site requests and a foreign Host after DNS rebinding.
    if (
      headers.origin ||
      headers.host?.length !== 1 ||
      (host !== '127.0.0.1:' + local && host !== 'localhost:' + local)
    )
      return finish(403);
    const supplied = Buffer.from(request.headers.authorization ?? '');
    if (
      headers.authorization?.length !== 1 ||
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    ) {
      // Lets the installer check who holds the port before it sends the token.
      response.setHeader(INSTANCE_HEADER, instance);
      response.setHeader('WWW-Authenticate', 'Bearer');
      return finish(401);
    }
    // The installer asks before it replaces a running service.
    if (request.url === '/busy' && request.method === 'GET')
      return finish(200, { busy: active > 0 || Boolean(await mcp.busy?.()) });
    if (request.url !== '/mcp') return finish(404);
    if (request.method !== 'POST' && request.method !== 'DELETE') {
      response.setHeader('Allow', 'POST, DELETE');
      return finish(405);
    }
    const versions = headers['mcp-protocol-version'] ?? [];
    const ids = headers['mcp-session-id'] ?? [];
    if (versions.length > 1 || ids.length > 1 || (versions[0] && !PROTOCOL_VERSIONS.has(versions[0])))
      return finish(400);
    const id = ids[0];
    expire();
    if (request.method === 'DELETE') {
      if (!id) return finish(400);
      return finish(sessions.delete(id) ? 200 : 404);
    }
    if (request.headers['content-type']?.split(';')[0]!.trim().toLowerCase() !== 'application/json')
      return finish(415);
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > MESSAGE_LIMIT) {
        response.setHeader('Connection', 'close');
        request.resume();
        return finish(413);
      }
      chunks.push(chunk);
    }
    let message: unknown;
    try {
      message = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return finish(400, rpcError(null, -32700, 'Invalid JSON'));
    }
    if (!isMessage(message)) return finish(400, rpcError(null, -32600, 'Invalid request'));
    if (message.method === 'initialize') {
      if (id !== undefined || message.id === undefined) return finish(400);
      if (sessions.size >= maxSessions) return finish(503);
      const session: Session = { handle: connection(mcp), version: '', lastUsed: now(), active: 0 };
      const reply = await session.handle(message);
      if (reply?.result) {
        session.version = (reply.result as { protocolVersion: string }).protocolVersion;
        const sessionId = randomBytes(32).toString('hex');
        sessions.set(sessionId, session);
        response.setHeader('Mcp-Session-Id', sessionId);
      }
      return finish(200, reply);
    }
    const session = id ? sessions.get(id) : undefined;
    if (!session) return finish(id ? 404 : 400);
    if (versions[0] && versions[0] !== session.version) return finish(400);
    if (active >= MAX_ACTIVE) return finish(503);
    active++;
    session.active++;
    try {
      const reply = await session.handle(message);
      return finish(reply ? 200 : 202, reply);
    } finally {
      active--;
      session.active--;
      session.lastUsed = now();
    }
  }

  const server = createServer({ requestTimeout: 30_000 }, (request, response) => {
    handle(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  server.maxConnections = 128;
  server.listen(port, '127.0.0.1');
  try {
    await once(server, 'listening');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE')
      throw new Fault('port_busy', 'Another program is using the service port. Run connect codex again.');
    throw error;
  }
  const timer = setInterval(expire, 60_000).unref();
  server.once('close', () => {
    clearInterval(timer);
    sessions.clear();
  });
  return { server, instance };
}
