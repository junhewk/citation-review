// An identifier that no provider resolved is asked about again at the next review that the user
// asks for, unless the provider asked for a pause. The network is a stand-in.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { review } from '../src/core/review.js';
import { Store } from '../src/storage/store.js';
import { folder, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
const DOI = '10.5555/retry.1';

const record =
  '<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>99000001</PMID><Article><Journal><JournalIssue><PubDate><Year>2025</Year></PubDate></JournalIssue></Journal>' +
  '<ArticleTitle>Effect study</ArticleTitle><AuthorList><Author><LastName>Kim</LastName><Initials>J</Initials></Author></AuthorList></Article></MedlineCitation>' +
  `<PubmedData><ArticleIdList><ArticleId IdType="doi">${DOI}</ArticleId></ArticleIdList></PubmedData></PubmedArticle></PubmedArticleSet>`;

type Reply = (request: URL) => Response;
const absent: Reply = (request) => {
  if (request.hostname === 'api.crossref.org') return new Response('', { status: 404 });
  if (request.pathname.endsWith('/esearch.fcgi')) return Response.json({ esearchresult: { idlist: [] } });
  return new Response('<PubmedArticleSet></PubmedArticleSet>');
};

async function project(
  work: (app: { reply: Reply; calls: () => number; run: (text: string, extra?: object) => Promise<any> }, root: string) => Promise<void>,
  withPdf = false
) {
  const fetch = globalThis.fetch;
  await temporary('citation-review-retry-', async (root) => {
    const library = await folder(root, 'library');
    if (withPdf)
      await writeFile(join(library, 'effect.pdf'), pdf('Effect study', ['Kim J', '2025', 'doi: ' + DOI], 2, ['The effect was small.']));
    let calls = 0;
    const app = {
      reply: absent,
      calls: () => calls,
      run: async (text: string, extra: object = {}) => {
        await writeFile(join(root, 'draft.md'), text);
        return (await review(engine, { manuscript: 'draft.md', pdf_dir: 'library', ...extra })) as any;
      },
    };
    globalThis.fetch = async (target) => {
      calls++;
      return app.reply(new URL(String(target)));
    };
    const engine = await Engine.open(assets, {
      home: join(root, '.citation-review'),
      create: true,
      projectDir: root,
    });
    try {
      await work(app, root);
    } finally {
      await engine.close();
      globalThis.fetch = fetch;
    }
  });
}

for (const [label, text] of [
  ['a DOI neither provider has', `The effect was small [DOI ${DOI}].\n`],
  ['a PMID PubMed does not have', 'The effect was small [PMID 99000002].\n'],
  ['a PMCID the search does not find', 'The effect was small [PMC9900001].\n'],
])
  test(label + ' is asked about again at the next review', async () => {
    await project(async (app) => {
      const first = await app.run(text!);
      const asked = app.calls();
      assert(asked > 0);
      await app.run(text!);
      assert.equal(app.calls(), asked * 2, 'the same questions again');
      assert.equal(first.unresolved[0][1], 'reference_unresolved');
    });
  });

test('a reference known only from its PDF is confirmed by the next review once a provider has it', async () => {
  await project(async (app) => {
    const text = `The effect was small [DOI ${DOI}].\n`;
    const first = await app.run(text);
    assert.equal(first.items[0].note, 'reference_unconfirmed', JSON.stringify(first));
    // Indexed by the provider since.
    app.reply = (request) => {
      if (request.hostname === 'api.crossref.org') return new Response('', { status: 404 });
      if (request.pathname.endsWith('/esearch.fcgi')) return Response.json({ esearchresult: { idlist: ['99000001'] } });
      return new Response(record);
    };
    const second = await app.run(text);
    assert.equal(second.items[0].note, undefined, JSON.stringify(second));
  }, true);
});

test('an imported reference that no provider has is asked about again', async () => {
  await project(async (app, root) => {
    await writeFile(
      join(root, 'records.json'),
      JSON.stringify([{ bib: { title: 'Effect study', authors: ['Kim J'], year: '2025', identifiers: [{ type: 'doi', value: DOI }] } }])
    );
    const text = `The effect was small [DOI ${DOI}].\n`;
    await app.run(text, { references: ['records.json'] });
    const asked = app.calls();
    assert(asked > 0);
    await app.run(text);
    assert.equal(app.calls(), asked * 2);
  });
});

test('a reference still unconfirmed after a successful search is asked about by a later review', async () => {
  await project(async (app, root) => {
    // The search finds a record that does not carry this DOI.
    app.reply = (request) => {
      if (request.hostname === 'api.crossref.org') return new Response('', { status: 404 });
      if (request.pathname.endsWith('/esearch.fcgi')) return Response.json({ esearchresult: { idlist: ['99000001'] } });
      return new Response(record.replace(DOI, '10.5555/another'));
    };
    const text = `The effect was small [DOI ${DOI}].\n`;
    assert.equal((await app.run(text)).items[0].note, 'reference_unconfirmed');
    const asked = app.calls();
    // A day later the cached search has run out.
    const store = await Store.open(join(root, '.citation-review'), false, root);
    store.run('UPDATE provider_cache SET expires=0');
    store.close();
    await app.run(text);
    assert(app.calls() > asked, 'asked again');
  }, true);
});

test('asking for the next page of a review asks no provider again and keeps the run', async () => {
  await project(async (app) => {
    const text = `The effect was small [DOI ${DOI}]. It was large [PMID 99000002].\n`;
    const first = await app.run(text);
    const asked = app.calls();
    const page = await app.run(text, { from: 2 });
    assert.equal(app.calls(), asked);
    assert.equal(page.run, first.run);
  });
});

test('a pause the provider asked for is kept', async () => {
  await project(async (app) => {
    app.reply = () => new Response('', { status: 429, headers: { 'Retry-After': '60' } });
    const text = `The effect was small [DOI ${DOI}].\n`;
    await app.run(text);
    const asked = app.calls();
    await app.run(text);
    assert.equal(app.calls(), asked, 'nothing is sent during the pause');
  });
});
