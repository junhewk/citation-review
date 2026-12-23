// Numbering that only rewrites what is certainly a citation, and reviews that finish when
// providers are slow or a notice could not be rechecked. The network is a stand-in.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { Engine } from '../src/core/engine.js';
import { exportRun, manage, review } from '../src/core/review.js';
import { folder, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
const FOUND = '10.5555/found.1';
const OTHER = '10.5555/other.1';
const NEVER = '10.5555/never.1';

type Said = 'found' | 'absent' | 'down';

const record = (pmid: string, doi: string, title: string) =>
  `<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>${pmid}</PMID><Article><Journal><JournalIssue><PubDate><Year>2025</Year></PubDate></JournalIssue></Journal>` +
  `<ArticleTitle>${title}</ArticleTitle><AuthorList><Author><LastName>Kim</LastName><Initials>J</Initials></Author></AuthorList></Article></MedlineCitation>` +
  `<PubmedData><ArticleIdList><ArticleId IdType="doi">${doi}</ArticleId></ArticleIdList></PubmedData></PubmedArticle></PubmedArticleSet>`;
const known = [
  { doi: FOUND, pmid: '99000001', title: 'Effect study' },
  { doi: OTHER, pmid: '99000007', title: 'Older study' },
];

/** A project with PubMed and Crossref stand-ins that can be slow, down or without the paper. */
async function project(work: (app: Awaited<ReturnType<typeof open>>) => Promise<void>) {
  const fetch = globalThis.fetch;
  await temporary('citation-review-rounds-', async (root) => {
    const app = await open(root);
    try {
      await work(app);
    } finally {
      app.release();
      await app.engine.close();
      globalThis.fetch = fetch;
    }
  });
}

async function open(root: string) {
  // A PDF in the folder, as usual: what is read from it is merged with the provider's record when
  // that arrives, which changes the catalog while the check is still running.
  const library = await folder(root, 'library');
  await writeFile(
    join(library, 'effect.pdf'),
    pdf('Effect study', ['Kim J', '2025', 'doi: ' + FOUND], 2, ['The effect was small.'])
  );
  const said = new Map<string, Said>([
    [FOUND, 'found'],
    [OTHER, 'found'],
  ]);
  let held: string | null = null;
  let gate = Promise.resolve();
  let release = () => {};
  let lag: { doi: string; ms: number } | null = null;
  const asked: string[] = [];
  globalThis.fetch = async (target) => {
    const request = new URL(String(target));
    const query = decodeURIComponent(request.href);
    const paper =
      known.find((item) => query.includes(item.doi) || request.searchParams.get('id') === item.pmid) ??
      (query.includes(NEVER) ? { doi: NEVER, pmid: '', title: '' } : undefined);
    asked.push(paper?.doi ?? query);
    if (held && query.includes(held)) await gate;
    if (lag && query.includes(lag.doi)) await sleep(lag.ms);
    const state = (paper && said.get(paper.doi)) ?? 'absent';
    if (state === 'down') return new Response('', { status: 500 });
    if (request.hostname === 'api.crossref.org') return new Response('', { status: 404 });
    if (request.pathname.endsWith('/esearch.fcgi'))
      return Response.json({ esearchresult: { idlist: state === 'found' ? [paper!.pmid] : [] } });
    return new Response(
      state === 'found' ? record(paper!.pmid, paper!.doi, paper!.title) : '<PubmedArticleSet></PubmedArticleSet>'
    );
  };
  const engine = await Engine.open(assets, {
    home: join(root, '.citation-review'),
    create: true,
    projectDir: root,
  });
  const run = async (text: string, extra: object = {}, wait?: number) => {
    await writeFile(join(root, 'draft.md'), text);
    for (;;) {
      const input = { manuscript: 'draft.md', pdf_dir: 'library', ...extra };
      const result = (await review(engine, input, undefined, wait)) as any;
      if (result.state !== 'indexing') return result;
    }
  };
  const exportAt = async (result: any) => {
    const summary = (await exportRun(engine, { run: result.run, rev: result.rev })) as any;
    const name = summary.files.find((file: string) => file.endsWith('.md'));
    return { summary, copy: await readFile(join(root, name), 'utf8') };
  };
  return {
    root,
    engine,
    run,
    exportAt,
    asked,
    says: (doi: string, state: Said) => said.set(doi, state),
    /** Answers about this identifier wait until released. */
    hold(doi: string) {
      held = doi;
      gate = new Promise<void>((resolve) => (release = resolve));
    },
    release() {
      held = null;
      release();
    },
    /** Every answer about this identifier takes this long. */
    slow(doi: string, ms: number) {
      lag = { doi, ms };
    },
    /** For numbering alone: the papers come from a file of the user's and no provider is asked. */
    async offline() {
      await writeFile(
        join(root, 'records.json'),
        JSON.stringify(
          known.map(({ doi, title }) => ({
            bib: { title, authors: ['Kim J'], year: '2025', identifiers: [{ type: 'doi', value: doi }] },
          }))
        )
      );
      await manage(engine, { action: 'lookups', value: 'off' });
      await run('Imported.\n', { references: ['records.json'] });
    },
    checks: () => engine.store.all('SELECT id FROM audits').length,
    finished: async () => {
      while (engine.store.one("SELECT 1 FROM jobs WHERE kind='audit' AND state IN ('queued','running')"))
        await sleep(20);
    },
  };
}

// ---------------------------------------------------------------- numbering

const list = '\n\n## References\n\n[1] Kim J. Older study. 2025. DOI: ' + OTHER + '.\n';
const two = list + '\n[2] Kim J. Effect study. 2025. DOI: ' + FOUND + '.\n';
const claim = `New claim [DOI ${FOUND}]. `;

test('a number that may or may not be a citation keeps every number as written, and says which', async () => {
  await project(async (app) => {
    await app.offline();
    for (const words of [
      'We used published methods for confidence intervals [1,2]',
      'Dose [1] mg was given',
      'Doses of [1, 2] mg were given',
      'Participants scored n = [2]',
      'The median was 2 [1, 3]',
      'Positive results in [2]% of samples',
      'See Table [1]',
      '용량은 [1] mg이었다',
      '대상자는 [2]명이었다',
    ]) {
      const text = claim + words + '. Older work agrees [1].' + two;
      const result = await app.run(text);
      const { summary, copy } = await app.exportAt(result);
      assert.equal(summary.numbering, 'unchanged', words + ' ' + copy);
      assert.equal(copy, text, words);
      const why = summary.unchanged_because.join(' ');
      const written = /\S*\s?\[[\d, ]+\]/u.exec(words)![0];
      assert(why.includes('uncertain_number') && why.includes(written), words + ' ' + why);
    }
  });
});

test('a list the server cannot read keeps the numbers that may point into it', async () => {
  await project(async (app) => {
    await app.offline();
    for (const heading of ['## 7. References', '## Reference', '## References and Notes']) {
      const text = claim + 'Older claims [1;2].\n\n' + heading + '\n\n1. Kim J. Older study. 2025.\n';
      const { summary, copy } = await app.exportAt(await app.run(text));
      assert.equal(summary.numbering, 'unchanged', heading + ' ' + copy);
      assert.match(summary.unchanged_because.join(' '), /uncertain_number: ".*\[1;2\]/u);
    }
    // One entry without a heading is enough.
    for (const entry of ['[1] Kim J. Older study. 2025.', '1. Kim J. Older study. doi:' + OTHER]) {
      const text = claim + 'Older claims [1].\n\n' + entry + '\n';
      const { summary, copy } = await app.exportAt(await app.run(text));
      assert.equal(summary.numbering, 'unchanged', copy);
      assert.equal(copy, text);
    }
    // No heading at all, only entries.
    const text = claim + 'Older claims [1].\n\n1. Kim J. Older study. 2025.\n\n2. Lee K. Another. 2019.\n';
    const { summary, copy } = await app.exportAt(await app.run(text));
    assert.equal(summary.numbering, 'unchanged', copy);
  });
});

test('a manuscript cited by identifier alone is numbered whatever statistics it reports', async () => {
  await project(async (app) => {
    await app.offline();
    for (const words of [
      'The ratio was 1.5 (95% CI [1.2, 3.4])',
      'Scores covered the range [0, 10]',
      'Change was within [-1, 2]',
      'The median was 3 (IQR [2, 5])',
      'We used confidence intervals [1,2]',
      'Dose [1] mg was given',
      'Scores ran along a scale [1, 5]',
      '점수 범위 [1, 5]',
      'See Table [1]',
    ]) {
      const result = await app.run(claim + words + `. Also [DOI ${OTHER}].\n`);
      const { summary, copy } = await app.exportAt(result);
      assert.equal(summary.numbering, 'renumbered', words + ' ' + JSON.stringify(summary));
      assert(copy.includes(words), words + ' ' + copy);
    }
    // A heading left for the list that will be written is not a list yet.
    const words = 'The ratio was 1.5 (95% CI [1.2, 3.4]), range [0, 10], IQR [2, 5]';
    const result = await app.run(claim + words + '.\n\n## References\n');
    const { summary, copy } = await app.exportAt(result);
    assert.equal(summary.numbering, 'renumbered', JSON.stringify(summary));
    assert(copy.includes(words), copy);
  });
});

test('beside a list, what no entry or no reading could make a citation does not stop the numbering', async () => {
  await project(async (app) => {
    await app.offline();
    const words =
      'The ratio was 1.5 (95% CI [1.2, 3.4]), range [0, 10], range [20, 30] and [1,000] cases';
    const result = await app.run(claim + words + '. Older work agrees [1].' + list);
    const { summary, copy } = await app.exportAt(result);
    assert.equal(summary.numbering, 'renumbered', JSON.stringify(summary));
    assert(copy.includes(words), copy);
    assert.match(copy, /Older work agrees \[2\]\./u, copy);
  });
});

// ---------------------------------------------------------------- slow providers

const slow = `The effect was small [DOI ${FOUND}]. It was not measured [DOI ${NEVER}].\n`;

test('a review asked for again while a lookup is out waits for that check and returns it once', async () => {
  for (const state of ['absent', 'down'] as const)
    await project(async (app) => {
      app.says(NEVER, state);
      app.hold(NEVER);
      // The first paper has answered and changed the catalog; the second is still out.
      assert.equal((await app.run(slow, {}, 100)).state, 'checking');
      assert.equal((await app.run(slow, {}, 100)).state, 'checking');
      assert.equal(app.checks(), 1, state);
      setTimeout(() => app.release(), 100);
      const result = await app.run(slow, {}, 10_000);
      assert(result.run, JSON.stringify(result));
      assert.equal(app.checks(), 1, state);
    });
});

test('a check that finished between two calls is returned before anything is asked again', async () => {
  for (const state of ['absent', 'down'] as const)
    await project(async (app) => {
      app.says(NEVER, state);
      app.hold(NEVER);
      assert.equal((await app.run(slow, {}, 100)).state, 'checking');
      app.release();
      await app.finished();
      const sent = app.asked.length;
      const result = await app.run(slow, {}, 100);
      assert(result.run, JSON.stringify(result));
      assert.deepEqual([app.checks(), app.asked.length], [1, sent], state);
      // Once seen, the next call that the user asks for tries the unresolved paper again.
      app.hold(NEVER);
      assert.equal((await app.run(slow, {}, 100)).state, 'checking');
      assert.equal(app.checks(), 2, state);
      app.release();
      await app.finished();
      const again = await app.run(slow, {}, 100);
      assert(again.run && again.run !== result.run, JSON.stringify(again));
    });
});

test('lookups slower than the wait on every check still end in a result', async () => {
  await project(async (app) => {
    // A failure is never kept, so every retry asks, and waits, again.
    app.says(NEVER, 'down');
    app.slow(NEVER, 200);
    for (const round of [1, 2]) {
      let result: any;
      for (let call = 0; call < 5 && !result?.run; call++) {
        result = await app.run(slow, {}, 80);
        // The check finishes before the chat asks again.
        if (!result.run) await app.finished();
      }
      assert(result.run, 'round ' + round + ' ' + JSON.stringify(result));
    }
  });
});

test('a reference file added while a check is out starts that check again', async () => {
  await project(async (app) => {
    app.hold(NEVER);
    assert.equal((await app.run(slow, {}, 100)).state, 'checking');
    await writeFile(
      join(app.root, 'records.json'),
      JSON.stringify([
        { bib: { title: 'A rare paper', authors: ['Lee K'], year: '2020', identifiers: [{ type: 'doi', value: NEVER }] } },
      ])
    );
    assert.equal((await app.run(slow, { references: ['records.json'] }, 100)).state, 'checking');
    assert.equal(app.checks(), 2);
    app.release();
    await app.finished();
    const result = await app.run(slow, {}, 100);
    assert.match(JSON.stringify(result), /A rare paper/u);
  });
});

// ---------------------------------------------------------------- export recheck

test('after an export that could not recheck a paper, the next review asks again and says so', async () => {
  const text = `The effect was small [DOI ${FOUND}].\n`;
  for (const state of ['down', 'absent'] as const)
    await project(async (app) => {
      const first = await app.run(text);
      assert.equal(first.publication_not_rechecked, undefined, JSON.stringify(first));
      app.says(FOUND, state);
      const { summary } = await app.exportAt(first);
      assert.deepEqual(summary.publication_not_rechecked, ['doi:' + FOUND], state);
      const second = await app.run(text);
      assert.notEqual(second.run, first.run, state);
      assert.deepEqual(second.publication_not_rechecked, ['doi:' + FOUND], JSON.stringify(second));
    });
});

test('after an export that rechecked every paper, the review is reused', async () => {
  const text = `The effect was small [DOI ${FOUND}].\n`;
  await project(async (app) => {
    const first = await app.run(text);
    await app.exportAt(first);
    assert.equal((await app.run(text)).run, first.run);
  });
});

test('an export names the journals that it could not abbreviate', async () => {
  await project(async (app) => {
    await manage(app.engine, { action: 'lookups', value: 'off' });
    const wanted: [string, string | undefined, string[] | undefined][] = [
      ['PLOS Medicine', 'PLOS Medicine', ['PLOS Medicine']],
      ['PLOS Medicine', undefined, ['PLOS Medicine']],
      ['PLOS Medicine', 'PLoS Med', undefined],
      ['Science', 'Science', undefined],
    ];
    for (const [index, [journal, short, expected]] of wanted.entries()) {
      const value = '10.5555/journal.' + index;
      const file = `journal-${index}.ris`;
      await writeFile(
        join(app.root, file),
        `TY  - JOUR\nT1  - Study number ${index}\nA1  - Kim, J\nY1  - 2025\nJF  - ${journal}\n${short ? `JA  - ${short}\n` : ''}DO  - ${value}\nER  - \n`
      );
      const { summary } = await app.exportAt(await app.run(`Claim [DOI ${value}].\n`, { references: [file] }));
      assert.equal(summary.numbering, 'renumbered');
      assert.deepEqual(summary.journals_not_abbreviated, expected, journal + ' ' + short);
    }
  });
});
