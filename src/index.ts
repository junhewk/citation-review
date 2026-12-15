import { Engine } from './core/engine.js';
import { ensure, failure, json } from './core/common.js';
import { demo } from './local/demo.js';
import { LocalUI } from './local/review-ui.js';
import { serveStdio } from './adapters/mcp.js';

const assets = new URL('.', import.meta.url);
const [major, minor, patch] = process.versions.node.split('.').map(Number);
let engine: Engine | undefined;
let opening: Promise<Engine> | undefined;

async function getEngine(create = false) {
  if (engine) return engine;
  if (opening && create) {
    const existing = await opening.catch(() => null);
    if (existing) return existing;
  }
  if (!opening) {
    opening = Engine.open(assets, { create })
      .then((result) => {
        engine = result;
        return result;
      })
      .finally(() => {
        opening = undefined;
      });
  }
  return opening;
}

async function main() {
  ensure(
    major > 22 || (major === 22 && (minor > 23 || (minor === 23 && patch >= 4))),
    'node_version_unsupported',
    'Use Node.js 22.23.4 or a newer supported runtime.'
  );
  const args = process.argv.slice(2);
  if (!args.length || (args.length === 1 && args[0] === 'stdio')) {
    const ui = new LocalUI(getEngine);
    try {
      // Recover orphaned jobs even before the first tool call.
      await getEngine().catch(() => undefined);
      await serveStdio(getEngine, ui);
    } finally {
      await ui.close();
    }
    return;
  }
  ensure(args.length === 1, 'invalid_command', 'Use init, doctor, backup, demo, or stdio.');
  if (args[0] === 'demo') {
    process.stdout.write(JSON.stringify(await demo(assets), null, 2) + '\n');
    return;
  }
  ensure(
    ['init', 'doctor', 'backup'].includes(args[0]),
    'invalid_command',
    'Use init, doctor, backup, demo, or stdio.'
  );
  const core = await getEngine(args[0] === 'init');
  const result =
    args[0] === 'doctor'
      ? await core.doctor()
      : args[0] === 'backup'
        ? { backup: await core.store.snapshot() }
        : core.store.about();
  process.stdout.write(json(result) + '\n');
}

try {
  await main();
} catch (error) {
  process.stderr.write(json(failure(error)) + '\n');
  process.exitCode = 1;
} finally {
  await engine?.close();
}
