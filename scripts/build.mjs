import { build } from 'esbuild';
import { cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const testing = process.argv.includes('--test');
const stage = await mkdtemp(join(testing ? tmpdir() : root, '.citation-review-build-'));
const output = join(stage, 'server');
const runtimeDependencies = join(root, 'node_modules');

async function scanRuntime(directory) {
  const banned = /[\u00b7\u0387\u2022\u2024\u2027\u2219\u22c5\u25cf\u30fb\u318d\uff65]/u;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (banned.test(entry.name)) throw new Error('A runtime asset name contains a prohibited separator');
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await scanRuntime(path);
    else if (!/\.(?:bcmap|pfb|ttf|otf|wasm)$/iu.test(entry.name)) {
      const content = await readFile(path, 'utf8');
      if (banned.test(content))
        throw new Error('A text-bearing runtime asset contains a prohibited separator');
    }
  }
}

function run(file, args, env = process.env) {
  const result = spawnSync(file, args, { cwd: root, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Build or test command failed');
}

try {
  run(process.execPath, [join(runtimeDependencies, 'typescript/bin/tsc'), '--noEmit']);
  const entryPoints = { index: 'src/index.ts', 'workers/pdf': 'workers/pdf.ts' };
  const tests = [];
  if (testing) {
    entryPoints['runtime.test-entry'] = 'src/runtime.ts';
    for (const name of (await readdir(join(root, 'test'))).sort()) {
      if (!name.endsWith('.test.ts')) continue;
      const entry = name.slice(0, -3);
      entryPoints[entry] = 'test/' + name;
      tests.push(join(output, entry + '.mjs'));
    }
  }
  await build({
    absWorkingDir: root,
    entryPoints,
    outdir: output,
    outExtension: { '.js': '.mjs' },
    bundle: true,
    splitting: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    legalComments: 'none',
    chunkNames: 'lib/[name]-[hash]',
    logLevel: 'warning',
  });
  const vendor = join(runtimeDependencies, 'pdfjs-dist');
  const pdfjs = join(output, 'pdfjs');
  await mkdir(join(pdfjs, 'legacy/build'), { recursive: true });
  for (const name of ['LICENSE', 'cmaps', 'standard_fonts', 'image_decoders', 'wasm']) {
    const source = join(vendor, name);
    if (name === 'wasm' && !(await lstat(source).catch(() => null))) continue;
    await cp(source, join(pdfjs, name), {
      recursive: true,
      filter: (path) => !path.endsWith('.map') && !path.endsWith('.min.mjs'),
    });
  }
  for (const name of ['pdf.mjs', 'pdf.worker.mjs']) {
    await cp(join(vendor, 'legacy/build', name), join(pdfjs, 'legacy/build', name));
  }
  const licenses = join(output, 'licenses');
  await mkdir(licenses);
  for (const [name, filename] of [
    ['fflate', 'LICENSE'],
    ['smol-toml', 'LICENSE'],
    ['xmlchars', 'LICENSE'],
    ['zod', 'LICENSE'],
  ]) {
    await cp(join(runtimeDependencies, name, filename), join(licenses, name + '.txt'));
  }
  // The npm archive for saxes 6.0.0 omits its ISC file. Use the tagged upstream notice.
  await cp(join(root, 'packaging/saxes.LICENSE'), join(licenses, 'saxes.txt'));
  await writeFile(
    join(licenses, 'components.txt'),
    'PDF.js 4.10.38: Apache-2.0. See pdfjs/LICENSE and font and CMap notices in pdfjs/.\n' +
      'fflate 0.8.3, xmlchars 2.2.0 and Zod 4.6.7 use MIT. saxes 6.0.0 uses ISC. See notices here.\n' +
      'smol-toml 1.9.1 uses BSD-3-Clause.\n' +
      'Optional external tools: python-hwpx 7.3.1 (Apache-2.0) and msdoc2docx 0.36.7 (MIT). These tools are installed separately.\n'
  );
  for (const name of ['doc.py', 'hwpx.py']) {
    await cp(join(root, 'workers', name), join(output, 'workers', name));
  }
  await scanRuntime(output);
  if (testing) {
    // Each test file runs in its own process. None of them sees this account's folders or keys,
    // so two runs at once do not meet. The optional Python worker setting is passed on.
    const env = Object.fromEntries(
      Object.entries(process.env).filter(
        ([name]) => !/^(?:CITATION_REVIEW|MED_REF)_(?!PYTHON$)/iu.test(name)
      )
    );
    const home = join(await realpath(stage), 'home');
    for (const [name, folder] of Object.entries({
      HOME: '',
      USERPROFILE: '',
      CODEX_HOME: '.codex',
      XDG_CONFIG_HOME: '.config',
      XDG_DATA_HOME: '.local/share',
      APPDATA: 'AppData/Roaming',
      LOCALAPPDATA: 'AppData/Local',
    })) {
      env[name] = join(home, folder);
      await mkdir(env[name], { recursive: true });
    }
    run(process.execPath, ['--test', '--test-concurrency=4', ...tests], env);
  } else {
    const target = join(root, 'server');
    const previous = join(stage, 'previous');
    const exists = await lstat(target).catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (exists && (!exists.isDirectory() || exists.isSymbolicLink()))
      throw new Error('server must be a directory');
    if (exists) await rename(target, previous);
    try {
      await rename(output, target);
    } catch (error) {
      if (exists) await rename(previous, target);
      throw error;
    }
    console.log('Built server/index.mjs and runtime assets.');
  }
} finally {
  await rm(stage, { recursive: true, force: true });
}
