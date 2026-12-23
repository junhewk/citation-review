// Choosing another Node.js when the app starts the server with one that is too old.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import test from 'node:test';
import { findNode, nodeCandidates, supported } from '../src/runtime.js';
import { temporary } from './synthetic.js';

test('the supported versions', () => {
  for (const version of ['22.23.4', 'v22.23.5', '22.24.0', '24.0.0', 'v26.15.1\n']) assert(supported(version), version);
  for (const version of ['22.23.2', '22.23.3', '22.20.0', '20.99.9', '24.0.0-nightly', '', 'x'])
    assert(!supported(version), version);
});

test('a too old Node is passed over for the next one that works', { skip: process.platform === 'win32' }, async () => {
  await temporary('citation-review-node-', async (root) => {
    const fake = async (folder: string, body: string) => {
      const file = join(root, folder, 'node');
      await mkdir(join(root, folder), { recursive: true });
      await writeFile(file, '#!/bin/sh\n' + body + '\n');
      await chmod(file, 0o755);
      return file;
    };
    const old = await fake('old', 'echo v22.23.2');
    const broken = await fake('broken', 'exit 3');
    const good = await fake('.nvm/versions/node/v24.1.0/bin', 'echo v24.1.0');
    await fake('.nvm/versions/node/v9.0.0/bin', 'echo v9.0.0');
    const env = { PATH: ['relative', join(root, 'old'), join(root, 'broken')].join(delimiter) };
    const candidates = nodeCandidates(env, root, 'linux');
    assert.deepEqual(candidates.slice(0, 3), [old, broken, good]);
    assert.equal(findNode(candidates), good);
    assert.equal(findNode([old, broken, join(root, 'absent')]), null);
  });
});

test('the copies that ChatGPT brings are the last resort', () => {
  const mac = nodeCandidates({ PATH: '' }, '/Users/a', 'darwin');
  assert(mac.includes('/Applications/ChatGPT.app/Contents/Resources/node'));
  assert.match(mac.at(-1)!, /codex-primary-runtime/u);
});

test('the command continues under the other Node with its input, output and exit code', async () => {
  await temporary('citation-review-node-', async (root) => {
    // The bundled module is loaded in a process of its own and told to relaunch a small program.
    const program = join(root, 'program.mjs');
    await writeFile(
      program,
      `import { relaunch } from ${JSON.stringify(new URL('runtime.test-entry.mjs', import.meta.url).href)};
if (process.env.CITATION_REVIEW_RELAUNCHED) {
  let text = ''; for await (const part of process.stdin) text += part;
  process.stdout.write(process.argv[2] + ':' + text); process.exitCode = 7;
} else relaunch(process.execPath);
`
    );
    const result = spawnSync(process.execPath, [program, 'word'], { input: 'said', encoding: 'utf8', timeout: 20_000 });
    assert.equal(result.stdout, 'word:said', result.stderr);
    assert.equal(result.status, 7);
  });
});
