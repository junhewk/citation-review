// What providers say about a publication: retraction and correction flags, and which records
// describe one version. The network is a stand-in.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { type SourceRecord } from '../src/providers/catalog.js';
import { RemoteSources } from '../src/providers/remote.js';
import { temporary } from './synthetic.js';

const TITLE = 'Effect of a thing on outcomes';

function article(
  pmid: string,
  { types = ['Journal Article'], notices = [] as string[], doi = '', year = '2024', online = '' } = {}
) {
  const electronic = online
    ? `<ArticleDate DateType="Electronic"><Year>${online}</Year><Month>12</Month><Day>1</Day></ArticleDate>`
    : '';
  // RefSource without a PMID: a notice that PubMed has not indexed.
  const linked = notices.map(
    (type) => `<CommentsCorrections RefType="${type}"><RefSource>J Tests. 2025</RefSource></CommentsCorrections>`
  );
  return `<PubmedArticle><MedlineCitation><PMID>${pmid}</PMID><Article>
<Journal><JournalIssue><PubDate><Year>${year}</Year></PubDate></JournalIssue><Title>Journal of Tests</Title></Journal>
<ArticleTitle>${TITLE}.</ArticleTitle>
<AuthorList><Author><LastName>Kim</LastName><Initials>J</Initials></Author></AuthorList>${electronic}
<PublicationTypeList>${types.map((type) => `<PublicationType>${type}</PublicationType>`).join('')}</PublicationTypeList>
</Article><CommentsCorrectionsList>${linked.join('')}</CommentsCorrectionsList></MedlineCitation>
<PubmedData><ArticleIdList>${doi ? `<ArticleId IdType="doi">${doi}</ArticleId>` : ''}</ArticleIdList></PubmedData>
</PubmedArticle>`;
}

const work = (doi: string, extra: object = {}) => ({
  DOI: doi,
  title: [TITLE],
  type: 'journal-article',
  author: [{ family: 'Kim', given: 'J' }],
  issued: { 'date-parts': [[2024]] },
  ...extra,
});

async function project(
  answers: { pubmed?: Record<string, string>; crossref?: Record<string, object> },
  run: (engine: Engine, lookUp: (type: 'doi' | 'pmid', value: string) => ReturnType<RemoteSources['resolve']>) => Promise<void> | void
) {
  await temporary('citation-review-records-', async (home) => {
    const engine = await Engine.open(new URL('.', import.meta.url), { home, create: true });
    try {
      const sources = new RemoteSources(engine.store, async (target) => {
        const request = new URL(String(target));
        if (request.hostname === 'api.crossref.org') {
          const found = answers.crossref?.[decodeURIComponent(request.pathname.slice('/works/'.length))];
          return found ? Response.json({ message: found }) : new Response('', { status: 404 });
        }
        if (request.pathname.endsWith('/esearch.fcgi')) return Response.json({ esearchresult: { idlist: [] } });
        const id = request.searchParams.get('id')!;
        return new Response('<PubmedArticleSet>' + (answers.pubmed?.[id] ?? '') + '</PubmedArticleSet>');
      });
      await run(engine, (type, value) => sources.resolve({ type, value }));
    } finally {
      await engine.close();
    }
  });
}

test('retraction, correction and concern flags count without a linked notice', async () => {
  const answers = {
    pubmed: {
      '99000001': article('99000001', { types: ['Journal Article', 'Retracted Publication'] }),
      '99000002': article('99000002', { notices: ['ErratumIn', 'ExpressionOfConcernIn', 'RetractionIn'] }),
      '99000004': article('99000004', { notices: ['CorrectedandRepublishedIn'] }),
    },
    crossref: {
      '10.5555/retracted': work('10.5555/retracted', {
        'updated-by': [{ DOI: '10.5555/notice', type: 'retraction', source: 'retraction-watch' }],
      }),
      '10.5555/flagged': work('10.5555/flagged', {
        'updated-by': [{ DOI: '10.5555/erratum', type: 'corrigendum' }, { type: 'expression_of_concern' }],
      }),
      // Changed in place: the work names itself.
      '10.5555/inplace': work('10.5555/inplace', { 'update-to': [{ DOI: '10.5555/inplace', type: 'removal' }] }),
      '10.5555/notice': work('10.5555/notice', { 'update-to': [{ DOI: '10.5555/retracted', type: 'withdrawal' }] }),
    },
  };
  await project(answers, async (engine, lookUp) => {
    const flags = async (type: 'doi' | 'pmid', value: string) => {
      const lookup = (await lookUp(type, value)).find((item) => item.records.length)!;
      const saved = engine.catalog.save(lookup.records[0]!, lookup.source);
      const kinds = new Set(engine.catalog.events(saved.id).map((event) => event.kind));
      return [saved.edition, ...[...kinds].sort()];
    };
    assert.deepEqual(await flags('pmid', '99000001'), ['published', 'retracted_by']);
    assert.deepEqual(await flags('pmid', '99000002'), ['published', 'corrected_by', 'expression_of_concern', 'retracted_by']);
    assert.deepEqual(await flags('pmid', '99000004'), ['published', 'corrected_by']);
    assert.deepEqual(await flags('doi', '10.5555/retracted'), ['published', 'retracted_by']);
    assert.deepEqual(await flags('doi', '10.5555/flagged'), ['published', 'corrected_by', 'expression_of_concern']);
    assert.deepEqual(await flags('doi', '10.5555/inplace'), ['published', 'retracted_by']);
    assert.deepEqual(await flags('doi', '10.5555/notice'), ['notice', 'retracts']);
  });
});

test('a preprint and a published record never share a version, even under one source key', async () => {
  await project({}, (engine) => {
    const record = (edition: SourceRecord['edition']): SourceRecord => ({
      bib: { title: TITLE, kind: 'article', authors: ['Kim J'], year: '2024', identifiers: [{ type: 'doi', value: '10.5555/same' }] },
      edition,
      events: [],
      key: '10.5555/same',
    });
    const preprint = engine.catalog.save(record('preprint'), 'crossref');
    const published = engine.catalog.save(record('published'), 'crossref');
    assert.notEqual(published.id, preprint.id);
    assert.deepEqual([published.edition, engine.catalog.version(preprint.id).edition], ['published', 'preprint']);
    // Hearing either again adds nothing.
    assert.equal(engine.catalog.save(record('published'), 'crossref').id, published.id);
    assert.equal(engine.catalog.save(record('preprint'), 'crossref').id, preprint.id);
    // A provider that reclassifies a published record does not split it.
    assert.equal(engine.catalog.save(record('republished'), 'crossref').id, published.id);
  });
});

test('online and print years of one paper neither split it nor lose its PDF', async () => {
  // Crossref may give both dates, or only the year in which the paper first appeared.
  const both = {
    'published-online': { 'date-parts': [[2024, 12]] },
    'published-print': { 'date-parts': [[2025, 1]] },
  };
  for (const [dates, first] of [both, {}].flatMap((dates) => ['pubmed', 'crossref'].map((first) => [dates, first] as const))) {
    const answers = {
      pubmed: { '99000003': article('99000003', { doi: '10.5555/split', year: '2025', online: '2024' }) },
      crossref: { '10.5555/split': work('10.5555/split', dates) },
    };
    await project(answers, async (engine, lookUp) => {
      const lookups = (await lookUp('pmid', '99000003')).sort((a) => (a.source === first ? -1 : 1));
      for (const lookup of lookups) for (const record of lookup.records) engine.catalog.save(record, lookup.source);
      const versions = engine.catalog.find({ type: 'doi', value: '10.5555/split' });
      assert.equal(versions.length, 1, first);
      assert.deepEqual(versions[0]!.bib.identifiers.map((item) => item.type), ['doi', 'pmid']);

      // The PDF shows the year it appeared online.
      const header = `Journal of Tests 2024\n${TITLE}\nKim J\ndoi: 10.5555/split\n`;
      const identity = { title: '', author: '', year: '2024', header };
      const pages = [{ page: 1, label: null, raw: header, layout: 'text' as const }];
      engine.store.tx(() => engine.index.saveBlob('a'.repeat(64), { identity, pages }, false));
      const linked = engine.store.all<{ version_id: string }>('SELECT version_id FROM file_links');
      assert.deepEqual(linked.map((item) => item.version_id), [versions[0]!.id]);
    });
  }
  // A project that already holds one paper as two records: a new record and the PDF still go
  // to the one with their own year, as before. Nothing turns ambiguous or gains a third record.
  await project({}, (engine) => {
    const record = (year: string, online?: number): SourceRecord => ({
      bib: {
        title: TITLE,
        kind: 'article',
        authors: ['Kim J'],
        year,
        publishedOnline: online ? { year: online } : undefined,
        identifiers: [{ type: 'doi', value: '10.5555/twice' }],
      },
      edition: 'published',
      events: [],
      key: year + (online ?? ''),
    });
    const first = engine.catalog.save(record('2024'), 'imported', { distinct: true });
    engine.catalog.save(record('2025', 2024), 'imported', { distinct: true });
    assert.equal(engine.catalog.save(record('2024', 2025), 'crossref').id, first.id);
    assert.equal(engine.catalog.find({ type: 'doi', value: '10.5555/twice' }).length, 2);

    const header = `Journal of Tests 2024\n${TITLE}\nKim J\ndoi: 10.5555/twice\n`;
    const identity = { title: '', author: '', year: '2024', header };
    const pages = [{ page: 1, label: null, raw: header, layout: 'text' as const }];
    engine.store.tx(() => engine.index.saveBlob('b'.repeat(64), { identity, pages }, false));
    const linked = engine.store.all<{ version_id: string }>('SELECT version_id FROM file_links');
    assert.deepEqual(linked.map((item) => item.version_id), [first.id]);
  });
  // Years that no date explains still mean two records.
  await project({}, (engine) => {
    for (const year of ['2019', '2025']) {
      engine.catalog.save(
        {
          bib: { title: TITLE, kind: 'article', authors: ['Kim J'], year, identifiers: [{ type: 'doi', value: '10.5555/far' }] },
          edition: 'published',
          events: [],
          key: year,
        },
        'imported'
      );
    }
    assert.equal(engine.catalog.find({ type: 'doi', value: '10.5555/far' }).length, 2);
  });
});
