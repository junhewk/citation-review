// What is left of a version after a bibliography is forgotten, and when a version read from a
// PDF and one from a provider turn out to be one paper. The network is a stand-in.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { manage, review } from '../src/core/review.js';
import type { SourceRecord } from '../src/providers/catalog.js';
import type { LiteratureSources } from '../src/providers/remote.js';
import { folder, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
const DOI = '10.5555/rebuild.1';
const TITLE = 'Effect study';
const doi = { type: 'doi' as const, value: DOI };
const bib = (extra: object = {}) => ({ title: TITLE, authors: ['Kim J'], year: '2020', identifiers: [doi], ...extra });
const retraction = { kind: 'retracted_by' as const, related: { type: 'doi' as const, value: '10.5555/notice' }, detail: 'Retraction' };
const sources: LiteratureSources = {
  resolve: async () => [],
  search: async () => [],
  publicCopy: async () => ({ status: 'not_found' }),
};

async function project(
  work: (app: {
    engine: Engine;
    root: string;
    imports: (name: string, records: object[]) => Promise<void>;
    forget: (name: string) => Promise<void>;
    indexPdf: (lines: string[]) => Promise<void>;
  }) => Promise<void> | void
) {
  await temporary('citation-review-rebuild-', async (root) => {
    const library = await folder(root, 'library');
    const engine = await Engine.open(assets, { home: join(root, '.citation-review'), create: true, sources, projectDir: root });
    const imports = async (name: string, records: object[]) => {
      await writeFile(join(root, name), JSON.stringify(records));
      await manage(engine, { action: 'add', path: name });
    };
    const forget = async (name: string) => void (await manage(engine, { action: 'forget', path: name }));
    const indexPdf = async (lines: string[]) => {
      await writeFile(join(library, 'effect.pdf'), pdf(TITLE, lines, 2, ['The effect was small.']));
      await writeFile(join(root, 'draft.md'), 'The effect was small [DOI ' + DOI + '].\n');
      await review(engine, { manuscript: 'draft.md', pdf_dir: 'library' });
    };
    try {
      await work({ engine, root, imports, forget, indexPdf });
    } finally {
      await engine.close();
    }
  });
}

const pdfHeader = ['Kim J', '2020', 'doi: ' + DOI];
const versions = (engine: Engine) => engine.catalog.find(doi);
const published = (record: { bib: object; edition?: SourceRecord['edition']; events?: SourceRecord['events'] }): SourceRecord =>
  ({ edition: 'published', events: [], ...record }) as SourceRecord;

test('forgetting a preprint import leaves the PDF record without the preprint label', async () => {
  await project(async ({ engine, imports, forget, indexPdf }) => {
    await indexPdf(pdfHeader);
    await imports('pre.json', [{ bib: bib(), edition: 'preprint' }]);
    assert.deepEqual(versions(engine).map((version) => version.edition), ['preprint']);
    await forget('pre.json');
    assert.deepEqual(versions(engine).map((version) => version.edition), ['unknown']);
    engine.catalog.save(published({ bib: bib() }), 'crossref');
    assert.equal(versions(engine).length, 1, JSON.stringify(versions(engine)));
    assert.equal(engine.catalog.activeLinks(versions(engine)[0]!.id).length, 1);
  });
  // The import came first: the PDF is then read afresh from its first page.
  await project(async ({ engine, imports, forget, indexPdf }) => {
    await imports('pre.json', [{ bib: bib(), edition: 'preprint' }]);
    await indexPdf(pdfHeader);
    await forget('pre.json');
    assert.deepEqual(versions(engine).map((version) => version.edition), ['unknown']);
    assert.equal(engine.catalog.activeLinks(versions(engine)[0]!.id).length, 1);
  });
});

test('an entry deleted from a bibliography leaves its PDF known from its first page', async () => {
  await project(async ({ engine, root, imports, indexPdf }) => {
    await imports('pre.json', [{ bib: bib(), edition: 'preprint' }]);
    await indexPdf(pdfHeader);
    await writeFile(join(root, 'pre.json'), JSON.stringify([{ bib: bib({ title: 'Something else', identifiers: [] }) }]));
    await review(engine, { manuscript: 'draft.md' });
    assert.deepEqual(versions(engine).map((version) => version.edition), ['unknown']);
    assert.equal(engine.catalog.activeLinks(versions(engine)[0]!.id).length, 1);
  });
});

test('forgetting one bibliography takes its details and notices from every surviving record', async () => {
  await project(async ({ engine, imports, forget }) => {
    // A preprint and the published record under one key of the same file.
    await imports('kept.json', [
      { bib: bib({ title: 'Effect study preprint' }), edition: 'preprint', key: 'shared' },
      { bib: bib(), edition: 'published', key: 'shared' },
    ]);
    await imports('gone.json', [{ bib: bib({ journal: 'Journal of Gone', volume: '9' }), edition: 'published', events: [retraction] }]);
    const paper = () => versions(engine).find((version) => version.edition === 'published')!;
    assert.equal(paper().bib.journal, 'Journal of Gone');
    assert.deepEqual(engine.catalog.events(paper().id).map((event) => event.kind), ['retracted_by']);
    await forget('gone.json');
    assert.equal(paper().bib.journal, undefined, JSON.stringify(paper().bib));
    assert.equal(paper().bib.volume, undefined);
    assert.deepEqual(engine.catalog.events(paper().id), []);
  });
});

test('a bibliography forgotten or edited leaves retrieval times alone and hears nothing new', async () => {
  for (const withdraw of ['forget', 'edit'] as const)
    await project(async ({ engine, imports, forget }) => {
      await imports('gone.json', [{ bib: bib({ journal: 'Journal of Gone' }), edition: 'published' }]);
      engine.catalog.save(published({ bib: bib({ pages: '1-9' }) }), 'crossref');
      const provenance = () => engine.store.all("SELECT source,retrieved FROM records WHERE source='crossref'");
      const observations = () =>
        engine.store.one<{ n: number }>("SELECT count(*) n FROM observations WHERE source='crossref'")!.n;
      const [before, seen] = [provenance(), observations()];
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (withdraw === 'forget') await forget('gone.json');
      else await imports('gone.json', [{ bib: bib({ title: 'Another work', identifiers: [] }) }]);
      assert.deepEqual(provenance(), before, 'retrieval times are those of the sources');
      assert.equal(observations(), seen, 'nothing new was heard from the provider');
      const [kept] = engine.catalog.find({ type: 'doi', value: DOI });
      assert.equal(kept!.bib.journal, undefined);
      assert.equal(kept!.bib.pages, '1-9');
    });
});

test('a notice another file or a provider also gave stays', async () => {
  await project(async ({ engine, imports, forget }) => {
    await imports('one.json', [{ bib: bib(), edition: 'published', events: [retraction] }]);
    await imports('two.json', [{ bib: bib(), edition: 'published', events: [retraction] }]);
    await forget('one.json');
    assert.deepEqual(engine.catalog.events(versions(engine)[0]!.id).map((event) => event.kind), ['retracted_by']);
    engine.catalog.save(published({ bib: bib(), events: [retraction] }), 'pubmed');
    await forget('two.json');
    assert.deepEqual(engine.catalog.events(versions(engine)[0]!.id).map((event) => event.kind), ['retracted_by']);
  });
});

test('a forgotten article is not found by a search of the local catalog', async () => {
  await project(async ({ engine, imports, forget }) => {
    const only = { bib: bib({ title: 'Unmistakable zebrafish study', identifiers: [{ type: 'pmid', value: '99000007' }] }) };
    await imports('only.json', [only, { bib: bib({ title: 'Unmistakable marmoset study', identifiers: [] }) }]);
    assert.equal(engine.catalog.search('unmistakable', 0, 10).length, 2);
    await forget('only.json');
    assert.deepEqual(engine.catalog.search('unmistakable', 0, 10), []);
    assert.deepEqual(((await engine.searchLiterature('zebrafish')) as any).candidates, []);
  });
});

const online = (year: number) => ({ publishedOnline: { year }, publishedPrint: { year: 2021 } });

test('a version read from a PDF joins the record that later metadata shows it to be', async () => {
  // The reviewed sequence: Crossref gives only the print year, PubMed both.
  const sequences: [string, [string, object][]][] = [
    ['pubmed second', [['crossref', bib({ year: '2021' })], ['pubmed', bib({ year: '2021', ...online(2020) })]]],
    ['the same record completed', [['crossref', bib({ year: '2021' })], ['crossref', bib({ year: '2021', ...online(2020) })]]],
  ];
  for (const [label, records] of sequences)
    await project(async ({ engine, indexPdf }) => {
      await indexPdf(pdfHeader);
      const [read] = versions(engine);
      for (const [source, data] of records) engine.catalog.save(published({ bib: data }), source);
      const after = versions(engine);
      assert.deepEqual(after.map((version) => version.id), [read!.id], label + ' ' + JSON.stringify(after));
      assert.equal(engine.catalog.activeLinks(read!.id).length, 1, label);
      assert.equal(after[0]!.edition, 'published', label);
    });
  // The other way round: the PDF shows the print year, the first record the online one.
  await project(async ({ engine, indexPdf }) => {
    await indexPdf(['Kim J', '2021', 'doi: ' + DOI]);
    const [read] = versions(engine);
    engine.catalog.save(published({ bib: bib({ year: '2020' }) }), 'crossref');
    engine.catalog.save(published({ bib: bib({ year: '2021', ...online(2020) }) }), 'pubmed');
    assert.deepEqual(versions(engine).map((version) => version.id), [read!.id]);
    assert.equal(engine.catalog.activeLinks(read!.id).length, 1);
  });
});

test('joining two records of one paper keeps the PDF link a person chose, or else the identity link', async () => {
  for (const [method, status, expected] of [
    ['human', 'confirmed', 'human'],
    ['agent', 'replaced', 'identity'],
  ] as const)
    await project(async ({ engine, indexPdf }) => {
      await indexPdf(pdfHeader);
      const [read] = versions(engine);
      const hash = engine.store.one<{ hash: string }>('SELECT hash FROM blobs')!.hash;
      const print = engine.catalog.save(published({ bib: bib({ year: '2021' }) }), 'crossref');
      engine.catalog.attach(print.id, hash, 1, 2, method);
      engine.store.run('UPDATE file_links SET status=? WHERE version_id=?', status, print.id);
      engine.catalog.save(published({ bib: bib({ year: '2021', ...online(2020) }) }), 'pubmed');
      assert.deepEqual(versions(engine).map((version) => version.id), [read!.id]);
      assert.deepEqual(engine.catalog.activeLinks(read!.id).map((link) => link.method), [expected]);
    });
});

test('distinct editions and conflicting identifiers are not joined', async () => {
  await project(async ({ engine, indexPdf }) => {
    await indexPdf(['Kim J', '2020', 'PMID 99000001', 'doi: ' + DOI]);
    const [read] = versions(engine);
    const other = bib({ year: '2021', ...online(2020), identifiers: [doi, { type: 'pmid', value: '99000002' }] });
    engine.catalog.save(published({ bib: other }), 'pubmed');
    assert.equal(versions(engine).length, 2, JSON.stringify(versions(engine)));
    assert.deepEqual(engine.catalog.records(read!.id).map((record) => record.source), ['pdf']);
  });
  await project(async ({ engine, indexPdf }) => {
    await indexPdf(['Kim J', '2021', 'doi: ' + DOI]);
    const [read] = versions(engine);
    engine.catalog.save(published({ bib: bib({ year: '2019' }), edition: 'preprint' }), 'crossref');
    // Dates both years, without saying which edition it is.
    const unstated = bib({ year: '2021', publishedOnline: { year: 2019 } });
    engine.catalog.save(published({ bib: unstated, edition: 'unknown' }), 'openalex');
    const after = versions(engine);
    assert.equal(after.length, 2, JSON.stringify(after));
    const preprint = after.find((version) => version.edition === 'preprint')!;
    assert.deepEqual(engine.catalog.activeLinks(preprint.id), []);
    assert.equal(engine.catalog.activeLinks(read!.id).length, 1);
  });
});
