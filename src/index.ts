import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ensure, failure, json } from './core/common.js';
import { openProject, projectFolder } from './core/project.js';
import { demo } from './local/demo.js';
import { serveStdio } from './adapters/mcp.js';

const assets = new URL('.', import.meta.url);
const [major, minor, patch] = process.versions.node.split('.').map(Number);

async function main() {
  ensure(
    major > 22 || (major === 22 && (minor > 23 || (minor === 23 && patch >= 4))),
    'node_version_unsupported',
    'Use Node.js 22.23.4 or a newer supported runtime.'
  );
  const [command = 'stdio', directory, ...options] = process.argv.slice(2);
  if (command === 'stdio' && !directory) return serveStdio(assets);
  if (command === 'demo' && !directory) {
    process.stdout.write(JSON.stringify(await demo(assets), null, 2) + '\n');
    return;
  }
  ensure(
    directory && ['init', 'doctor', 'backup', 'policy'].includes(command),
    'invalid_command',
    'Use stdio, demo, or init|doctor|backup|policy followed by an absolute project folder.'
  );
  const root = await projectFolder(directory);
  ensure(
    command === 'init' || existsSync(join(root, '.med-ref')),
    'project_required',
    'Run init with the absolute project folder first.'
  );
  const engine = await openProject(assets, root, command === 'init');
  try {
    let result;
    if (command === 'policy') {
      ensure(
        options.length &&
          options.every((option) => ['off', 'metadata', 'pdf', 'evidence'].includes(option)) &&
          (!options.includes('off') || options.length === 1),
        'invalid_policy',
        'Specify off or the full list of permissions to enable from metadata, pdf and evidence.'
      );
      engine.localPolicy({
        externalMetadata: options.includes('metadata'),
        publicFullText: options.includes('pdf'),
        modelEvidence: options.includes('evidence'),
      });
      result = engine.policy();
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
