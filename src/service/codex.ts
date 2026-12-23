// The one block this program owns in Codex's config.toml. Other text never passes through a serializer.
import { lstatSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parse } from 'smol-toml';
import { ensure, Fault } from '../core/common.js';
import { atomicWrite, endpoint, protect, readToken } from './paths.js';
import { serviceHooks } from './service.js';

const NAME = 'citation-review';
// The optional newline we add belongs to the block, so removal restores the file byte for byte.
const MARKER = '# Managed by citation-review connect codex';

export const codexFile = () => join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'config.toml');

export function block(token: string, port: number, newline = '\n', addedNewline = false) {
  return [
    MARKER + (addedNewline ? ' (added newline)' : ''),
    '[mcp_servers.' + NAME + ']',
    'url = "' + endpoint(port) + '"',
    'http_headers = { Authorization = "Bearer ' + token + '" }',
    'startup_timeout_sec = 180',
    'tool_timeout_sec = 600',
    '# End citation-review',
    '',
  ].join(newline);
}

function servers(text: string) {
  let value: unknown;
  try {
    value = parse(text).mcp_servers ?? {};
  } catch {
    throw new Fault('codex_config_invalid', 'Fix the syntax of the Codex config.toml file, then retry.');
  }
  ensure(
    typeof value === 'object' && value !== null && !Array.isArray(value),
    'codex_config_unsupported',
    'Use [mcp_servers.NAME] sections in config.toml, then retry.'
  );
  return value as Record<string, object>;
}

export function readCodex(file = codexFile()) {
  const info = lstatSync(file, { throwIfNoEntry: false });
  if (!info) return '';
  ensure(
    info.isFile() && info.size <= 1024 * 1024,
    'codex_config_unsupported',
    'Use a regular config.toml file, not a link, then retry.'
  );
  return readFileSync(file, 'utf8');
}

/** The text without our block, and the port the block pointed at. Refuses an edited or foreign entry. */
export function withoutRegistration(text: string, token: string | null) {
  const entry = servers(text)[NAME];
  if (entry === undefined) return { rest: text, port: null };
  if (token) {
    for (const port of serviceHooks.ports) {
      for (const newline of ['\n', '\r\n']) {
        for (const added of [false, true]) {
          const owned = (added ? newline : '') + block(token, port, newline, added);
          const start = text.indexOf(owned);
          if (start < 0 || (!added && start > 0 && text[start - 1] !== '\n')) continue;
          const end = start + owned.length;
          const rest = text.slice(0, start) + (added && end < text.length ? newline : '') + text.slice(end);
          if (Object.keys(entry).length === 4 && servers(rest)[NAME] === undefined) return { rest, port };
        }
      }
    }
  }
  throw new Fault(
    'codex_entry_unmanaged',
    'An [mcp_servers.citation-review] entry was added or edited by hand. Remove it, then retry.'
  );
}

export function withRegistration(rest: string, token: string, port: number) {
  const newline = rest.includes('\r\n') ? '\r\n' : '\n';
  const added = rest.length > 0 && !rest.endsWith('\n');
  const text = rest + (added ? newline : '') + block(token, port, newline, added);
  let url: unknown;
  try {
    url = (servers(text)[NAME] as { url?: unknown } | undefined)?.url;
  } catch {
    // The original parsed, so TOML is refusing to extend an inline table.
    url = undefined;
  }
  ensure(
    url === endpoint(port),
    'codex_config_unsupported',
    'Write mcp_servers as separate [mcp_servers.NAME] sections in config.toml, then retry.'
  );
  return text;
}

/** Change config.toml, starting from what it holds now, so that an entry another program added
 *  during setup stays. Evidence Review takes the same lock, config.med-lit.lock, for its edits.
 *  The replaced text is kept in one backup. Returns whether the file changed. */
export function writeCodex(file: string, edit: (current: string) => string) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  // Evidence Review holds the lock for as long as its own installation takes.
  const lock = new DatabaseSync(join(dirname(file), 'config.med-lit.lock'), { timeout: 60_000 });
  try {
    try {
      lock.exec('BEGIN EXCLUSIVE');
    } catch {
      throw new Fault('codex_config_busy', 'Could not lock the Codex settings. Retry in a moment.');
    }
    const current = readCodex(file);
    const text = edit(current);
    // The file holds the access token, so only this user may read it or its backup.
    if (text === current) {
      if (lstatSync(file, { throwIfNoEntry: false })) protect(file);
      return false;
    }
    if (current) atomicWrite(file + '.citation-review.bak', current, 0o600, { secret: true });
    // Codex and text editors take no lock, so compare again right before replacing the file.
    atomicWrite(file, text, 0o600, {
      secret: true,
      beforeRename: () =>
        ensure(readCodex(file) === current, 'codex_config_changed', 'Codex settings changed during setup. Retry.'),
    });
    return true;
  } finally {
    lock.close();
  }
}

/** Automatic setup must leave any entry it did not write exactly as it is. */
export function registration(file = codexFile()): 'absent' | 'managed' | 'foreign' {
  try {
    const original = readCodex(file);
    if (servers(original)[NAME] === undefined) return 'absent';
    withoutRegistration(original, readToken());
    return 'managed';
  } catch {
    return 'foreign';
  }
}
