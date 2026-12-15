import assert from 'node:assert/strict';
import { readFile, rename, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { analyze } from '../src/verification/manuscript.js';
import { folder, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);

test('T03 and T04: move, replacement, offline root and symlink boundaries', async () => {
  await temporary('med-ref-move-', async (temp) => {
    const root = await folder(temp, '한글 PDF (합성)');
    const outside = await folder(temp, 'outside');
    const initial = pdf(
      'Initial synthetic study',
      ['Kim J', '2025', 'PMID 310'],
      3,
      'The sample contained 10 cases.'
    );
    await writeFile(join(root, 'original.pdf'), initial);
    await writeFile(
      join(outside, 'private.pdf'),
      pdf('Private synthetic study', ['Kim J', '2025', 'PMID 311'], 3, 'Outside grant.')
    );
    await symlink(outside, join(root, 'escape'), 'dir').catch(() => {});
    const engine = await Engine.open(assets, { home: join(temp, 'db'), create: true });
    try {
      const library = engine.index.register(await engine.localGrant('library', root));
      const first = await engine.jobs.wait(library.job_id);
      assert.equal(first.state, 'complete', first.error ?? '');
      const [version] = engine.catalog.find({ type: 'pmid', value: '310' });
      const [link] = engine.catalog.activeLinks(version.id);
      assert.ok(link);
      assert.equal(engine.catalog.find({ type: 'pmid', value: '311' }).length, 0);
      await rename(join(root, 'original.pdf'), join(root, 'moved.pdf'));
      const moved = await engine.jobs.wait(engine.index.refresh(library.root_id));
      assert.equal(JSON.parse(moved.summary).extracted, 0);
      assert.equal(engine.catalog.activeLinks(version.id)[0].hash, link.hash);
      const parked = join(temp, 'disconnected');
      await rename(root, parked);
      const offline = await engine.jobs.wait(engine.index.refresh(library.root_id));
      assert.equal(JSON.parse(offline.error!).code, 'root_offline');
      assert.equal(engine.index.statusIncomplete(), true);
      assert.equal(await engine.index.inspectBlob(link.hash), 'unavailable');
      assert.equal(engine.index.paths(link.hash).length, 1);
      await rename(parked, root);
      await writeFile(
        join(root, 'moved.pdf'),
        pdf('Initial synthetic study', ['Kim J', '2025', 'PMID 310'], 3, 'The sample contained 12 cases.')
      );
      assert.equal(await engine.index.inspectBlob(link.hash), 'changed');
      const replaced = await engine.jobs.wait(engine.index.refresh(library.root_id));
      assert.equal(replaced.state, 'complete');
      assert.equal(JSON.parse(replaced.summary).extracted, 1);
      assert.notEqual(engine.catalog.activeLinks(version.id)[0].hash, link.hash);
      assert.equal(engine.index.page(link, 3).raw.trim(), 'The sample contained 10 cases.');
    } finally {
      await engine.close();
    }
  });
});

test('T05: wrapped titles corroborate identifiers, while scans and inconsistent titles require review', async () => {
  await temporary('med-ref-identity-', async (temp) => {
    const root = await folder(temp, 'pdf');
    const witness = ['Kim J', '2025', 'DOI 10.0000/test.wrapped', 'PMID 77777'];
    await writeFile(
      join(root, 'wrapped.pdf'),
      pdf('Synthetic study with', ['a title in two lines', ...witness], 3, 'Full text.')
    );
    await writeFile(
      join(root, 'similar.pdf'),
      pdf('Entirely different title', witness, 3, 'A different study.')
    );
    await writeFile(join(root, 'scanned.pdf'), pdf('', [], 3, ''));
    await writeFile(join(root, 'invalid.pdf'), Buffer.from('invalid input'));
    await writeFile(
      join(root, 'locked.pdf'),
      pdf('Locked sample', ['Kim J', '2025', 'PMID 801'], 3, 'Restricted', true)
    );
    await writeFile(
      join(root, 'compiled.pdf'),
      pdf('Collection title', ['Kim J', '2025', 'PMID 799'], 3, ['Later paper', 'Park S', '2026', 'PMID 800'])
    );
    const engine = await Engine.open(assets, { home: join(temp, 'db'), create: true });
    try {
      const version = engine.catalog.save(
        {
          bib: {
            title: 'Synthetic study with a title in two lines',
            kind: 'article',
            authors: ['Kim J'],
            year: '2025',
            identifiers: [
              { type: 'doi', value: '10.0000/test.wrapped' },
              { type: 'pmid', value: '77777' },
            ],
          },
          edition: 'published',
          events: [],
        },
        'imported'
      );
      const rootInfo = engine.index.register(await engine.localGrant('library', root));
      const result = await engine.jobs.wait(rootInfo.job_id);
      assert.equal(result.state, 'complete');
      const state = engine.jobs.status(rootInfo.job_id);
      assert.ok(state.files.some((row) => row.state === 'pdf_invalid'));
      assert.ok(state.files.some((row) => row.state === 'pdf_encrypted'));
      const records = engine.index.localFiles();
      assert.ok(records.some((row) => row.status === 'ambiguous'));
      assert.ok(records.some((row) => row.status === 'image_only'));
      assert.ok(records.some((row) => row.status === 'compound_candidate'));
      const [link] = engine.catalog.activeLinks(version.id);
      assert.equal(engine.catalog.activeLinks(version.id).length, 1);
      assert.equal(engine.index.paths(link.hash)[0].name, 'wrapped.pdf');
      engine.localLink(version.id, link.hash, 1, 2);
      engine.catalog.save(
        { bib: version.bib, edition: 'published', events: [], key: 'reimport' },
        'crossref'
      );
      assert.equal(engine.catalog.activeLinks(version.id)[0].last_page, 2);
      assert.equal(engine.catalog.activeLinks(version.id)[0].method, 'human');
    } finally {
      await engine.close();
    }
  });
});

test('T07: numeric ranges, author-year a/b and duplicate note names stay distinct', async () => {
  await temporary('med-ref-markers-', async (temp) => {
    const engine = await Engine.open(assets, { home: join(temp, 'db'), create: true });
    try {
      for (const [name, expected] of [
        ['numeric.md', [3, 1, 1, 2, 1]],
        ['authors.md', [1, 1, 1]],
      ] as const) {
        const path = join(temp, name);
        await writeFile(path, await readFile(join('fixtures', 'exchange', name)));
        const scanned = analyze(await engine.documents.scan(path), () => false);
        assert.deepEqual(
          scanned.markers.map((marker) => marker.references.length),
          expected
        );
        assert.equal(scanned.entries.length, 3);
        assert.equal(scanned.diagnostics.length, 0);
      }
      const names: string[] = [];
      for (const location of ['first', 'second']) {
        const path = join(await folder(temp, location), 'ISO Synthetic.md');
        await writeFile(path, '# ISO Synthetic\n\nkind: standard\n');
        await engine.importReferences(await engine.localGrant('note', path));
        names.push(path);
      }
      const ambiguous = await engine.resolveReference({ type: 'note', value: 'ISO Synthetic' });
      assert.equal(ambiguous.versions.length, 2);
      assert.ok(names.every((path) => !JSON.stringify(ambiguous).includes(path)));
    } finally {
      await engine.close();
    }
  });
});
