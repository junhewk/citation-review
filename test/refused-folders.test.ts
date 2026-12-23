// A folder or file the system refuses is not a missing one: reconnecting a drive would not help.
import assert from 'node:assert/strict';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { failure } from '../src/core/common.js';
import { Engine } from '../src/core/engine.js';
import { exactPath } from '../src/core/files.js';
import { projectFolder } from '../src/core/project.js';
import { manage, record, review } from '../src/core/review.js';
import type { LiteratureSources } from '../src/providers/remote.js';
import { folder, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
const none = async () => [
  { source: 'pubmed' as const, status: 'not_found' as const, records: [], checked: 1 },
];
const sources: LiteratureSources = {
  resolve: none,
  search: none,
  publicCopy: async () => ({ status: 'not_found' }),
};
const finding = 'The effect was small in this synthetic trial of adults.';
// Permission bits do not stop Windows or the root account.
const skip = process.platform === 'win32' || process.getuid?.() === 0;

const refused = (error: unknown) => {
  const problem = failure(error);
  assert.equal(problem.code, 'permission_denied', JSON.stringify(problem));
  assert.match(problem.recovery, /blocked access/u);
  assert.match(problem.recovery, process.platform === 'darwin' ? /outside Documents, Desktop and Downloads/u : /permissions/u);
  return true;
};

test('a refused project path reports permission_denied, not a missing drive', { skip }, async () => {
  await temporary('citation-review-refused-', async (root) => {
    const outer = join(root, 'outer');
    await mkdir(join(outer, 'project'), { recursive: true });
    await chmod(outer, 0o000);
    try {
      await assert.rejects(projectFolder(join(outer, 'project')), refused);
      await assert.rejects(exactPath(join(outer, 'project'), 'directory'), refused);
    } finally {
      await chmod(outer, 0o700);
    }
  });
});

async function project(root: string) {
  const library = await folder(root, 'library');
  const inner = await folder(library, 'inner');
  const paper = join(inner, 'effect.pdf');
  await writeFile(paper, pdf('Effect study', ['Kim J', '2025', 'PMID 99000001'], 2, ['Abstract', finding]));
  await writeFile(
    join(root, 'records.json'),
    JSON.stringify([
      {
        bib: {
          title: 'Effect study',
          authors: ['Kim J'],
          year: '2025',
          identifiers: [{ type: 'pmid', value: '99000001' }],
        },
      },
    ])
  );
  await writeFile(join(root, 'draft.md'), 'The effect was small [PMID 99000001].\n');
  const engine = await Engine.open(assets, {
    home: join(root, '.citation-review'),
    create: true,
    sources,
    projectDir: root,
  });
  const run = async () =>
    (await review(engine, { manuscript: 'draft.md', pdf_dir: 'library', references: ['records.json'] })) as any;
  return { engine, library, inner, paper, run };
}

for (const [what, pick, name] of [
  ['PDF folder', 'library', 'library'],
  ['folder inside the PDF folder', 'inner', 'library/inner'],
] as const)
  test(`review says so when the system refuses the ${what}`, { skip }, async () => {
    await temporary('citation-review-refused-', async (root) => {
      const app = await project(root);
      try {
        assert.equal((await app.run()).blocked, undefined);
        await chmod(app[pick], 0o000);
        const result = await app.run();
        assert.match(result.blocked ?? '', new RegExp('blocked access to ' + name + '\\.', 'u'), JSON.stringify(result));
        const status = (await manage(app.engine, { action: 'status' })) as any;
        assert.deepEqual(status.libraries, [['library', 'blocked']]);
        const refresh = (await manage(app.engine, { action: 'refresh' })) as any;
        assert.equal(refresh.blocked, result.blocked);
        await chmod(app[pick], 0o700);
        const restored = await app.run();
        assert.equal(restored.blocked, undefined, JSON.stringify(restored));
        assert.equal(restored.open, 1, JSON.stringify(restored));
      } finally {
        await chmod(app[pick], 0o700);
        await app.engine.close();
      }
    });
  });

test('a refused PDF or manuscript stops recording with permission_denied', { skip }, async () => {
  await temporary('citation-review-refused-', async (root) => {
    const app = await project(root);
    try {
      const result = await app.run();
      const judge = () =>
        record(app.engine, {
          run: result.run,
          rev: result.rev,
          items: [
            { c: 1, verdict: 'supports', reason: 'The effect matches.', quotes: [{ page: 2, quote: finding }] },
          ],
        });
      for (const path of [app.paper, join(root, 'draft.md')]) {
        await chmod(path, 0o000);
        try {
          await assert.rejects(judge(), refused);
        } finally {
          await chmod(path, 0o600);
        }
      }
    } finally {
      await app.engine.close();
    }
  });
});
