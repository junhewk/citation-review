import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ensure, failure, json, VERSION } from './core/common.js';
import { openProject, projectFolder } from './core/project.js';
import { dataFolder, PRODUCT } from './core/product.js';
import { demo } from './local/demo.js';
import { projectServer, serveStdio } from './adapters/mcp.js';
import { serve } from './service/serve.js';
import { connectCodex, disconnectCodex, discoveryHooks, runDisconnect, runSetup } from './service/setup.js';

const assets = new URL('.', import.meta.url);
const [major, minor, patch] = process.versions.node.split('.').map(Number);

async function main() {
  ensure(
    major > 22 || (major === 22 && (minor > 23 || (minor === 23 && patch >= 4))),
    'node_version_unsupported',
    'Use Node.js 22.23.4 or a newer supported runtime.'
  );
  const [command = 'stdio', ...rest] = process.argv.slice(2);
  // Only the ChatGPT plugin entries set this. Claude and local Codex installs stay as they are.
  const plugin = process.env.CITATION_REVIEW_DESKTOP_PLUGIN === '1';
  if (command === 'stdio' && !rest.length)
    return serveStdio(projectServer(assets), plugin ? discoveryHooks('offer') : undefined);
  if (command === 'service-update' && !rest.length) {
    // A second plugin entry without tools. Once "citation-review" points at the service,
    // Codex no longer starts the plugin's first entry, so updates need another name.
    const empty = { name: PRODUCT + '-update', version: VERSION, tools: [], call: async () => null };
    return serveStdio(empty, plugin ? discoveryHooks('update') : undefined);
  }
  if (command === 'serve') return serve(assets, rest);
  if (command === 'service-setup' && rest.length === 2 && (rest[0] === 'offer' || rest[0] === 'update')) {
    await runSetup(rest[0], Number(rest[1]), fileURLToPath(assets));
    return;
  }
  if (command === 'service-setup' && rest.length === 2 && rest[0] === 'off') {
    await runDisconnect();
    return;
  }
  if ((command === 'connect' || command === 'remove') && rest.length === 1 && rest[0] === 'codex') {
    const result =
      command === 'connect' ? await connectCodex(fileURLToPath(assets)) : await disconnectCodex();
    process.stdout.write(json({ ...result, next: 'Quit ChatGPT completely and open it again.' }) + '\n');
    return;
  }
  if (command === 'demo' && !rest.length) {
    process.stdout.write(JSON.stringify(await demo(assets), null, 2) + '\n');
    return;
  }
  const [directory, ...options] = rest;
  ensure(
    directory && ['init', 'doctor', 'backup', 'policy'].includes(command),
    'invalid_command',
    'Use stdio, serve, connect codex, remove codex, demo, or init|doctor|backup|policy and a project folder.'
  );
  const root = await projectFolder(directory);
  ensure(
    command === 'init' || existsSync(dataFolder(root)),
    'project_required',
    'Run init with the absolute project folder first.'
  );
  const engine = await openProject(assets, root, command === 'init');
  try {
    let result;
    if (command === 'policy') {
      ensure(
        options.length === 1 && ['off', 'metadata'].includes(options[0]!),
        'invalid_policy',
        'Specify off or metadata: whether DOI and PMID in the manuscript are looked up.'
      );
      result = engine.setLookups(options[0] === 'metadata');
    } else if (command === 'doctor') result = await engine.doctor();
    else if (command === 'backup') result = { backup: await engine.store.snapshot() };
    else result = engine.store.about();
    process.stdout.write(json(result) + '\n');
  } finally {
    await engine.close();
  }
}

try {
  await main();
} catch (error) {
  process.stderr.write(json(failure(error)) + '\n');
  process.exitCode = 1;
}
