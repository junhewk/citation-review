/** Synthetic acceptance runs for T01 and T02. Run through scripts/check-index.py. */
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { realpath } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve, sep } from 'node:path';
import { Store } from '../src/storage/store.js';
import { Jobs } from '../src/storage/jobs.js';
import { Catalog } from '../src/providers/catalog.js';
import { Extractor } from '../src/indexing/extractor.js';
import { Indexer } from '../src/indexing/indexer.js';

const [mode, directory, runtime] = process.argv.slice(2);
assert.ok(process.env.MED_REF_HOME && runtime && directory);
const folder = await realpath(directory);
const store = await Store.open(undefined, mode !== 'resume');
const catalog = new Catalog(store);
const extractor = new Extractor(pathToFileURL(resolve(runtime) + sep));
const jobs = new Jobs(store);
const indexer = new Indexer(store, jobs, catalog, extractor);

async function measured(jobId: string, start: number) {
  const job = await jobs.wait(jobId);
  const summary = JSON.parse(job.summary);
  assert.equal(job.state, 'complete', job.error ?? 'job state');
  assert.equal(summary.failed, 0);
  assert.equal(summary.incomplete, false);
  return { ms: Math.round(performance.now() - start), attempts: job.attempts, ...summary };
}

function search(key: string) {
  const [version] = catalog.find({ type: 'doi', value: '10.0000/benchmark.' + key });
  const [link] = catalog.activeLinks(version.id);
  const [hit] = indexer.find(link, ['benchmark sample ' + key]);
  assert.equal(hit.page, 3);
  assert.equal(hit.data.raw.trim(), 'benchmark sample ' + key);
}

try {
  let grant = store.one<{ id: string }>("SELECT id FROM grants WHERE role='library' AND path=?", folder);
  if (!grant) {
    grant = { id: randomUUID() };
    store.run("INSERT INTO grants VALUES (?, 'library', ?, 1, ?)", grant.id, folder, Date.now());
  }
  const start = performance.now();
  const { job_id } = indexer.register(grant.id);
  if (mode === 'interrupt') {
    // Abrupt exit deliberately leaves a lease and a durable checkpoint.
    for (;;) {
      const current = jobs.status(job_id);
      if (current.state === 'failed') throw new Error('First process failed');
      const count = current.files.find((item) => item.state === 'ready')?.count ?? 0;
      if (count >= 3) {
        console.log(JSON.stringify({ checkpoint: count, job_id, library_id: store.about().library_id }));
        process.exit(0);
      }
      await delay(10);
    }
  }
  if (mode === 'resume') {
    search('0000');
    const recovered = await measured(job_id, start);
    assert.equal(recovered.attempts, 2);
    assert.equal(recovered.extracted, 12);
    assert.equal(recovered.files, 12);
    assert.equal(recovered.contents, 12);
    console.log(JSON.stringify({ job_id, library_id: store.about().library_id, recovered }));
  }
  if (mode === 'benchmark') {
    const initial = await measured(job_id, start);
    assert.equal(initial.files, 1000);
    assert.equal(initial.contents, 1000);
    assert.equal(initial.extracted, 1000);
    assert.equal(initial.pages, 3000);
    const rerunStart = performance.now();
    const rerun = await measured(indexer.refresh(grant.id), rerunStart);
    assert.equal(rerun.extracted, 0);
    const times: number[] = [];
    for (let i = 0; i < 100; i++) {
      const key = String(i * 10).padStart(4, '0');
      const started = performance.now();
      search(key);
      times.push(performance.now() - started);
    }
    times.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        initial,
        rerun,
        search_runs: times.length,
        p50_ms: +times[49].toFixed(3),
        p95_ms: +times[94].toFixed(3),
        peak_rss_kib: process.resourceUsage().maxRSS,
        node: process.version,
        sqlite: store.about().sqlite,
      })
    );
  }
} finally {
  await jobs.close();
  await extractor.close();
  store.close();
}
