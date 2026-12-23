// The offline environment setting stops requests where they are sent, and reaches the service.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { RemoteSources } from '../src/providers/remote.js';
import { applySettings, loadSettings, settingsChanged, settingsFile } from '../src/service/paths.js';
import { temporary } from './synthetic.js';

const names = ['CITATION_REVIEW_OFFLINE', 'MED_REF_OFFLINE'] as const;

/** Run with only the given offline settings, then put the environment back. */
async function withEnvironment(work: (home: string) => Promise<void>) {
  const environment = { ...process.env };
  try {
    await temporary('citation-review-offline-', async (home) => {
      for (const name of names) delete process.env[name];
      process.env.CITATION_REVIEW_CONFIG_DIR = join(home, 'settings');
      await work(home);
    });
  } finally {
    for (const name of Object.keys(process.env)) if (!(name in environment)) delete process.env[name];
    Object.assign(process.env, environment);
  }
}

test('neither offline name lets a request out, whatever the project says', async () => {
  await withEnvironment(async (home) => {
    const engine = await Engine.open(new URL('.', import.meta.url), { home, create: true });
    try {
      let requests = 0;
      const sources = new RemoteSources(engine.store, async () => {
        requests++;
        return new Response('', { status: 404 });
      });
      const bib = { title: 'T', kind: 'article' as const, authors: [], identifiers: [{ type: 'pmid' as const, value: '1' }] };
      for (const name of names) {
        process.env[name] = '1';
        const lookups = [
          ...(await sources.resolve({ type: 'doi', value: '10.5555/offline' })),
          ...(await sources.resolve({ type: 'pmid', value: '99000001' })),
          ...(await sources.search('words', ['pubmed', 'crossref'], 5, 0)),
        ];
        assert.deepEqual(new Set(lookups.map((item) => item.status)), new Set(['offline']), name);
        assert.equal((await sources.publicCopy(bib)).status, 'offline', name);
        assert.equal(requests, 0, name);
        assert.equal(engine.offlineOnly(), true, name);
        assert.deepEqual(engine.policy(), { externalMetadata: false }, name);
        delete process.env[name];
      }
      process.env.CITATION_REVIEW_OFFLINE = '0';
      await sources.resolve({ type: 'pmid', value: '99000001' });
      assert.equal(requests, 1, '0 leaves lookups on');
    } finally {
      await engine.close();
    }
  });
});

test('the installed service is given the offline setting', async () => {
  await withEnvironment(async () => {
    for (const name of names) {
      process.env[name] = '1';
      applySettings();
      assert.equal(JSON.parse(readFileSync(settingsFile(), 'utf8')).OFFLINE, '1', name);
      // The service starts with a minimal environment.
      delete process.env[name];
      assert.equal(settingsChanged(), false);
      loadSettings();
      assert.equal(process.env.CITATION_REVIEW_OFFLINE, '1', name);
      // Saying 0 turns it off again.
      process.env.CITATION_REVIEW_OFFLINE = '0';
      assert.equal(settingsChanged(), true);
      applySettings();
      assert.equal(JSON.parse(readFileSync(settingsFile(), 'utf8')).OFFLINE, '0');
      delete process.env.CITATION_REVIEW_OFFLINE;
    }
  });
});
