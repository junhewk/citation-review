// One test for each finding of the third review round (review-c.md), with at least two variants.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { projectServer } from '../src/adapters/mcp.js';
import { Engine } from '../src/core/engine.js';
import { evidence, exportRun, manage, record, review } from '../src/core/review.js';
import { scanMarkdown } from '../src/documents/markdown.js';
import type { LiteratureSources, Lookup } from '../src/providers/remote.js';
import { analyze } from '../src/verification/manuscript.js';
import { search, type PageText } from '../src/verification/passages.js';
import { folder, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
const finding = 'The effect was small in this synthetic trial of adults.';

const bib = (title: string, pmid: string, extra: object = {}) => ({
  title,
  authors: ['Kim J'],
  year: '2025',
  identifiers: [{ type: 'pmid' as const, value: pmid }],
  ...extra,
});
const effect = { bib: bib('Effect study', '99000001') };
const older = { bib: bib('Older study', '99000007', { authors: ['Old A'], year: '2019' }) };

const answer = (status: Lookup['status']): Lookup[] => [{ source: 'pubmed', status, records: [], checked: Date.now() }];

type Setup = {
  papers?: { file: string; pages: Parameters<typeof pdf> }[];
  records?: object[] | null;
};

const paper = (lines: string[], pages = 2): NonNullable<Setup['papers']> => [
  { file: 'effect.pdf', pages: ['Effect study', ['Kim J', '2025', 'PMID 99000001'], pages, lines] },
];

async function project(root: string, setup: Setup = {}) {
  const library = await folder(root, 'library');
  for (const item of setup.papers ?? paper([finding])) await writeFile(join(library, item.file), pdf(...item.pages));
  const records = setup.records === undefined ? [effect] : setup.records;
  if (records) await writeFile(join(root, 'records.json'), JSON.stringify(records));
  const sources: LiteratureSources = {
    resolve: async () => answer('not_found'),
    search: async () => answer('not_found'),
    publicCopy: async () => ({ status: 'not_found' }),
  };
  const engine = await Engine.open(assets, {
    home: join(root, '.citation-review'),
    create: true,
    sources,
    projectDir: root,
  });
  const run = async (text: string, extra: object = {}, manuscript = 'draft.md') => {
    await writeFile(join(root, manuscript), text);
    return (await review(engine, {
      manuscript,
      pdf_dir: 'library',
      ...(records && { references: ['records.json'] }),
      ...extra,
    })) as any;
  };
  const save = (result: any, items: object[]) =>
    record(engine, { run: result.run, rev: result.rev, items: items as any }) as Promise<any>;
  /** Records "uncertain" for every open claim, so a later revision shows which verdicts are kept. */
  const judgeAll = (result: any) =>
    save(result, result.items.map((item: any) => ({ c: item.c, verdict: 'uncertain', reason: 'Recorded.' })));
  const exportAt = async (result: any, rev: number) => {
    const summary = (await exportRun(engine, { run: result.run, rev })) as any;
    const report = JSON.parse(await readFile(join(root, summary.report), 'utf8'));
    const name = summary.files.find((file: string) => file.endsWith('.md'));
    return { summary, report, copy: name ? await readFile(join(root, name), 'utf8') : undefined };
  };
  return { engine, run, save, judgeAll, exportAt };
}

async function using(name: string, setup: Setup, work: (app: Awaited<ReturnType<typeof project>>, root: string) => Promise<void>) {
  await temporary('citation-review-c-' + name + '-', async (root) => {
    const app = await project(root, setup);
    try {
      await work(app, root);
    } finally {
      await app.engine.close();
    }
  });
}

const read = (line: string) =>
  analyze(
    {
      format: 'md',
      outputFormat: 'md',
      hash: 'fixture',
      baselineHash: 'fixture',
      conversion: null,
      paragraphs: scanMarkdown(Buffer.from(line)),
    },
    () => false
  );

test('1: a bracketed number is skipped only when it is certainly not a citation', async () => {
  await using('numbers', { records: [effect, older] }, async (app) => {
    const list = '\n\n## References\n\n[1] Old A. Older study. 2019. PMID 99000007.\n';
    // Words that only end like a table or a figure, and a number that is followed by a verb.
    for (const words of ['치태 지표[1]', '평가 목표[1]', '학회 발표 [1]', 'Prior work [1] points out a gap', 'A range of methods [1]']) {
      const result = await app.run('New claim [PMID 99000001]. ' + words + '. Another [1].' + list);
      const { summary, copy } = await app.exportAt(result, result.rev);
      const text = copy ?? '';
      const number = /^\[(\d+)\] .*Older study/mu.exec(text)?.[1];
      assert(number, words + ' ' + JSON.stringify(summary) + text);
      const written = words.replace('[1]', '[' + number + ']');
      assert(text.includes(written), words + ' ' + text);
    }
    // Numbers the list does not account for stop the renumbering, whatever their size.
    for (const words of ['Older claims [1,1000].', 'Older claims [1001].', 'We cover a wide range [1, 2].', '적용 구간 [1, 2].']) {
      const result = await app.run(words + ' New claim [PMID 99000001].' + list);
      const { summary, copy } = await app.exportAt(result, result.rev);
      assert.equal(summary.numbering, 'unchanged', words + ' ' + copy);
    }
    // Intervals and table labels are not citations.
    const result = await app.run(
      'The ratio was 1.5 (95% CI [1, 2]) [PMID 99000001]. Scores varied (range [1, 5]), 평균 3 (범위 [1, 5]). ' +
        '신뢰구간 [1, 3]. The 95% confidence interval [1, 2] was narrow. Doses of [2, 4] mg were used in Table [1] and 표 [2].\n'
    );
    const { summary } = await app.exportAt(result, result.rev);
    assert.equal(summary.numbering, 'renumbered', JSON.stringify(summary));
  });
});

test('hyperlink: a number that is a Markdown link does not stop the numbering', async () => {
  await using('links', {}, async (app) => {
    for (const link of [
      'See [1](https://example.org/a) for details',
      'See ![2](figure.png) for details',
      'See [3][site] for details',
    ]) {
      const result = await app.run(link + ' [PMID 99000001].\n\n[site]: https://example.org/b\n');
      const { summary, copy } = await app.exportAt(result, result.rev);
      assert.equal(summary.numbering, 'renumbered', link + ' ' + JSON.stringify(summary));
      assert(copy!.includes(link), copy);
    }
  });
});

test('13: a semicolon inside a DOI does not cut it', () => {
  const values = (line: string) => read(line).markers.flatMap((marker) => marker.references.map((ref) => ref.value));
  const sici = '10.1234/(sici)1097-0142(19960515)77:10::aid-cncr29-3.0.co;2-2';
  for (const [line, expected] of [
    ['Claim [10.1234/3.0.CO;2-2,10.2345/b].', ['10.1234/3.0.co;2-2', '10.2345/b']],
    ['Claim [10.2345/b; DOI ' + sici + '].', ['10.2345/b', sici]],
    ['Claim [DOI 10.1234/x.co;2-m; PMID 12345678].', ['10.1234/x.co;2-m', '12345678']],
    ['Claim [PMID 111111;222222].', ['111111', '222222']],
  ] as const) {
    const result = read(line);
    assert.deepEqual(values(line), expected, line);
    assert(!result.diagnostics.includes('unresolved_marker_component'), line);
  }
});

test('6: a change to the other half of a sentence, or to a statement that limits it, reopens the claim', async () => {
  await using('context', {}, async (app) => {
    const changes: [string, string][] = [
      [
        'Adults received treatment; the effect was small [PMID 99000001].\n',
        'Children received treatment; the effect was small [PMID 99000001].\n',
      ],
      [
        'The effect was small whereas adults were treated [PMID 99000001].\n',
        'The effect was small whereas children were treated [PMID 99000001].\n',
      ],
      [
        'The effect was small [PMID 99000001].\n\nOnly children responded.\n',
        'The effect was small [PMID 99000001].\n\nOnly adults responded.\n',
      ],
      [
        'The effect was small [PMID 99000001].\n\n이는 소아에만 해당한다.\n',
        'The effect was small [PMID 99000001].\n\n이는 성인에만 해당한다.\n',
      ],
    ];
    for (const [before, after] of changes) {
      const first = await app.run(before);
      await app.judgeAll(first);
      const second = await app.run(after);
      assert.equal(second.kept, undefined, after + JSON.stringify(second));
      assert.equal(second.open, first.items.length, after + JSON.stringify(second));
    }
    // A change to an unrelated paragraph leaves the verdict.
    const first = await app.run('The effect was small [PMID 99000001].\n\nThe study lasted a year.\n');
    await app.judgeAll(first);
    const second = await app.run('The effect was small [PMID 99000001].\n\nThe study lasted two years.\n');
    assert.equal(second.kept, 1, JSON.stringify(second));
  });
});

test('6: what limits a claim is shown with it, whatever its first word', async () => {
  await using('shown', {}, async (app) => {
    for (const [text, field, words] of [
      ['All participants were adults. The effect was small [PMID 99000001].\n', 'before', /adults/u],
      ['대상은 소아였다.\n\nThe effect was small [PMID 99000001].\n', 'before', /소아/u],
      ['The effect was small [PMID 99000001]. This was seen only in children.\n', 'after', /only in children/u],
      ['The effect was small [PMID 99000001].\n\nOnly children responded.\n', 'after', /Only children/u],
    ] as const) {
      const result = await app.run(text);
      assert.match(result.items[0][field] ?? '', words, text + JSON.stringify(result.items[0]));
    }
    // The other half of a split sentence is shown too.
    const split = await app.run('Adults received treatment; the effect was small [PMID 99000001].\n');
    for (const item of split.items)
      assert.equal(item.claim, 'Adults received treatment; the effect was small.', JSON.stringify(item));
    assert.deepEqual(
      split.items.map((item: any) => item.part),
      ['Adults received treatment', 'the effect was small']
    );
  });
});

test('7: a repeated export is handed out only while the review and the folder grant still hold', async () => {
  await using('cached', {}, async (app) => {
    const result = await app.run('The effect was small [PMID 99000001].\n');
    const engine = app.engine as any;
    const original = engine.earlierExport.bind(engine);
    await app.exportAt(result, result.rev);
    let meanwhile: () => Promise<unknown> | unknown = () => {};
    engine.earlierExport = async (...args: unknown[]) => {
      const found = await original(...args);
      assert(found, 'the earlier export should be found');
      await meanwhile();
      return found;
    };
    meanwhile = () => app.judgeAll(result);
    await assert.rejects(exportRun(app.engine, { run: result.run, rev: result.rev }), { code: 'stale_revision' });
    const status = (await manage(app.engine, { action: 'status', run: result.run })) as any;
    engine.earlierExport = original;
    await app.exportAt(result, status.rev);
    engine.earlierExport = async (...args: unknown[]) => {
      const found = await original(...args);
      assert(found, 'the earlier export should be found');
      await meanwhile();
      return found;
    };
    meanwhile = () => {
      const output = app.engine.store.one<{ id: string }>("SELECT id FROM grants WHERE role='output' AND active=1")!;
      app.engine.localRevoke(output.id);
    };
    await assert.rejects(exportRun(app.engine, { run: result.run, rev: status.rev }), /revoked|grant/u);
  });
});

test('10: recording notices a changed style or lab rule file', async () => {
  for (const [field, file, first, second, code] of [
    ['style', 'rules.json', { maxAuthors: 3 }, { maxAuthors: 4 }, 'style_changed'],
    ['lab_rules', 'lab.json', { name: 'Lab', requireFullText: true }, { name: 'Lab', requireFullText: false }, 'lab_rules_changed'],
  ] as const) {
    await using('rules', {}, async (app, root) => {
      await writeFile(join(root, file), JSON.stringify(first));
      const result = await app.run('The effect was small [PMID 99000001].\n', { [field]: file });
      await writeFile(join(root, file), JSON.stringify(second));
      await assert.rejects(app.judgeAll(result), { code });
    });
  }
});

test('17: one Korean letter is a search word, and a search that cannot look is refused', async () => {
  const pages: PageText[] = [{ page: 1, raw: '위암 환자의 생존율을 보고하였다. 뇌 손상은 드물었다.', layout: '' }];
  for (const word of ['암', '뇌']) assert(search([word], pages).length, word);
  await using('query', {}, async (app) => {
    const result = await app.run('The effect was small [PMID 99000001].\n');
    for (const q of [['a'], ['암'], ['발치 임플란트']])
      assert.throws(
        () => evidence(app.engine, { run: result.run, items: [{ c: 1, q }] }),
        { code: 'invalid_query' },
        q[0]
      );
    assert((evidence(app.engine, { run: result.run, items: [{ c: 1, q: ['암', 'effect'] }] }) as any).results[0].search);
  });
});

test('17: pages read are kept beside a search that found no text', async () => {
  await using('receipt', { papers: paper([finding], 4) }, async (app) => {
    const result = await app.run('The effect was small [PMID 99000001].\n');
    const [found] = (evidence(app.engine, { run: result.run, items: [{ c: 1, q: ['unrelated'] }] }) as any).results;
    const verdict = (pages_read: string) => ({
      c: 1,
      verdict: 'not_found',
      reason: 'No matching sentence.',
      search: found.search,
      pages_read,
    });
    const first = await app.save(result, [verdict('4')]);
    assert.equal(first.saved, 1);
    const same = await app.save({ ...result, rev: first.rev }, [verdict('4')]);
    assert.equal(same.saved, 0);
    const wider = await app.save({ ...result, rev: first.rev }, [verdict('1-4')]);
    assert.equal(wider.saved, 1, JSON.stringify(wider));
    const { report } = await app.exportAt(result, wider.rev);
    const [claim] = report.claims;
    assert.deepEqual([claim.search.q, claim.search.pages], [['unrelated'], [[1, 4]]], JSON.stringify(claim.search));
  });
});

test('21: a contrary finding about the same treatment comes even when the claim names numbers and times', async () => {
  const cases = [
    [
      'Treatment reduced pain by 30% at 4 weeks in adults',
      'Treatment reduced pain by 30% at 4 weeks in adults.',
      'Treatment did not reduce pain at 12 weeks in adults.',
    ],
    [
      '치료는 성인에서 4주에 통증을 30% 줄였다',
      'Treatment reduced pain by 30% at 4 weeks in adults.',
      'At 12 weeks, treatment did not reduce pain in adults.',
    ],
    [
      'Varnish lowered caries increment by 2.4 surfaces within 24 months',
      'Varnish lowered caries increment by 2.4 surfaces within 24 months.',
      'Varnish did not change caries increment after 36 months.',
    ],
  ] as const;
  for (const [claim, support, contrary] of cases) {
    const papers = paper([support, 'Participants were recruited from two clinics in the city.', contrary]);
    await using('contrary', { papers }, async (app) => {
      const result = await app.run(claim + ' [PMID 99000001].\n');
      const sent = result.items[0].p.map((passage: any[]) => passage[2]).join(' ');
      assert(sent.includes(contrary), claim + ' | ' + sent);
    });
  }
});

test('26: competing editions are offered even when one of them carries a notice', async () => {
  const notice = [{ kind: 'retracted_by', related: { type: 'pmid', value: '99000009' }, detail: 'Retraction' }];
  for (const retracted of ['preprint', 'published'] as const) {
    const records = ['published', 'preprint'].map((edition) => ({
      bib: bib('Effect study ' + edition, '99000001'),
      edition,
      ...(edition === retracted && { events: notice }),
    }));
    await using('editions', { records }, async (app) => {
      const result = await app.run('The effect was small [PMID 99000001].\n');
      const [, reason, , choices] = result.unresolved[0];
      assert.equal(reason, 'ambiguous_reference', JSON.stringify(result.unresolved));
      assert.equal(choices.length, 2);
      for (const [, label, ...tags] of choices) {
        const edition = label.includes('preprint') ? 'preprint' : 'published';
        assert(tags.includes(edition), JSON.stringify(choices));
        assert.equal(tags.includes('retracted_by'), edition === retracted, JSON.stringify(choices));
        assert(tags.includes('pdf') || tags.includes('no_pdf'), JSON.stringify(choices));
      }
    });
  }
});

test('27: each action states its fields and the reply words are explained', async () => {
  const server = projectServer(assets);
  try {
    const manageTool = server.tools.find((item) => item.name === 'manage') as any;
    for (const rule of [
      /download: run, c/u,
      /identify: run, c/u,
      /relay: run, c, message/u,
      /search: query/u,
      /resolve: value/u,
    ])
      assert.match(manageTool.description, rule);
    assert.match(server.instructions, /same as passage \d+[^.]*(?:this item|its own|current)/iu);
    for (const word of ['before', 'after', 'seen', 'flagged', 'choices'])
      assert(server.instructions.includes(word), word);
  } finally {
    await server.close();
  }
});

test('28: a run and a folder must agree, and jobs are stopped for one review unless all are asked for', async () => {
  await temporary('citation-review-c-bind-', async (root) => {
    const [one, two] = [await folder(root, 'one'), await folder(root, 'two')];
    const server = projectServer(assets);
    const fetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error('network disabled in tests');
    };
    try {
      await server.call('manage', { action: 'lookups', project_dir: one, value: 'off' });
      await server.call('manage', { action: 'lookups', project_dir: two, value: 'off' });
      await writeFile(join(one, 'draft.md'), 'A claim [PMID 99000001].\n');
      const result = (await server.call('review', { project_dir: one, manuscript: 'draft.md' })) as any;
      for (const args of [{ action: 'relay', c: 1, message: 'Keep it.' }, { action: 'status' }, { action: 'job', value: 'cancel' }])
        await assert.rejects(server.call('manage', { ...args, run: result.run, project_dir: two }), {
          code: 'project_mismatch',
        });
      await server.call('manage', { action: 'status', run: result.run, project_dir: one });
      for (const value of ['cancel', 'resume'])
        await assert.rejects(server.call('manage', { action: 'job', project_dir: one, value }), { code: 'missing_field' });
    } finally {
      globalThis.fetch = fetch;
      await server.close();
    }
    assert.match(server.instructions, /job cancel or resume/u);
  });

  await using('jobs', {}, async (app) => {
    const a = await app.run('The effect was small [PMID 99000001].\n', {}, 'a.md');
    await app.run('Another paper reports a second matter [PMID 99000001].\n', {}, 'b.md');
    const audits = app.engine.store.all<{ current_audit: string }>('SELECT current_audit FROM projects');
    assert.equal(audits.length, 2);
    const paused = audits.map(({ current_audit }) => {
      const job = app.engine.jobs.enqueue('audit', current_audit, {});
      app.engine.jobs.stop(job, true);
      return [current_audit, job] as const;
    });
    const state = (job: string) => app.engine.jobs.get(job).state;
    const own = app.engine.store.one<{ audit_id: string }>('SELECT audit_id FROM snapshots WHERE run=?', a.run)!.audit_id;
    await manage(app.engine, { action: 'job', run: a.run, value: 'cancel' });
    for (const [audit, job] of paused) assert.equal(state(job), audit === own ? 'cancelled' : 'paused');
    await manage(app.engine, { action: 'job', value: 'cancel all' });
    for (const [, job] of paused) assert.equal(state(job), 'cancelled');
  });
});
