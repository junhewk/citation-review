// What counts as a confirmed reference, what an export says about a notice it could not check
// again, and one paper cited under two identifiers. The network is a stand-in.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { exportRun, manage, review } from '../src/core/review.js';
import type { LiteratureSources, Lookup } from '../src/providers/remote.js';
import type { Reference, SourceRecord } from '../src/providers/catalog.js';
import { folder, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
const DOI = '10.5555/confirm.1';
const PMID = '99000001';
const finding = 'The effect was small in this synthetic trial of adults.';
const paper = {
  bib: {
    title: 'Effect study',
    authors: ['Kim J'],
    year: '2025',
    identifiers: [
      { type: 'doi' as const, value: DOI },
      { type: 'pmid' as const, value: PMID },
    ],
  },
};

const answer = (status: Lookup['status'], records: SourceRecord[] = [], source: Lookup['source'] = 'crossref'): Lookup[] => [
  { source, status, records, checked: Date.now() },
];
const found = answer('ok', [{ ...paper, bib: { ...paper.bib, kind: 'article' }, edition: 'unknown', events: [] }]);
const down = async () => answer('temporary_failure');

type Setup = { pdf?: boolean; records?: object[]; header?: string[] };

async function using(name: string, setup: Setup, work: (app: App, root: string) => Promise<void>) {
  await temporary('citation-review-' + name + '-', async (root) => {
    const library = await folder(root, 'library');
    if (setup.pdf !== false)
      await writeFile(
        join(library, 'effect.pdf'),
        pdf('Effect study', ['Kim J', '2025', ...(setup.header ?? []), 'doi: ' + DOI], 2, [finding])
      );
    if (setup.records) await writeFile(join(root, 'records.json'), JSON.stringify(setup.records));
    const hooks: { resolve: (ref: Reference) => Promise<Lookup[]> } = { resolve: async () => answer('not_found') };
    const sources: LiteratureSources = {
      resolve: (ref) => hooks.resolve(ref),
      search: async () => answer('not_found'),
      publicCopy: async () => ({ status: 'not_found' }),
    };
    const engine = await Engine.open(assets, {
      home: join(root, '.citation-review'),
      create: true,
      sources,
      projectDir: root,
    });
    const run = async (text: string, file = 'draft.md', extra: object = {}) => {
      await writeFile(join(root, file), text);
      return (await review(engine, {
        manuscript: file,
        pdf_dir: 'library',
        ...(setup.records && { references: ['records.json'] }),
        ...extra,
      })) as any;
    };
    const exportAt = async (result: any) => {
      const summary = (await exportRun(engine, { run: result.run, rev: result.rev })) as any;
      const report = JSON.parse(await readFile(join(root, summary.report), 'utf8'));
      const copy = summary.files.find((item: string) => item.endsWith('.md'));
      return { summary, report, copy: copy ? await readFile(join(root, copy), 'utf8') : '' };
    };
    try {
      await work({ engine, hooks, run, exportAt }, root);
    } finally {
      await engine.close();
    }
  });
}

type App = {
  engine: Engine;
  hooks: { resolve: (ref: Reference) => Promise<Lookup[]> };
  run: (text: string, file?: string, extra?: object) => Promise<any>;
  exportAt: (result: any) => Promise<{ summary: any; report: any; copy: string }>;
};

const listed = `The effect was small [1].\n\n# References\n\n1. Kim J. Effect study. Journal of Tests. 2025. doi:${DOI}\n`;
const cited = `The effect was small [DOI ${DOI}].\n`;

/** The marker stays as written: the reference is not one that can be listed. */
function kept(out: { summary: any; copy: string }, label: string) {
  assert.equal(out.summary.references, 0, label + ' ' + JSON.stringify(out.summary));
  assert.match(out.copy, new RegExp('DOI ' + DOI.replaceAll('.', '\\.')), label);
}

test("an earlier revision's reference list does not confirm a reference", async () => {
  await using('list', {}, async (app) => {
    app.hooks.resolve = down;
    const own = await app.run(listed);
    const first = await app.exportAt(own);
    assert.equal(first.summary.references, 1, 'the current list is the user\'s own: ' + JSON.stringify(first.summary));

    // The list is gone and the lookup fails.
    const reply = await app.run(cited);
    assert.equal(reply.refs[0][0], 'doi:' + DOI, 'nor is its title shown as if it were known');
    const later = await app.exportAt(reply);
    kept(later, 'removed list, failed lookup');
    // The same with lookups turned off.
    await manage(app.engine, { action: 'lookups', value: 'off' });
    const off = await app.run(cited + '\nAnother paragraph.\n');
    kept(await app.exportAt(off), 'removed list, lookups off');
    // And for another manuscript that never had a list.
    await manage(app.engine, { action: 'lookups', value: 'on' });
    await app.run(listed);
    const other = await app.run('A different claim about adults [DOI ' + DOI + '].\n', 'other.md');
    kept(await app.exportAt(other), "another manuscript's list");
  });
});

test('what an earlier list guessed no longer fills gaps in the record', async () => {
  await using('gaps', { pdf: false }, async (app) => {
    await app.run(listed);
    const { authors: _, ...nameless } = paper.bib;
    app.engine.catalog.save({ bib: { ...nameless, kind: 'article', authors: [] }, edition: 'unknown', events: [] }, 'crossref');
    const [version] = app.engine.catalog.find({ type: 'doi', value: DOI });
    assert.equal(app.engine.catalog.version(version!.id).bib.authors.length, 1);
    await app.run(cited);
    assert.deepEqual(app.engine.catalog.version(version!.id).bib.authors, []);
  });
});

test('a DOI that only a PDF ties to an imported record stays unconfirmed until a source gives it', async () => {
  // The PDF names both identifiers; the imported record only the PMID.
  await using('tie', { header: ['PMID ' + PMID] }, async (app, root) => {
    await manage(app.engine, { action: 'lookups', value: 'off' });
    await app.run(cited);
    const { identifiers: _, ...rest } = paper.bib;
    await writeFile(
      join(root, 'records.json'),
      JSON.stringify([{ bib: { ...rest, identifiers: [{ type: 'pmid', value: PMID }] } }])
    );
    const both = await app.run(`First [DOI ${DOI}]. Same [PMID ${PMID}].\n`, 'draft.md', { references: ['records.json'] });
    const out = await app.exportAt(both);
    assert.match(out.copy, new RegExp('^First \\[DOI ' + DOI.replaceAll('.', '\\.') + '\\]\\. Same \\[1\\]'), out.copy);
  });
});

test('what a provider said before stays confirmed, and its notices are reported as not rechecked', async () => {
  await using('earlier', {}, async (app) => {
    app.hooks.resolve = async () => found;
    const result = await app.run(cited);
    const first = await app.exportAt(result);
    assert.equal(first.summary.references, 1);
    assert.equal(first.summary.publication_not_rechecked, undefined);

    app.hooks.resolve = down;
    const failed = await app.run(cited + '\nAnother paragraph.\n');
    assert.deepEqual(failed.publication_not_rechecked, ['doi:' + DOI], JSON.stringify(failed));
    const second = await app.exportAt(failed);
    assert.equal(second.summary.references, 1);
    assert.deepEqual(second.summary.publication_not_rechecked, ['doi:' + DOI]);

    await manage(app.engine, { action: 'lookups', value: 'off' });
    const third = await app.exportAt(await app.run(cited));
    assert.equal(third.summary.references, 1);
    assert.deepEqual(third.summary.publication_not_rechecked, ['doi:' + DOI], JSON.stringify(third.summary));
    assert.equal(third.report.publication_checks[0].at_export, 'not_rechecked');
  });
});

test('a recheck that finds nothing is not reported as rechecked, nor is the earlier report reused', async () => {
  for (const later of [answer('not_found'), answer('not_found', [], 'pubmed')])
    await using('gone', {}, async (app) => {
      app.hooks.resolve = async () => found;
      const result = await app.run(cited);
      const first = await app.exportAt(result);
      assert.equal(first.report.publication_checks[0].at_export, 'rechecked');
      app.hooks.resolve = async () => later;
      const second = await app.exportAt(result);
      assert.notEqual(second.summary.report, first.summary.report);
      assert.equal(second.report.publication_checks[0].at_export, 'unconfirmed', JSON.stringify(second.report.publication_checks));
      assert.deepEqual(second.summary.publication_not_rechecked, ['doi:' + DOI]);
    });
  // Same outcome from different provider answers is a different check.
  await using('answers', {}, async (app) => {
    const pubmed = { source: 'pubmed' as const, records: [], checked: Date.now() };
    app.hooks.resolve = async () => [...found, { ...pubmed, status: 'not_found' as const }];
    const result = await app.run(cited);
    const first = await app.exportAt(result);
    app.hooks.resolve = async () => [...found, ...answer('ok', found[0]!.records, 'pubmed')];
    const second = await app.exportAt(result);
    assert.notEqual(second.summary.report, first.summary.report);
    assert.deepEqual(second.report.publication_checks[0].at_export_lookup, ['crossref:ok', 'pubmed:ok']);
  });
});

test('one paper cited by DOI and by PMID ends up the same in both places', async () => {
  const both = `First [DOI ${DOI}]. Same [PMID ${PMID}].\n`;
  const reversed = `First [PMID ${PMID}]. Same [DOI ${DOI}].\n`;
  for (const [label, setup, text] of [
    ['no PDF', { pdf: false }, both],
    ['with PDF', {}, both],
    ['PMID first', { pdf: false }, reversed],
  ] as const)
    await using('twice', setup, async (app) => {
      app.hooks.resolve = async (ref) => (ref.type === 'doi' ? answer('temporary_failure') : found);
      const result = await app.run(text);
      const out = await app.exportAt(result);
      assert.equal(out.summary.references, 1, label + ' ' + JSON.stringify(out.summary));
      assert.match(out.copy, /^First \[1\]\. Same \[1\]\./u, label + ' ' + out.copy);
    });
});
