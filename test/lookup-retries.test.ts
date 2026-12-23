// Identifier lookups are anonymous, and a failed one does not answer for the provider later.
import assert from 'node:assert/strict';
import test from 'node:test';
import { RemoteSources } from '../src/providers/remote.js';
import { Store } from '../src/storage/store.js';
import { temporary } from './synthetic.js';

const record = (pmid: string) =>
  `<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>${pmid}</PMID><Article><ArticleTitle>T</ArticleTitle>` +
  '</Article></MedlineCitation></PubmedArticle></PubmedArticleSet>';

async function withSources(
  answer: (request: URL) => Response,
  work: (sources: RemoteSources, requests: URL[]) => Promise<void>
) {
  await temporary('citation-review-lookups-', async (home) => {
    const store = await Store.open(home, true);
    try {
      const requests: URL[] = [];
      const sources = new RemoteSources(store, async (target) => {
        const request = new URL(String(target));
        requests.push(request);
        return answer(request);
      });
      await work(sources, requests);
    } finally {
      store.close();
    }
  });
}

test('identifier lookups carry no personal key; a search that was asked for may', async () => {
  const before = process.env.CITATION_REVIEW_PUBMED_KEY;
  process.env.CITATION_REVIEW_PUBMED_KEY = 'personal-key';
  try {
    await withSources(
      (request) => {
        if (request.hostname === 'api.crossref.org') return new Response('', { status: 404 });
        if (request.pathname.endsWith('/esearch.fcgi')) return Response.json({ esearchresult: { idlist: ['99000001'] } });
        return new Response(record('99000001'));
      },
      async (sources, requests) => {
        await sources.resolve({ type: 'doi', value: '10.5555/anonymous' });
        await sources.resolve({ type: 'pmid', value: '99000002' });
        assert(requests.length >= 4);
        assert.deepEqual(requests.filter((request) => request.searchParams.has('api_key')), []);
        const sent = requests.length;
        await sources.search('words to search', ['pubmed'], 5, 0);
        const searched = requests.slice(sent);
        assert(searched.length && searched.every((request) => request.searchParams.get('api_key') === 'personal-key'));
      }
    );
  } finally {
    if (before === undefined) delete process.env.CITATION_REVIEW_PUBMED_KEY;
    else process.env.CITATION_REVIEW_PUBMED_KEY = before;
  }
});

test('the next lookup asks again after a failure, unless the provider asked for a pause', async () => {
  let reply = () => new Response('', { status: 500 });
  await withSources(
    () => reply(),
    async (sources, requests) => {
      const status = async (value: string) => (await sources.resolve({ type: 'pmid', value }))[0]!.status;
      assert.equal(await status('99000001'), 'temporary_failure');
      reply = () => new Response(record('99000001'));
      assert.equal(await status('99000001'), 'ok');

      // An answer that cannot be read is a failure as well.
      reply = () => new Response('<PubmedArticleSet><Pubmed');
      assert.equal(await status('99000002'), 'invalid_response');
      reply = () => new Response(record('99000002'));
      assert.equal(await status('99000002'), 'ok');

      reply = () => new Response('', { status: 429, headers: { 'Retry-After': '60' } });
      assert.equal(await status('99000003'), 'temporary_failure');
      const sent = requests.length;
      reply = () => new Response(record('99000004'));
      assert.equal(await status('99000003'), 'temporary_failure');
      assert.equal(await status('99000004'), 'temporary_failure');
      assert.equal(requests.length, sent, 'nothing is sent to that host during the pause');
    }
  );
});
