import { createHash, randomUUID } from 'node:crypto';
import { safeParse, type ZodType } from 'zod';

export const VERSION = '0.3.0';
export const id = () => randomUUID();
export const now = () => Date.now();
export const sha = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
export const json = (value: unknown) => JSON.stringify(value);
export const fromJson = <T>(value: string): T => JSON.parse(value) as T;
export const clean = (value: string) =>
  value.replace(/[\u00b7\u0387\u2022\u2024\u2027\u2219\u22c5\u25cf\u30fb\u318d\uff65]/gu, ' / ');
export const compact = (value: string) => value.normalize('NFKC').replace(/\s+/gu, ' ').trim();
export const key = (value: string) => compact(value).toLocaleLowerCase('en');
export const date = (value: number) => new Date(value).toISOString();
export const limit = (value: string, length = 500) =>
  value.length > length ? value.slice(0, length) + '…' : value;
export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class Fault extends Error {
  constructor(
    public readonly code: string,
    public readonly recovery: string
  ) {
    super(code);
  }
}
export function ensure(condition: unknown, code: string, recovery: string): asserts condition {
  if (!condition) throw new Fault(code, recovery);
}
export function parse<T>(schema: ZodType<T>, input: unknown): T {
  const result = safeParse(schema, input);
  ensure(result.success, 'invalid_input', 'Use the declared input schema.');
  return result.data;
}
/** The system refused a file or folder. It exists, so it is never reported as missing. */
export function isRefused(error: unknown) {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  return code === 'EPERM' || code === 'EACCES';
}
/** What to tell the user. macOS keeps programs out of some folders until they are allowed. */
export function refusal(place = 'this folder') {
  return process.platform === 'darwin'
    ? `macOS blocked access to ${place}. Use a folder outside Documents, Desktop and Downloads (for example ~/Research), or allow access when macOS asks, then retry.`
    : `The system blocked access to ${place}. Check its permissions or use another folder, then retry.`;
}
export function failure(error: unknown) {
  if (error instanceof Fault) return { code: error.code, recovery: error.recovery };
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  if (isRefused(error)) return { code: 'permission_denied', recovery: refusal() };
  if (code === 'SQLITE_BUSY' || (error as { errcode?: number })?.errcode === 5) {
    return { code: 'database_busy', recovery: 'Retry after the other local operation finishes.' };
  }
  return { code: 'operation_failed', recovery: 'Run doctor and retry the local operation.' };
}
export function envPath(name: string) {
  const input = process.env[name]?.trim();
  return input && !input.startsWith('$' + '{user_config.') ? input : undefined;
}
export function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    return (
      '{' +
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => json(key) + ':' + stable(item))
        .join(',') +
      '}'
    );
  }
  return json(value) ?? 'null';
}
