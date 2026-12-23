// One test for each defect reproduced in the design review, and the forgiving bracket forms.
import assert from 'node:assert/strict';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { evidence, exportRun, record, review } from '../src/core/review.js';
import { scanMarkdown } from '../src/documents/markdown.js';
import type { LiteratureSources } from '../src/providers/remote.js';
import { analyze } from '../src/verification/manuscript.js';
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

/** A project with one indexed paper (PMID 99000001) whose second page is an abstract. */
async function project(root: string) {
  const library = await folder(root, 'library');
  await writeFile(
    join(library, 'effect.pdf'),
    pdf('Effect study', ['Kim J', '2025', 'PMID 99000001'], 2, ['Abstract', finding])
  );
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
  const engine = await Engine.open(assets, {
    home: join(root, '.citation-review'),
    create: true,
    sources,
    projectDir: root,
  });
  const run = async (text: string) => {
    await writeFile(join(root, 'draft.md'), text);
    return (await review(engine, {
      manuscript: 'draft.md',
      pdf_dir: 'library',
      references: ['records.json'],
    })) as any;
  };
  const judge = (result: any) =>
    record(engine, {
      run: result.run,
      rev: result.rev,
      items: [
        { c: 1, verdict: 'supports', reason: 'The effect matches.', quotes: [{ page: 2, quote: finding }] },
      ],
    });
  return { engine, run, judge };
}

test('a changed context reopens the claim instead of keeping the earlier judgment', async () => {
  await temporary('citation-review-context-', async (root) => {
    const app = await project(root);
    try {
      const first = await app.run('The subjects were adults. The effect was small [PMID 99000001].\n');
      await app.judge(first);
      // An edit that neither precedes the claim's paragraph nor points back to it.
      const same = await app.run('The subjects were adults. The effect was small [PMID 99000001].\n\nA new closing line.\n');
      assert.equal(same.kept, 1, JSON.stringify(same));
      assert.equal(same.open, 0);
      const changed = await app.run('The subjects were children. The effect was small [PMID 99000001].\n');
      assert.equal(changed.kept, undefined, JSON.stringify(changed));
      assert.deepEqual(
        changed.items.map((item: any) => item.c),
        [1]
      );
      const row = app.engine.audits.citations(
        app.engine.store.one<{ audit_id: string }>('SELECT audit_id FROM snapshots WHERE run=?', changed.run)!.audit_id
      )[0]!;
      assert.ok(!app.engine.judgments.latest(row.id));
    } finally {
      await app.engine.close();
    }
  });
});

test('a quote from an abstract is stored as abstract evidence, not full text', async () => {
  await temporary('citation-review-abstract-', async (root) => {
    const app = await project(root);
    try {
      const result = await app.run('The effect was small [PMID 99000001].\n');
      assert.equal(result.items[0].p[0][3], 'abstract', JSON.stringify(result.items));
      const saved = await app.judge(result);
      const row = app.engine.audits.citations(
        app.engine.store.one<{ audit_id: string }>('SELECT audit_id FROM snapshots WHERE run=?', result.run)!.audit_id
      )[0]!;
      const judgment = app.engine.judgments.latest(row.id)!;
      assert.equal(judgment.coverage, 'abstract_only');
      assert.equal(judgment.spans[0]!.section, 'abstract');
      const exported = (await exportRun(app.engine, { run: result.run, rev: saved.rev })) as any;
      const report = JSON.parse(await readFile(join(root, exported.report), 'utf8'));
      assert.equal(report.claims[0].coverage, 'abstract_only', JSON.stringify(report.claims[0]));
    } finally {
      await app.engine.close();
    }
  });
});

test('the same key in two import files does not merge two papers', async () => {
  await temporary('citation-review-key-', async (root) => {
    const entry = (title: string, pmid: string) =>
      '@article{same, title={' + title + '}, author={Kim, J}, year={2025}, pmid={' + pmid + '}}\n';
    await writeFile(join(root, 'one.bib'), entry('Study one', '12300001'));
    await writeFile(join(root, 'two.bib'), entry('Study two', '23400002'));
    await writeFile(join(root, 'draft.md'), 'First [PMID 12300001].\n\nSecond [PMID 23400002].\n');
    const engine = await Engine.open(assets, {
      home: join(root, '.citation-review'),
      create: true,
      sources,
      projectDir: root,
    });
    try {
      await review(engine, { manuscript: 'draft.md', references: ['one.bib', 'two.bib'] });
      const one = engine.catalog.find({ type: 'pmid', value: '12300001' });
      const two = engine.catalog.find({ type: 'pmid', value: '23400002' });
      assert.deepEqual([one.length, two.length], [1, 1]);
      assert.notEqual(one[0]!.id, two[0]!.id);
      assert.equal(one[0]!.bib.title, 'Study one');
      assert.equal(two[0]!.bib.title, 'Study two');
      // The catalog keeps them apart even when a caller repeats the key.
      const paper = (title: string, value: string) => ({
        key: 'same',
        bib: { title, kind: 'article' as const, authors: ['Kim J'], year: '2025', identifiers: [{ type: 'pmid' as const, value }] },
        edition: 'published' as const,
        events: [],
      });
      const first = engine.catalog.put(paper('Study three', '34500003'), 'imported');
      const second = engine.catalog.put(paper('Study four', '45600004'), 'imported');
      assert.notEqual(first.id, second.id);
    } finally {
      await engine.close();
    }
  });
});

test('export never blanks the marker of an unresolved citation', async () => {
  await temporary('citation-review-blank-', async (root) => {
    const app = await project(root);
    try {
      const result = await app.run('Known claim [PMID 99000001].\n\nUnknown claim [PMID 99000002].\n');
      assert.deepEqual(result.unresolved, [[2, 'reference_unresolved', 'pmid:99000002']]);
      const saved = await record(app.engine, {
        run: result.run,
        rev: result.rev,
        items: [{ c: 1, verdict: 'uncertain', reason: 'Abstract only.' }],
      });
      const exported = (await exportRun(app.engine, { run: result.run, rev: saved.rev })) as any;
      const copy = await readFile(join(root, exported.files.find((file: string) => file.endsWith('.md'))), 'utf8');
      assert.match(copy, /Known claim \[1\]\./u);
      assert.match(copy, /Unknown claim \[PMID 99000002\]\./u);
      assert.deepEqual(exported.unresolved, [[2, 'reference_unresolved']]);
    } finally {
      await app.engine.close();
    }
  });
});

test('lab rules do not hold the export back; the claims that fall short are named', async () => {
  await temporary('citation-review-lab-', async (root) => {
    const app = await project(root);
    try {
      await writeFile(
        join(root, 'lab.json'),
        JSON.stringify({ name: 'Full text first', abstractOnly: 'hold', requirePublicationCheck: true })
      );
      await writeFile(join(root, 'draft.md'), 'The effect was small [PMID 99000001].\n');
      const result = (await review(app.engine, {
        manuscript: 'draft.md',
        pdf_dir: 'library',
        references: ['records.json'],
        lab_rules: 'lab.json',
      })) as any;
      const saved = await app.judge(result);
      const exported = (await exportRun(app.engine, { run: result.run, rev: saved.rev })) as any;
      assert.equal(exported.numbering, 'renumbered');
      // Only the abstract was quoted, and no lookup confirmed the publication status.
      assert.deepEqual(exported.lab_rules_unmet, [
        [1, 'abstract_only'],
        [1, 'publication_check'],
      ]);
    } finally {
      await app.engine.close();
    }
  });
});

test('markers inside brackets are read in their usual spellings', () => {
  const doi = (value: string) => ({ type: 'doi', value });
  const pmid = (value: string) => ({ type: 'pmid', value });
  const cases: [string, { type: string; value: string }[]][] = [
    ['[DOI 10.5555/a.1]', [doi('10.5555/a.1')]],
    ['[DOI: 10.5555/a.1]', [doi('10.5555/a.1')]],
    ['[doi:10.5555/a.1]', [doi('10.5555/a.1')]],
    ['[10.5555/a.1]', [doi('10.5555/a.1')]],
    ['[https://doi.org/10.5555/a.1]', [doi('10.5555/a.1')]],
    ['[PMID 40000001]', [pmid('40000001')]],
    ['[pmid: 40000001]', [pmid('40000001')]],
    ['[PMID 40000001, 40000002]', [pmid('40000001'), pmid('40000002')]],
    ['[PMID:40000001, PMID:40000002]', [pmid('40000001'), pmid('40000002')]],
    ['[PMID 40000001; DOI 10.5555/a.1]', [pmid('40000001'), doi('10.5555/a.1')]],
    ['[DOI 10.5555/a.1; 10.5555/b.2]', [doi('10.5555/a.1'), doi('10.5555/b.2')]],
  ];
  const read = (line: string) =>
    analyze(
      {
        format: 'md',
        outputFormat: 'md',
        hash: 'fixture',
        baselineHash: 'fixture',
        conversion: null,
        paragraphs: scanMarkdown(Buffer.from(line)),
      },
      () => false
    ).markers.flatMap((marker) => marker.references.map(({ type, value }) => ({ type, value })));
  for (const [marker, expected] of cases) {
    assert.deepEqual(read('연구 결과가 확인되었다 ' + marker + '.'), expected, marker);
    assert.deepEqual(read('연구 결과가 확인되었다' + marker + '.'), expected, 'no space: ' + marker);
  }
  // Bare numbers without a label are not identifiers.
  for (const other of ['[40000001]', '[see Table 2]', '[2020, 2021]'])
    assert.ok(
      read('Text ' + other + '.').every((ref) => ref.type !== 'pmid' && ref.type !== 'doi'),
      other
    );
});

test('a review that names no PDF folder keeps the folders chosen before', async () => {
  await temporary('citation-review-scope-', async (root) => {
    const app = await project(root);
    const roots = () => app.engine.index.roots().length;
    const bare = () => review(app.engine, { manuscript: 'draft.md' }) as Promise<any>;
    try {
      await app.run('The effect was small [PMID 99000001].\n');
      const later = await folder(root, 'later');
      await writeFile(join(later, 'other.pdf'), pdf('Other study', ['PMID 99000002'], 2, 'An unrelated page.'));
      const again = await bare();
      assert.equal(roots(), 1);
      assert.equal(again.refs.length, 1, JSON.stringify(again.refs));
      // The chosen folder is gone, so the project is searched again.
      await rename(join(root, 'library'), join(root, 'moved'));
      const moved = await bare();
      assert.equal(roots(), 2, JSON.stringify(moved));
      assert.equal(moved.refs[0][1], 'moved/effect.pdf', JSON.stringify(moved.refs));
    } finally {
      await app.engine.close();
    }
  });
});

test('a sentence two claims share is sent once and can still be recorded for each', async () => {
  await temporary('citation-review-repeat-', async (root) => {
    const app = await project(root);
    try {
      const result = await app.run(
        'The effect was small [PMID 99000001].\n\nThe effect was small in adults [PMID 99000001].\n'
      );
      const [[first, , sentence], [second, , again]] = [result.items[0].p[0], result.items[1].p[0]];
      assert.equal(sentence, finding, JSON.stringify(result.items));
      assert.notEqual(second, first);
      assert.equal(again, 'same as passage ' + first, JSON.stringify(result.items));
      // A model may cite either id: the shared sentence was issued for both claims.
      const near = (await evidence(app.engine, { run: result.run, items: [{ c: 2, around: first }] })) as any;
      assert(near.results[0].p.length, JSON.stringify(near));
      const saved = (await record(app.engine, {
        run: result.run,
        rev: result.rev,
        items: [
          { c: 1, verdict: 'supports', reason: 'The effect matches.', passages: [first] },
          { c: 2, verdict: 'supports', reason: 'Adults, as claimed.', passages: [first, second] },
        ],
      })) as any;
      assert.equal(saved.saved, 2, JSON.stringify(saved));
      assert.equal(saved.unverified, undefined, JSON.stringify(saved));
      // A sentence that was never issued for the other claim is still refused.
      const found = (await evidence(app.engine, { run: result.run, items: [{ c: 2, page: 1 }] })) as any;
      const other = found.results[0].p[0][0];
      await assert.rejects(
        record(app.engine, {
          run: result.run,
          rev: saved.rev,
          items: [{ c: 1, verdict: 'supports', reason: 'Another sentence.', passages: [other] }],
        }),
        { code: 'foreign_passage' }
      );
    } finally {
      await app.engine.close();
    }
  });
});

test('a DOI-only manuscript with lookups off says so beside the unresolved references', async () => {
  await temporary('citation-review-off-', async (root) => {
    await writeFile(join(root, 'draft.md'), 'The effect was small [DOI 10.5555/abc.1].\n');
    const engine = await Engine.open(assets, {
      home: join(root, '.citation-review'),
      create: true,
      sources,
      projectDir: root,
    });
    try {
      engine.setLookups(false);
      const result = (await review(engine, { manuscript: 'draft.md' })) as any;
      assert.equal(result.lookups, 'off');
      assert.deepEqual(result.unresolved, [[1, 'reference_unresolved', 'doi:10.5555/abc.1']]);
    } finally {
      await engine.close();
    }
  });
});

test('search and resolve answer from the library with lookups off; OpenAlex needs a key', async () => {
  await temporary('citation-review-search-', async (root) => {
    const app = await project(root);
    const asked: string[][] = [];
    const { search } = sources;
    const key = process.env.CITATION_REVIEW_OPENALEX_KEY;
    sources.search = async (_query, providers) => {
      asked.push([...providers]);
      return [];
    };
    try {
      await app.run('The effect was small [PMID 99000001].\n');
      delete process.env.CITATION_REVIEW_OPENALEX_KEY;
      await app.engine.searchLiterature('Effect study');
      process.env.CITATION_REVIEW_OPENALEX_KEY = 'test';
      await app.engine.searchLiterature('Effect study');
      app.engine.setLookups(false);
      const local = (await app.engine.searchLiterature('Effect study')) as any;
      assert.equal(local.lookups, 'off');
      assert.equal(local.candidates.length, 1, JSON.stringify(local));
      assert.deepEqual(asked, [
        ['pubmed', 'crossref'],
        ['pubmed', 'crossref', 'openalex'],
      ]);
      const resolved = (await app.engine.resolveReference('99000001')) as any;
      assert.equal(resolved.versions.length, 1, JSON.stringify(resolved));
      assert.equal(resolved.lookups, 'off');
    } finally {
      sources.search = search;
      if (key === undefined) delete process.env.CITATION_REVIEW_OPENALEX_KEY;
      else process.env.CITATION_REVIEW_OPENALEX_KEY = key;
      await app.engine.close();
    }
  });
});
