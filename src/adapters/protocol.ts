// One MCP JSON-RPC dispatcher for stdio and HTTP. Each connection keeps its own protocol state.
import { failure, json } from '../core/common.js';

export type McpServer = {
  name: string;
  version: string;
  instructions?: string;
  tools: readonly { name: string }[];
  call(tool: string, args: unknown): Promise<unknown>;
  close?(): Promise<void>;
};
/** Discovery hooks of the ChatGPT plugin entries. They never change a reply. */
export type Hooks = {
  onInitialize?: (client: string | null) => void;
  beforeToolsList?: (client: string | null, signal: AbortSignal) => Promise<void> | void;
};
export type Message = {
  jsonrpc: '2.0';
  method: string;
  id?: string | number;
  params?: Record<string, unknown>;
};
export type Reply = {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
};

export const PROTOCOL_VERSIONS = new Set(['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25']);
export const LATEST_PROTOCOL = '2025-11-25';
export const MESSAGE_LIMIT = 1024 * 1024;

export function rpcError(id: string | number | null, code: number, message: string): Reply {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

export function isMessage(value: unknown): value is Message {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { jsonrpc, method, id } = value as Record<string, unknown>;
  return (
    jsonrpc === '2.0' &&
    typeof method === 'string' &&
    (id === undefined || typeof id === 'string' || typeof id === 'number')
  );
}

/** Returns a handler for one connection. Notifications have no reply. */
export function connection(server: McpServer, hooks: Hooks = {}, stopping = new AbortController().signal) {
  let initialized = false;
  let ready = false;
  let client: string | null = null;
  let discovery: Promise<void> | undefined;
  // Setup errors never replace a valid reply.
  const quietly = async (work: () => unknown) => {
    try {
      await work();
    } catch {
      // The setup helper logs its own failures.
    }
  };
  return async (value: unknown): Promise<Reply | undefined> => {
    if (!isMessage(value)) return rpcError(null, -32600, 'Invalid request');
    const { method, params, id } = value;
    if (id === undefined) {
      if (method === 'notifications/initialized' && initialized) ready = true;
      return undefined;
    }
    const answer = (result: unknown): Reply => ({ jsonrpc: '2.0', id, result });
    if (method === 'ping') return answer({});
    if (method === 'initialize') {
      if (initialized) return rpcError(id, -32600, 'Already initialized');
      const proposed = params?.protocolVersion;
      if (typeof proposed !== 'string') return rpcError(id, -32602, 'Invalid initialization');
      initialized = true;
      const name = (params?.clientInfo as { name?: unknown } | undefined)?.name;
      client = typeof name === 'string' ? name : null;
      void quietly(() => hooks.onInitialize?.(client));
      return answer({
        protocolVersion: PROTOCOL_VERSIONS.has(proposed) ? proposed : LATEST_PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: { name: server.name, version: server.version },
        instructions: server.instructions,
      });
    }
    if (!ready) return rpcError(id, -32002, 'Server initialization is incomplete');
    if (method === 'tools/list') {
      // Once for each connection, and a pipelined second listing waits for it too.
      await (discovery ??= quietly(() => hooks.beforeToolsList?.(client, stopping)));
      return answer({ tools: server.tools });
    }
    if (method === 'tools/call') {
      const name = params?.name;
      if (typeof name !== 'string' || !server.tools.some((tool) => tool.name === name))
        return rpcError(id, -32602, 'Unknown tool');
      try {
        const result = await server.call(name, params?.arguments ?? {});
        return answer({ content: [{ type: 'text', text: json(result) }] });
      } catch (issue) {
        return answer({ content: [{ type: 'text', text: json(failure(issue)) }], isError: true });
      }
    }
    return rpcError(id, -32601, 'Method not found');
  };
}
