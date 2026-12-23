import assert from 'node:assert/strict';
import test from 'node:test';
import { type Bib } from '../src/providers/catalog.js';
import { RemoteSources } from '../src/providers/remote.js';
import { Store, defaultPolicy } from '../src/storage/store.js';
import { temporary } from './synthetic.js';

test('T12: only fetch a matching, public article PDF, never a supplement or an external link', async () => {
  await temporary('citation-review-public-', async (home) => {
    const db = await Store.open(home, true);
    try {
      const bib: Bib = {
        title: 'Synthetic record',
        kind: 'article',
        authors: [],
        abstract: 'Abstract only',
        identifiers: [
          { type: 'pmcid', value: 'PMC99000001' },
          { type: 'pmid', value: '99000001' },
        ],
      };
      const listing =
        '<ListBucketResult><IsTruncated>false</IsTruncated>' +
        '<CommonPrefixes><Prefix>PMC99000001.3/</Prefix></CommonPrefixes></ListBucketResult>';
      const metadata = {
        pmcid: 'PMC99000001',
        version: 3,
        pmid: 99000001,
        is_pmc_openaccess: true,
        is_retracted: false,
        is_manuscript: false,
        pdf_url: '',
        media_urls: ['s3://pmc-oa-opendata/PMC99000001.3/supplement.pdf'],
      };
      const paths: string[] = [];
      const client = new RemoteSources(db, async (target) => {
        const request = new URL(String(target));
        paths.push(request.pathname);
        assert.equal(request.hostname, 'pmc-oa-opendata.s3.amazonaws.com');
        if (request.pathname === '/') return new Response(listing);
        if (request.pathname.endsWith('.json')) return Response.json(metadata);
        return new Response('%PDF-1.4');
      });
      // With lookups turned off, nothing is fetched at all.
      db.set('policy', { externalMetadata: false });
      assert.equal((await client.publicCopy(bib)).status, 'offline');
      assert.equal(paths.length, 0);
      db.set('policy', defaultPolicy);
      assert.equal((await client.publicCopy(bib)).status, 'abstract_only');
      metadata.pdf_url = 'https://example.invalid/other.pdf';
      assert.equal((await client.publicCopy(bib)).status, 'invalid_response');
      metadata.pdf_url = 's3://pmc-oa-opendata/PMC99000001.3/PMC99000001.3.pdf';
      metadata.pmid = 99000002;
      assert.equal((await client.publicCopy(bib)).status, 'invalid_response');
      metadata.pmid = 99000001;
      assert.equal((await client.publicCopy(bib)).status, 'ok');
      assert.deepEqual(
        paths.filter((name) => name.endsWith('.pdf')),
        ['/PMC99000001.3/PMC99000001.3.pdf']
      );
    } finally {
      db.close();
    }
  });
});

test('T12: transient metadata failures respect Retry-After and never become a negative result', async () => {
  await temporary('citation-review-blocked-', async (home) => {
    const db = await Store.open(home, true);
    try {
      let requests = 0;
      const client = new RemoteSources(db, async () => {
        requests += 1;
        return new Response('Retry later', { status: 503, headers: { 'Retry-After': '120' } });
      });
      const input = { type: 'pmid' as const, value: '99000011' };
      db.set('policy', { externalMetadata: false });
      assert.equal((await client.resolve(input))[0].status, 'offline');
      assert.equal(requests, 0);
      // Lookups of identifiers in a manuscript are on unless turned off.
      db.set('policy', defaultPolicy);
      for (let attempt = 0; attempt < 2; attempt++) {
        const [response] = await client.resolve(input);
        assert.equal(response.status, 'temporary_failure');
        assert.equal(response.lastSuccess, undefined);
        assert.equal(response.records.length, 0);
      }
      assert.equal(requests, 1);
      db.set('policy', { externalMetadata: false });
      assert.equal((await client.resolve(input))[0].status, 'offline');
      assert.equal(requests, 1);
    } finally {
      db.close();
    }
  });
});
