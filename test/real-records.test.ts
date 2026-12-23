// What Crossref and PubMed really answer (fixtures/providers) and what must come of it: one record
// for one paper, notices kept, and no reference made from a record that is no publication.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { exportRun, manage, review } from '../src/core/review.js';
import { statusMark, type SourceRecord } from '../src/providers/catalog.js';
import { folder, pdf, temporary } from './synthetic.js';

const FIXTURES = join('fixtures', 'providers');
type Paper = { doi?: string; pmid?: string };
const papers = JSON.parse(await readFile(join(FIXTURES, 'index.json'), 'utf8')) as Record<string, Paper>;
const doi = (name: string) => papers[name]!.doi!;
const fixture = (file: string) => readFile(join(FIXTURES, file), 'utf8').catch(() => null);
const named = (key: keyof Paper, value: string) =>
  Object.keys(papers).find((name) => papers[name]![key]?.toLowerCase() === value.toLowerCase());

type Change = { crossref?: (message: any) => void; pubmed?: (xml: string) => string };
/** Answers as the providers did. `change` rewrites them, to vary a real shape. */
async function answer(target: unknown, change: Change) {
  const request = new URL(String(target));
  if (request.hostname === 'api.crossref.org') {
    const name = named('doi', decodeURIComponent(request.pathname.slice('/works/'.length)));
    const body = name ? await fixture(name + '.crossref.json') : null;
    if (!body) return new Response('Resource not found.', { status: 404 });
    const data = JSON.parse(body);
    change.crossref?.(data.message);
    return Response.json(data);
  }
  if (request.pathname.endsWith('/esearch.fcgi')) {
    const name = named('doi', request.searchParams.get('term')!.replace(/\[AID\]$/u, ''));
    const pmid = name ? papers[name]!.pmid : undefined;
    return Response.json({ esearchresult: { idlist: pmid ? [pmid] : [] } });
  }
  const name = named('pmid', request.searchParams.get('id')!);
  const xml = (name && (await fixture(name + '.pubmed.xml'))) || '<PubmedArticleSet/>';
  return new Response(change.pubmed?.(xml) ?? xml);
}

async function project(run: (engine: Engine, root: string) => Promise<void>, change: Change = {}) {
  const network = globalThis.fetch;
  globalThis.fetch = (target) => answer(target, change);
  try {
    await temporary('citation-review-real-', async (root) => {
      const engine = await Engine.open(new URL('.', import.meta.url), {
        home: join(root, '.citation-review'),
        create: true,
        projectDir: root,
      });
      try {
        await manage(engine, { action: 'lookups', value: 'on' });
        await run(engine, root);
      } finally {
        await engine.close();
      }
    });
  } finally {
    globalThis.fetch = network;
  }
}

const events = (engine: Engine, versionId: string) =>
  [...new Set(engine.catalog.events(versionId).map((event) => event.kind))].sort();
async function only(engine: Engine, value: string) {
  const { versions } = await engine.resolveReference(value);
  assert.equal(versions.length, 1, value + ' ' + JSON.stringify(versions));
  return engine.catalog.version(versions[0]!.version as string);
}

test('a retracted paper is one record with its notice, however each provider titles it', async () => {
  await project(async (engine) => {
    for (const name of ['wakefield', 'stap', 'predimed', 'seralini', 'mehra']) {
      const version = await only(engine, doi(name));
      assert.equal(version.edition, 'published', name);
      const kinds = events(engine, version.id);
      assert(kinds.includes('retracted_by'), name + ' ' + kinds);
      // Mehra's own notices are listed under 'update-to' too: it is not itself a notice.
      assert(!kinds.includes('retracts'), name + ' ' + kinds);
    }
  });
});

test('a title mark alone is a retraction signal', async () => {
  await project(async (engine) => {
    // Crossref's real record with its notices taken away: only the title says it.
    const version = await only(engine, doi('stap'));
    assert.deepEqual(events(engine, version.id), ['retracted_by']);
  }, { crossref: (message) => delete message['updated-by'], pubmed: () => '<PubmedArticleSet/>' });
  await project(
    async (engine) => {
      const version = await only(engine, doi('italics'));
      assert.deepEqual(events(engine, version.id), ['retracted_by']);
    },
    { crossref: (message) => (message.title = ['WITHDRAWN: ' + message.title[0]]) }
  );
});

test('the retraction notice is a document of its own', async () => {
  await project(async (engine) => {
    const paper = await only(engine, doi('wakefield'));
    const notice = await only(engine, doi('wakefield-notice'));
    assert.notEqual(notice.id, paper.id);
    assert.equal(notice.edition, 'notice');
    assert.deepEqual(events(engine, notice.id), ['retracts']);
  });
});

test('a notice is one record when only one sign says that it is a notice', async () => {
  // PubMed has not indexed the retracted paper: the publication type alone says it.
  await project(async (engine) => assert.equal((await only(engine, doi('wakefield-notice'))).edition, 'notice'), {
    pubmed: (xml) => xml.replace(/<CommentsCorrectionsList>[\s\S]*?<\/CommentsCorrectionsList>/u, ''),
  });
  await project(async (engine) => assert.equal((await only(engine, doi('wakefield-notice'))).edition, 'notice'), {
    crossref: (message) => (message['update-to'][0].type = 'expression_of_concern'),
  });
  // PubMed has linked the notice but not yet typed it.
  await project(async (engine) => assert.equal((await only(engine, doi('wakefield-notice'))).edition, 'notice'), {
    pubmed: (xml) => xml.replace('Retraction Notice', 'Journal Article'),
  });
});

test('a PDF is linked to a record whose title carries a mark that the PDF does not', async () => {
  const title = 'Uncanny similarity of unique inserts in the 2019-nCoV spike protein to HIV-1 gp120 and Gag';
  await project(
    async (engine, root) => {
      const library = await folder(root, 'library');
      await writeFile(join(library, 'a.pdf'), pdf(title, ['Pradhan P', '2020', 'doi: ' + doi('biorxiv')], 2, ['A finding.']));
      const version = await only(engine, doi('biorxiv'));
      await writeFile(join(root, 'draft.md'), `A finding [DOI ${doi('biorxiv')}].\n`);
      await review(engine, { manuscript: 'draft.md', pdf_dir: 'library' });
      assert.equal(engine.catalog.find({ type: 'doi', value: doi('biorxiv') }).length, 1);
      assert.equal(engine.catalog.activeLinks(version.id).length, 1);
    },
    { crossref: (message) => (message.title = ['WITHDRAWN: ' + title]) }
  );
});

test('a mark that only the PDF carries is a retraction of the paper already on record', async () => {
  const title = 'One-step inactivation of chromosomal genes in Escherichia coli K-12 using PCR products';
  for (const mark of ['RETRACTED: ', 'RETRACTED ARTICLE: ', 'Withdrawn: '])
    await project(
      async (engine, root) => {
        const version = await only(engine, doi('italics'));
        assert.deepEqual(events(engine, version.id), []);
        const library = await folder(root, 'library');
        await writeFile(
          join(library, 'a.pdf'),
          pdf(mark + title.split(' in ')[0], ['in ' + title.split(' in ')[1], 'Datsenko K', '2000', 'doi: ' + doi('italics')], 2, ['A finding.'])
        );
        const text = `A finding [DOI ${doi('italics')}].\n`;
        await writeFile(join(root, 'draft.md'), text);
        let result: any;
        do result = await review(engine, { manuscript: 'draft.md', pdf_dir: 'library' });
        while (result.state);
        assert.equal(engine.catalog.activeLinks(version.id).length, 1);
        assert.deepEqual(events(engine, version.id), ['retracted_by'], mark);
        assert.equal(result.items[0].note, 'retracted_version');
        const summary = (await exportRun(engine, { run: result.run, rev: result.rev })) as any;
        const name = summary.files.find((file: string) => file.endsWith('.md'));
        assert.equal(await readFile(join(root, name), 'utf8'), text);
      }
    );
});

test('a stand-in gives no journal or year to the real record it joins', async () => {
  await project(async (engine) => {
    const ref = { type: 'doi' as const, value: doi('deleted') };
    const put = (source: string, bib: object) =>
      engine.catalog.put({ bib: { authors: [], kind: 'article', identifiers: [ref], ...bib } as any, edition: 'published', events: [], key: source }, source);
    put('crossref', { title: ref.value, journal: 'CrossRef Listing of Deleted DOIs', year: '2000' });
    const version = put('imported', { title: 'A real study', authors: ['Kim J'] });
    assert.equal(version.bib.title, 'A real study');
    assert.equal(version.bib.journal, undefined);
    assert.equal(version.bib.year, undefined);
  });
});

test('markup, entities, a leading "The" and print years do not split or spoil a record', async () => {
  await project(async (engine) => {
    const italics = await only(engine, doi('italics'));
    assert.equal(italics.bib.title, 'One-step inactivation of chromosomal genes in Escherichia coli K-12 using PCR products.');
    for (const name of ['recovery', 'voysey']) await only(engine, doi(name));
    await only(engine, doi('entity'));
    const records = engine.catalog.records((await only(engine, doi('entity'))).id);
    assert.equal(records.find((record) => record.source === 'crossref')!.bib.journal, 'Obstetrics & Gynecology');
    const crossref = engine.catalog.records(italics.id).find((record) => record.source === 'crossref')!;
    assert.equal(crossref.bib.title, 'One-step inactivation of chromosomal genes in Escherichia coli K-12 using PCR products');
  });
});

test('a withdrawn preprint is flagged', async () => {
  await project(async (engine) => {
    const version = await only(engine, doi('biorxiv'));
    assert.equal(version.edition, 'preprint');
    assert.deepEqual(events(engine, version.id), ['retracted_by']);
  });
});

test('a translated PubMed title joins the record that has the original', async () => {
  await project(async (engine) => {
    const version = await only(engine, doi('chinese'));
    // Crossref does not register this DOI, so the original-language record is constructed here.
    const original: SourceRecord = {
      bib: { title: '新型冠状病毒肺炎流行病学特征分析', kind: 'article', authors: ['中国疾病预防控制中心'], year: '2020', identifiers: [{ type: 'doi', value: doi('chinese') }] },
      edition: 'published',
      events: [],
      key: doi('chinese'),
    };
    assert.equal(engine.catalog.save(original, 'crossref').id, version.id);
    assert.match(engine.catalog.version(version.id).bib.title, /^\[The epidemiological characteristics/u);
  });
});

async function exported(engine: Engine, root: string, text: string) {
  await writeFile(join(root, 'draft.md'), text);
  const result: any = await review(engine, { manuscript: 'draft.md' });
  const output: any = await exportRun(engine, { run: result.run, rev: result.rev });
  const file = output.files.find((name: string) => name.endsWith('.md'));
  return { result, copy: await readFile(join(root, file), 'utf8') };
}

const DELETED = '10.1371/journal.pmed.9999999';
const cited = `Genes were deleted [DOI 10.1073/pnas.120163297].\n\nAn effect was seen [DOI ${DELETED}].\n`;

function keptUnresolved({ result, copy }: { result: any; copy: string }, label = 'doi:' + DELETED) {
  const row = result.unresolved.find((item: unknown[]) => item[0] === 2);
  assert.deepEqual(row, [2, 'doi_deleted_or_invalid', label], JSON.stringify(result));
  assert(copy.includes(`An effect was seen [DOI ${DELETED}].`), copy);
  assert(copy.includes('Genes were deleted [1].'), copy);
  assert(!/\[2\]/u.test(copy), copy);
}

test('a deleted DOI stays as written, with that reason, and is never listed', async () => {
  await project(async (engine, root) => keptUnresolved(await exported(engine, root, cited)));
});

test('the manuscript\'s own reference list does not make up for a deleted DOI', async () => {
  await project(async (engine, root) => {
    const listed = `${cited}\nReferences\n\nDoe J. An effect that was seen. J Tests. 2024. doi:${DELETED}\n`;
    keptUnresolved(await exported(engine, root, listed), 'Doe 2024 An effect that was seen');
  });
});

test('a deleted DOI stored by an earlier version is not listed either', async () => {
  await project(async (engine, root) => {
    engine.catalog.save(
      {
        bib: { title: DELETED, kind: 'article', authors: [], year: '2000', journal: 'CrossRef Listing of Deleted DOIs', identifiers: [{ type: 'doi', value: DELETED }] },
        edition: 'published',
        events: [],
        key: DELETED,
      },
      'crossref'
    );
    keptUnresolved(await exported(engine, root, cited));
  });
});

test('other stand-ins are not records: no title, or a title that is only the DOI', async () => {
  const real = { title: ['A title'], resource: undefined as unknown, 'container-title': ['Journal of Tests'] };
  const signs = [
    ...[[], [DELETED], ['doi: ' + DELETED], ['https://doi.org/' + DELETED], ['Not Available']].map((title) => ({ ...real, title })),
    { ...real, 'container-title': ['CrossRef Listing of Deleted DOIs'] },
    { ...real, resource: { primary: { URL: 'http://www.crossref.org/deleted_DOI.html' } } },
  ];
  for (const sign of signs)
    await project(
      async (engine) => {
        const { versions, lookup } = await engine.resolveReference(DELETED);
        assert.deepEqual(versions, [], JSON.stringify(sign));
        assert(lookup.includes('crossref:deleted'), String(lookup));
      },
      { crossref: (message) => Object.assign(message, sign) }
    );
});

test('a stand-in joins the real record of its DOI and never gives the title', async () => {
  const record = (title: string, year: string): SourceRecord => ({
    bib: { title, kind: 'article', authors: [], year, identifiers: [{ type: 'doi', value: DELETED }] },
    edition: 'unknown',
    events: [],
    key: title,
  });
  const standIn = { input: record(DELETED, '2000'), source: 'crossref' };
  const real = { input: record('The paper the user has', '2024'), source: 'imported' };
  for (const order of [
    [standIn, real],
    [real, standIn],
  ])
    await project(async (engine) => {
      for (const next of order) engine.catalog.save(next.input, next.source);
      const found = engine.catalog.find({ type: 'doi', value: DELETED });
      assert.equal(found.length, 1);
      assert.equal(found[0]!.bib.title, 'The paper the user has');
    });
});

test('no reference is listed whose title is only its identifier, whoever supplied it', async () => {
  const unknown = '10.5555/unknown.1';
  await project(async (engine, root) => {
    await writeFile(
      join(root, 'records.json'),
      JSON.stringify([{ bib: { title: unknown, identifiers: [{ type: 'doi', value: unknown }] } }])
    );
    await manage(engine, { action: 'add', path: 'records.json' });
    for (const text of [
      `An effect was seen [DOI ${unknown}].\n`,
      `An effect was seen [1].\n\nReferences\n\n[1] https://doi.org/${unknown}\n`,
    ]) {
      const { result, copy } = await exported(engine, root, text);
      assert.equal(result.unresolved[0][1], 'reference_unconfirmed', JSON.stringify(result));
      assert(copy.startsWith(text.split('\n')[0]!), copy);
    }
  });
});

test('status marks are read in their bracket and case variants; a notice carries none', () => {
  for (const title of [
    'RETRACTED: A study',
    'Retracted article: A study',
    'RETRACTED CHAPTER: A study',
    '[Retracted] A study',
    '(RETRACTED) A study',
    'RETRACTED - A study',
    'Retracted—A study',
    'WITHDRAWN: A study',
    'Removed: A study',
    'A study (Retracted)',
    'A study [withdrawn].',
  ])
    assert(statusMark(title), title);
  for (const title of [
    'Retraction: A study',
    'Retraction notice to "A study"',
    'Retraction—A study',
    'Retraction Note: A study',
    'Withdrawal: A study',
    'Withdrawn behaviour in infants',
    'Removed-organ preservation',
    'A study of retracted articles',
  ])
    assert.equal(statusMark(title), null, title);
});
