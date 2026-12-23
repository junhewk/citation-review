import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { openProject, projectInput } from '../src/core/project.js';
import { setting } from '../src/core/product.js';
import { Documents } from '../src/documents/documents.js';
import { editFingerprint } from '../src/documents/types.js';
import { folder, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);

test('a new project uses .citation-review', async () => {
  await temporary('citation-review-new-', async (root) => {
    const engine = await openProject(assets, root);
    await engine.close();
    assert.deepEqual(await readdir(root), ['.citation-review']);
  });
});

test('a project started as med-ref continues in place with its history', async () => {
  await temporary('citation-review-legacy-', async (root) => {
    // The folder an earlier version made. The store must keep using it.
    await folder(root, '.med-ref');
    await writeFile(join(root, 'draft.md'), 'A claim [PMID 12345678].');
    let projectId: string;
    let revisionId: string;
    const first = await openProject(assets, root);
    try {
      const scan = await first.scanManuscript(await projectInput(first, 'manuscript', 'draft.md'));
      ({ project_id: projectId, revision_id: revisionId } = scan);
    } finally {
      await first.close();
    }
    const again = await openProject(assets, root);
    try {
      assert.equal(again.store.home, join(root, '.med-ref'));
      assert.equal(again.audits.project(projectId).current_revision, revisionId);
      await assert.rejects(projectInput(again, 'manuscript', '.med-ref/library.sqlite3'), {
        code: 'outside_project',
      });
      await assert.rejects(projectInput(again, 'manuscript', '.citation-review/library.sqlite3'), {
        code: 'outside_project',
      });
    } finally {
      await again.close();
    }
    assert.equal(existsSync(join(root, '.citation-review')), false);
  });
});

test('a project with both data folders is refused and neither is changed', async () => {
  await temporary('citation-review-both-', async (root) => {
    await folder(root, '.med-ref');
    await folder(root, '.citation-review');
    await assert.rejects(openProject(assets, root), { code: 'two_data_folders' });
    await assert.rejects(Engine.open(assets, { home: join(root, '.med-ref'), projectDir: root, create: true }), {
      code: 'two_data_folders',
    });
    assert.deepEqual(await readdir(join(root, '.med-ref')), []);
    assert.deepEqual(await readdir(join(root, '.citation-review')), []);
  });
});

test('settings read the new names first and fall back to MED_REF_*', () => {
  const names = ['CITATION_REVIEW_PYTHON', 'MED_REF_PYTHON'];
  const before = names.map((name) => process.env[name]);
  try {
    process.env.MED_REF_PYTHON = '/old/python';
    delete process.env.CITATION_REVIEW_PYTHON;
    assert.equal(setting('PYTHON'), '/old/python');
    process.env.CITATION_REVIEW_PYTHON = '$' + '{user_config.python}';
    assert.equal(setting('PYTHON'), '/old/python');
    process.env.CITATION_REVIEW_PYTHON = '/new/python';
    assert.equal(setting('PYTHON'), '/new/python');
  } finally {
    for (const [index, name] of names.entries()) {
      if (before[index] === undefined) delete process.env[name];
      else process.env[name] = before[index];
    }
  }
});

test('a Markdown reference region written by med-ref is replaced in place', async () => {
  await temporary('citation-review-region-', async (base) => {
    const path = join(base, 'exported.md');
    await writeFile(
      path,
      'Claim [PMID 123].\n\n## References\n\n<!-- med-ref:references -->\n[1] Old entry.\n<!-- /med-ref:references -->\n'
    );
    const documents = new Documents(base, assets);
    const scan = await documents.scan(path);
    const [claim] = scan.paragraphs;
    const start = claim.text.indexOf('[PMID 123]');
    const end = start + '[PMID 123]'.length;
    const result = await documents.apply(path, scan, {
      hash: scan.hash,
      edits: [
        {
          paragraph: 0,
          start,
          end,
          original: '[PMID 123]',
          text: '[1]',
          fingerprint: editFingerprint(claim, start, end),
        },
      ],
      bibliography: ['[1] New entry.'],
      bibliographyParagraphs: scan.paragraphs.map((_, index) => index).slice(1),
    });
    const text = Buffer.from(result.data).toString();
    assert.equal(
      text,
      'Claim [1].\n\n## References\n\n<!-- med-ref:references -->\n[1] New entry.\n<!-- /med-ref:references -->\n'
    );
  });
});
