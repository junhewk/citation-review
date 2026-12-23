// One test for each finding of the final review of the merged tree (review-b.md).
import assert from 'node:assert/strict';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { projectServer } from '../src/adapters/mcp.js';
import { Engine } from '../src/core/engine.js';
import { evidence, exportRun, manage, record, review } from '../src/core/review.js';
import { scanMarkdown } from '../src/documents/markdown.js';
import type { LiteratureSources, Lookup } from '../src/providers/remote.js';
import type { SourceRecord } from '../src/providers/catalog.js';
import { analyze } from '../src/verification/manuscript.js';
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

const answer = (status: Lookup['status'], records: SourceRecord[] = []): Lookup[] => [
  { source: 'pubmed', status, records, checked: Date.now() },
];

type Setup = {
  papers?: { file: string; pages: Parameters<typeof pdf> }[];
  records?: object[] | null;
};

/** A project with indexed PDFs, an optional bibliography and a stand-in for the lookups. */
async function project(root: string, setup: Setup = {}) {
  const library = await folder(root, 'library');
  const papers = setup.papers ?? [
    { file: 'effect.pdf', pages: ['Effect study', ['Kim J', '2025', 'PMID 99000001'], 2, [finding]] },
  ];
  for (const paper of papers) await writeFile(join(library, paper.file), pdf(...paper.pages));
  const records = setup.records === undefined ? [effect] : setup.records;
  if (records) await writeFile(join(root, 'records.json'), JSON.stringify(records));
  const hooks: { resolve: (value: string) => Promise<Lookup[]> } = {
    resolve: async () => answer('not_found'),
  };
  const sources: LiteratureSources = {
    resolve: (ref) => hooks.resolve(ref.type + ':' + ref.value),
    search: async () => answer('not_found'),
    publicCopy: async () => ({ status: 'not_found' }),
  };
  const engine = await Engine.open(assets, {
    home: join(root, '.citation-review'),
    create: true,
    sources,
    projectDir: root,
  });
  const run = async (text: string, extra: object = {}) => {
    await writeFile(join(root, 'draft.md'), text);
    return (await review(engine, {
      manuscript: 'draft.md',
      pdf_dir: 'library',
      ...(records && { references: ['records.json'] }),
      ...extra,
    })) as any;
  };
  const save = (result: any, items: object[]) =>
    record(engine, { run: result.run, rev: result.rev, items: items as any }) as Promise<any>;
  const supports = (result: any, page = 2, quote = finding) =>
    save(result, [{ c: 1, verdict: 'supports', reason: 'It matches.', quotes: [{ page, quote }] }]);
  const exportAt = async (result: any, rev: number) => {
    const summary = (await exportRun(engine, { run: result.run, rev })) as any;
    const report = JSON.parse(await readFile(join(root, summary.report), 'utf8'));
    const file = (suffix: string) => summary.files.find((name: string) => name.endsWith(suffix));
    const read = (suffix: string) => (file(suffix) ? readFile(join(root, file(suffix)), 'utf8') : undefined);
    return { summary, report, copy: await read('.md'), ris: await read('.ris') };
  };
  return { engine, hooks, run, save, supports, exportAt };
}

async function using(name: string, setup: Setup, work: (app: Awaited<ReturnType<typeof project>>, root: string) => Promise<void>) {
  await temporary('citation-review-b-' + name + '-', async (root) => {
    const app = await project(root, setup);
    try {
      await work(app, root);
    } finally {
      await app.engine.close();
    }
  });
}

const outputs = async (root: string) => (await readdir(join(root, 'output')).catch(() => [])).sort();

test('1: a number in parentheses keeps pointing at its own entry, or nothing is renumbered', async () => {
  await using('numbers', {}, async (app, root) => {
    const listed = await app.run(
      'Rinsing helped [PMID 99000001]. Earlier work agrees (see [1]).\n\n## References\n\n[1] Old A. An older study. 2019. PMID 99000007.\n'
    );
    const first = await app.exportAt(listed, listed.rev);
    const text = first.copy ?? (await readFile(join(root, 'draft.md'), 'utf8'));
    const cited = /\(see \[(\d+)\]\)/u.exec(text)![1];
    assert.match(text, new RegExp('^\\[' + cited + '\\] Old A', 'mu'), text);

    // Numbers whose list the server cannot read are never duplicated.
    const unlisted = await app.run(
      'A new claim [PMID 99000001]. Older claims [1;2].\n\n## 7. References\n\n1. Old A. An older study. 2019.\n'
    );
    const second = await app.exportAt(unlisted, unlisted.rev);
    assert.equal(second.summary.numbering, 'unchanged', second.copy);

    // A statistical interval is not a citation.
    const interval = await app.run('The ratio was 1.5 (95% CI [1, 2]) [PMID 99000001].\n');
    const third = await app.exportAt(interval, interval.rev);
    assert.equal(third.summary.numbering, 'renumbered', JSON.stringify(third.summary));
  });
});

test('2: rewriting the reference list keeps everything between its entries', async () => {
  const other = { bib: bib('Other study', '99000002', { authors: ['Lee K'], year: '2024' }) };
  await using('fence', { records: [effect, other] }, async (app) => {
    const fence = '```text\n[9] a literal citation in code\n```';
    const result = await app.run(
      'First claim [PMID 99000002]. Second claim [PMID 99000001].\n\n## References\n\n' +
        '[1] Kim J. Effect study. 2025. PMID 99000001.\n\n' +
        fence +
        '\n\n[2] Lee K. Other study. 2024. PMID 99000002.\n'
    );
    const { summary, copy } = await app.exportAt(result, result.rev);
    assert.equal(summary.numbering, 'renumbered', JSON.stringify(summary));
    assert(copy!.includes(fence), copy);
    assert.match(copy!, /^\[1\] .*Other study/mu, copy);
    assert.match(copy!, /^\[2\] .*Effect study/mu, copy);
  });
});

test('5: a paper known only from its PDF is not listed until its identifier is confirmed', async () => {
  const papers = [
    {
      file: 'effect.pdf',
      pages: ['Effect study', ['Kim J', '2025', 'doi:10.5555/pdf.1'], 2, [finding]] as Parameters<typeof pdf>,
    },
  ];
  await using('pdf-only', { papers, records: null }, async (app, root) => {
    const text = 'The effect was small [DOI 10.5555/pdf.1].\n';
    app.hooks.resolve = async () => answer('temporary_failure');
    for (const lookups of [true, false]) {
      app.engine.setLookups(lookups);
      const result = await app.run(text);
      assert.match(JSON.stringify(result), /reference_unconfirmed/u, JSON.stringify(result));
      assert.doesNotMatch(JSON.stringify(result.refs ?? []), /Effect study/u);
      const saved = result.items.length ? await app.supports(result) : result;
      const { summary, copy, ris, report } = await app.exportAt(result, saved.rev);
      assert.deepEqual(summary.unresolved, [[1, 'reference_unconfirmed']], JSON.stringify(summary));
      assert.equal(summary.references, 0);
      for (const written of [copy, ris]) assert.doesNotMatch(written ?? '', /Effect study/u, written);
      if (copy) assert.match(copy, /\[DOI 10\.5555\/pdf\.1\]/u, copy);
      assert.equal(report.claims[0].reference, 'doi:10.5555/pdf.1', JSON.stringify(report.claims[0]));
    }
    // A record the user supplies confirms it.
    await writeFile(
      join(root, 'records.json'),
      JSON.stringify([
        {
          bib: {
            title: 'Effect study',
            authors: ['Kim J'],
            year: '2025',
            identifiers: [{ type: 'doi', value: '10.5555/pdf.1' }],
          },
        },
      ])
    );
    const confirmed = await app.run(text, { references: ['records.json'] });
    const { summary } = await app.exportAt(confirmed, confirmed.rev);
    assert.equal(summary.references, 1, JSON.stringify(summary));
  });
});

test('6: a changed neighbouring paragraph reopens the claim; distant edits do not', async () => {
  await using('neighbour', {}, async (app) => {
    const draft = (subjects: string, closing = 'The last paragraph.') =>
      'The subjects were ' +
      subjects +
      '.\n\nThe effect was small [PMID 99000001].\n\nMethods are described elsewhere.\n\n' +
      closing +
      '\n';
    await app.supports(await app.run(draft('adults')));
    const distant = await app.run(draft('adults', 'A different closing paragraph.'));
    assert.equal(distant.kept, 1, JSON.stringify(distant));
    const changed = await app.run(draft('children', 'A different closing paragraph.'));
    assert.equal(changed.kept, undefined, JSON.stringify(changed));
    assert.equal(changed.open, 1);
  });
});

test('7: an export stops when judgments or the output grant change while it runs', async () => {
  await using('race', {}, async (app, root) => {
    const result = await app.run('The effect was small [PMID 99000001].\n');
    const saved = await app.supports(result);
    let armed: null | (() => Promise<unknown>) = null;
    app.hooks.resolve = async () => {
      const action = armed;
      armed = null;
      await action?.();
      return answer('not_found');
    };
    armed = () =>
      app.save({ ...result, rev: saved.rev }, [{ c: 1, verdict: 'uncertain', reason: 'Changed meanwhile.' }]);
    await assert.rejects(exportRun(app.engine, { run: result.run, rev: saved.rev }), { code: 'stale_revision' });
    assert.deepEqual(await outputs(root), []);
    armed = async () => {
      for (const grant of app.engine.store.all<{ id: string }>("SELECT id FROM grants WHERE role='output'"))
        app.engine.localRevoke(grant.id);
    };
    const current = (await manage(app.engine, { action: 'status' })) as any;
    await assert.rejects(exportRun(app.engine, { run: result.run, rev: current.rev }));
    assert.deepEqual(await outputs(root), []);
  });
});

test('8: a quoted page that no longer reads the same stops the export', async () => {
  await using('pages', {}, async (app) => {
    const result = await app.run('The effect was small [PMID 99000001].\n');
    const saved = await app.supports(result);
    app.engine.store.run("UPDATE pages SET raw=replace(raw,'small','large')");
    await assert.rejects(exportRun(app.engine, { run: result.run, rev: saved.rev }), { code: 'evidence_changed' });
  });
});

test('9: an edited or forgotten bibliography is not used again', async () => {
  await using('imports', {}, async (app, root) => {
    const text = 'The effect was small [PMID 99000001].\n';
    const records = (title: string) => writeFile(join(root, 'records.json'), JSON.stringify([{ bib: bib(title, '99000001') }]));
    const first = await app.run(text);
    await records('Corrected effect study');
    await assert.rejects(exportRun(app.engine, { run: first.run, rev: first.rev }), { code: 'references_changed' });
    await assert.rejects(app.supports(first), /references_changed|run_expired/u);
    // The next review reads the file again, without being given its name.
    const second = await app.run(text, { references: undefined });
    const corrected = await app.exportAt(second, second.rev);
    assert.match(corrected.ris!, /Corrected effect study/u, corrected.ris);
    assert.equal(corrected.summary.references, 1, JSON.stringify(corrected.summary));
    await manage(app.engine, { action: 'forget', path: 'records.json' });
    await assert.rejects(exportRun(app.engine, { run: second.run, rev: second.rev }));
    const third = await app.run(text, { references: undefined });
    const { report, ris, copy } = await app.exportAt(third, third.rev);
    assert.doesNotMatch(JSON.stringify(report) + (ris ?? '') + (copy ?? ''), /Corrected effect study/u);
  });
});

test('10: an expired run takes no judgments', async () => {
  await using('expired', {}, async (app) => {
    const result = await app.run('The effect was small [PMID 99000001].\n');
    app.hooks.resolve = async () =>
      answer('ok', [
        {
          bib: { ...bib('Effect study', '99000001'), kind: 'article' },
          edition: 'unknown',
          events: [{ kind: 'retracted_by', related: { type: 'pmid', value: '99000009' }, detail: 'Retraction' }],
        },
      ]);
    await app.engine.resolveReference('99000001');
    await assert.rejects(app.supports(result), /publication_status_changed|run_expired/u);
  });
  const editions = [
    { bib: bib('Effect study', '99000001'), edition: 'published' },
    { bib: bib('Effect study preprint', '99000001'), edition: 'preprint' },
  ];
  await using('edition', { records: editions }, async (app) => {
    const result = await app.run('The effect was small [PMID 99000001].\n');
    const [, reason, , choices] = result.unresolved[0];
    assert.match(reason, /ambiguous_reference/u);
    await manage(app.engine, { action: 'identify', run: result.run, c: 1, value: choices[0][0] });
    await assert.rejects(
      app.save(result, [{ c: 1, verdict: 'uncertain', reason: 'Old run.' }]),
      /edition_selection_changed|pdf_link_changed/u
    );
  });
});

test('11: a failed publication recheck is reported, not the earlier success', async () => {
  await using('recheck', {}, async (app) => {
    app.hooks.resolve = async () =>
      answer('ok', [{ bib: { ...bib('Effect study', '99000001'), kind: 'article' }, edition: 'unknown', events: [] }]);
    const result = await app.run('The effect was small [PMID 99000001].\n');
    const first = await app.exportAt(result, result.rev);
    assert.equal(first.summary.publication_not_rechecked, undefined);
    app.hooks.resolve = async () => answer('temporary_failure');
    const second = await app.exportAt(result, result.rev);
    assert.deepEqual(second.summary.publication_not_rechecked, ['pmid:99000001'], JSON.stringify(second.summary));
    assert.equal(second.report.publication_checks[0].at_export, 'lookup_failed', JSON.stringify(second.report.publication_checks));
    assert.equal(second.report.publication_checks[0].status, 'checked');
  });
});

test('13: identifiers joined without a space are read separately', () => {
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
    ).markers.flatMap((marker) => marker.references.map((ref) => ref.value.toLowerCase()));
  assert.deepEqual(read('Claim [10.1234/a;10.2345/b].'), ['10.1234/a', '10.2345/b']);
  assert.deepEqual(read('Claim [DOI 10.5555/a.1;https://doi.org/10.5555/b.2].'), ['10.5555/a.1', '10.5555/b.2']);
  assert.deepEqual(read('Claim [10.5555/a.1,DOI:10.5555/b.2].'), ['10.5555/a.1', '10.5555/b.2']);
  // Punctuation that belongs to a DOI stays with it.
  assert.deepEqual(read('Claim [DOI 10.1000/x3.0.CO;2-2].'), ['10.1000/x3.0.co;2-2']);
});

test('14: a manuscript that cannot be renumbered still gets its copy', async () => {
  await using('copy', { papers: [], records: null }, async (app, root) => {
    const result = await app.run('A claim [DOI 10.5555/unknown].\n');
    const { summary, copy } = await app.exportAt(result, result.rev);
    assert.equal(summary.numbering, 'unchanged', JSON.stringify(summary));
    assert.equal(copy, await readFile(join(root, 'draft.md'), 'utf8'), JSON.stringify(summary));
  });
});

test('17: a wider search is saved, and an empty search is no proof of absence', async () => {
  const papers = [
    {
      file: 'effect.pdf',
      pages: ['Effect study', ['Kim J', '2025', 'PMID 99000001'], 3, [finding]] as Parameters<typeof pdf>,
    },
  ];
  await using('notfound', { papers }, async (app) => {
    const result = await app.run('The effect was large [PMID 99000001].\n');
    const absent = (rev: number, extra: object) =>
      app.save({ ...result, rev }, [{ c: 1, verdict: 'not_found', reason: 'No such result.', ...extra }]);
    const narrow = await absent(result.rev, { pages_read: '1' });
    const wide = await absent(narrow.rev, { pages_read: '1-3' });
    assert.equal(wide.saved, 1, JSON.stringify(wide));
    await assert.rejects(async () => evidence(app.engine, { run: result.run, items: [{ c: 1, q: ['   '] }] }), {
      code: 'invalid_query',
    });
    app.engine.store.run("UPDATE pages SET raw='', layout='empty_or_image'");
    const blind = (await evidence(app.engine, { run: result.run, items: [{ c: 1, q: ['large effect'] }] })) as any;
    await assert.rejects(absent(wide.rev, { search: blind.results[0].search, reason: 'Searched.' }), {
      code: 'search_required',
    });
  });
});

test('18: reading more pages does not turn abstract evidence into full text', async () => {
  const papers = [
    {
      file: 'effect.pdf',
      pages: [
        'Effect study',
        ['Kim J', '2025', 'PMID 99000001'],
        2,
        ['An overview line before the summary of this paper.', 'Abstract', finding],
      ] as Parameters<typeof pdf>,
    },
  ];
  await using('abstract', { papers }, async (app) => {
    const result = await app.run('The effect was small [PMID 99000001].\n');
    const read = (await evidence(app.engine, { run: result.run, items: [{ c: 1, page: 2 }] })) as any;
    const holding = read.results[0].p.find((passage: any[]) => passage[2].includes('effect was small'));
    assert.equal(holding?.[3], 'abstract', JSON.stringify(read.results[0].p));
    const saved = await app.save(result, [
      { c: 1, verdict: 'supports', reason: 'It matches.', passages: [holding[0]], pages_read: '1-2' },
    ]);
    const { report } = await app.exportAt(result, saved.rev);
    assert.equal(report.claims[0].coverage, 'abstract_only', JSON.stringify(report.claims[0]));
  });
});

test('19: a passage sent is exactly the passage stored, and reading on always advances', async () => {
  await using('spaces', {}, async (app) => {
    const gap = ' '.repeat(140);
    const sentence = 'The synthetic drug given to all of these adults did not improve their long term survival.';
    await app.run('The synthetic drug improved survival [PMID 99000001].\n');
    app.engine.store.run('UPDATE pages SET raw=? WHERE page=2', sentence.split(' ').join(gap) + '\n');
    const result = await app.run('The synthetic drug improved survival [PMID 99000001].\n');
    const words = (value: string) => value.replace(/\s+/gu, ' ').trim();
    const sent = result.items[0].p;
    for (const [id, , text] of sent) {
      if (!String(text).startsWith('same as'))
        assert.equal(text, words(app.engine.judgments.passage(id)!.quote), String(id));
    }
    assert.match(sent.map((passage: any[]) => passage[2]).join(' '), /did not improve their long term survival/u);
    let start: number | undefined;
    const seen: string[] = [];
    for (let turn = 0; turn < 12; turn++) {
      const reply = (await evidence(app.engine, {
        run: result.run,
        items: [{ c: 1, page: 2, ...(start !== undefined && { start }) }],
      })) as any;
      seen.push(...reply.results[0].p.map((passage: any[]) => passage[2]));
      const next = reply.results[0].next;
      if (next === undefined) break;
      assert(next > (start ?? 0), 'next ' + next + ' after ' + start);
      start = next;
    }
    assert.match(seen.join(' '), /survival\./u);
  });
});

test('20: the claim is the whole sentence, with the cited words marked', async () => {
  await using('claim', {}, async (app) => {
    const result = await app.run('The drug reduced risk [PMID 99000001] only in children.\n');
    assert.equal(result.items[0].claim, 'The drug reduced risk only in children.', JSON.stringify(result.items[0]));
    assert.equal(result.items[0].part, 'The drug reduced risk');
    const superscript = await app.run('Counts fell to 10² CFU per mL [PMID 99000001].\n');
    assert.match(superscript.items[0].claim, /10² CFU/u);
  });
  const text = 'First point. The drug reduced risk [PMID 99000001] only in children.';
  const [marker] = analyze(
    {
      format: 'md',
      outputFormat: 'md',
      hash: 'fixture',
      baselineHash: 'fixture',
      conversion: null,
      paragraphs: scanMarkdown(Buffer.from(text)),
    },
    () => false
  ).markers;
  const basis = marker!.basis[0] as { start?: number; end?: number };
  assert.equal(text.slice(basis.start, basis.end), 'The drug reduced risk [PMID 99000001] only in children.');
});

test('21: findings against the claim and about other people come with it', async () => {
  const papers = [
    {
      file: 'effect.pdf',
      pages: [
        'Effect study',
        ['Kim J', '2025', 'PMID 99000001'],
        2,
        [
          'Treatment reduced pain in adults.',
          'Treatment did not reduce pain in children.',
          'Treatment increased pain in adolescents.',
        ],
      ] as Parameters<typeof pdf>,
    },
  ];
  await using('contrary', { papers }, async (app) => {
    for (const claim of ['Treatment reduced pain [PMID 99000001].', '치료는 통증을 줄였다[PMID 99000001].']) {
      const result = await app.run(claim + '\n');
      const sent = result.items[0].p.map((passage: any[]) => passage[2]).join(' ');
      assert.match(sent, /did not reduce pain in children/u, claim + ' ' + sent);
      assert.match(sent, /increased pain in adolescents/u, claim + ' ' + sent);
    }
  });
});

test('25: a relayed note is stored or refused, never silently dropped', async () => {
  await using('relay', {}, async (app) => {
    const result = await app.run('The effect was small [PMID 99000001].\n');
    const relay = (message: string) => manage(app.engine, { action: 'relay', run: result.run, c: 1, message });
    const stored = () => app.engine.store.one<{ n: number }>('SELECT count(*) n FROM chat_notes')!.n;
    await assert.rejects(relay('x'.repeat(1550)), { code: 'invalid_value' });
    assert.equal(stored(), 0);
    await relay('y'.repeat(1500));
    await relay('y'.repeat(1500));
    assert.equal(stored(), 1);
  });
});

test('26: edition and publication flags are reported for open, unresolved and judged citations', async () => {
  const records = [
    {
      ...effect,
      events: [{ kind: 'corrected_by', related: { type: 'pmid', value: '99000008' }, detail: 'Erratum' }],
    },
    { bib: bib('Early version', '99000002'), edition: 'preprint' },
    { bib: bib('Both study', '99000003'), edition: 'published' },
    { bib: bib('Both study draft', '99000003'), edition: 'preprint' },
  ];
  await using('flags', { records }, async (app) => {
    const text =
      'The effect was small [PMID 99000001].\n\nEarly work [PMID 99000002].\n\nMixed work [PMID 99000003].\n';
    const result = await app.run(text);
    const unresolved = new Map(result.unresolved.map((row: any[]) => [row[0], row]));
    assert.match((unresolved.get(2) as any[])[1], /preprint/u, JSON.stringify(result.unresolved));
    assert.match(JSON.stringify((unresolved.get(3) as any[])[3]), /preprint/u, JSON.stringify(result.unresolved));
    await app.supports(result);
    const again = await app.run(text);
    assert.equal(again.kept, 1);
    assert.deepEqual(again.flagged, [[1, 'corrected_by']], JSON.stringify(again));
  });
});

test('27: the rules a first call needs are stated where the model reads them', async () => {
  const server = projectServer(assets);
  try {
    const tool = (name: string) => server.tools.find((item) => item.name === name)! as any;
    const catalog = JSON.stringify(server.tools);
    assert.equal(tool('evidence').annotations?.readOnlyHint, undefined);
    assert.equal(tool('evidence').inputSchema.properties.items.maxItems, 30);
    assert.equal(tool('record').inputSchema.properties.items.maxItems, 60);
    for (const rule of [/relative to project_dir/iu, /0-based/iu, /passage ids/iu, /latest rev/iu, /run or project_dir/iu])
      assert.match(catalog + server.instructions, rule);
    for (const call of ['review(', 'evidence(', 'record(', 'export('])
      assert(server.instructions.includes(call), server.instructions);
  } finally {
    await server.close();
  }
});

test('28: side effects need the user to ask, and manage is marked accordingly', async () => {
  const server = projectServer(assets);
  try {
    const manageTool = server.tools.find((item) => item.name === 'manage')! as any;
    assert.equal(manageTool.annotations.destructiveHint, true);
    assert.equal(manageTool.annotations.openWorldHint, true);
    assert.match(
      server.instructions,
      /only (?:when )?the user(?:'s own)? (?:request|asks)[^.]*search[^.]*download[^.]*cancel[^.]*service/iu
    );
  } finally {
    await server.close();
  }
});

test('29: no message or guide sends the user to check or edit by hand', async () => {
  const found: string[] = [];
  const banned = [
    /\bin Word\b/u,
    /\bin Hancom\b/u,
    /(?:Open|Inspect) the /u,
    /Check the (?:PDF|citation|bibliography|document|intended)/u,
    /(?:PDF|원문)[^.\n]{0,20}직접 (?:열어|확인)/u,
    /Word에서[^.\n]{0,40}(?:확인|열|여)/u,
    /직접 확인하세요|표기를 확인하세요/u,
  ];
  const files = [
    'src/documents/docx.ts',
    'src/documents/types.ts',
    'src/documents/documents.ts',
    'src/documents/markdown.ts',
    'src/documents/xml.ts',
    'src/indexing/extractor.ts',
    'README.md',
    'classroom/guide.js',
    'docs/practice-ko.md',
    'docs/install-ko.md',
  ];
  for (const file of files) {
    for (const line of (await readFile(file, 'utf8')).split('\n'))
      if (banned.some((pattern) => pattern.test(line))) found.push(file + ': ' + line.trim().slice(0, 120));
  }
  assert.deepEqual(found, []);
});

test('30: the benchmark checks the stored records, not the replies', async () => {
  await using('records', {}, async (app, root) => {
    const result = await app.run('The effect was small [PMID 99000001].\n');
    await app.supports(result);
    const script = pathToFileURL(resolve('scripts/token-benchmark.mjs')).href;
    const { verifyRecords } = await import(script);
    const expected = { 1: { status: 'supports', page: 2, quote: 'effect was small' } };
    const check = () => verifyRecords(root, expected);
    assert.equal((await check()).length, 1);
    const store = app.engine.store;
    store.run("UPDATE passages SET quote=quote||' and more'");
    await assert.rejects(async () => check(), /quote/u);
    store.run("UPDATE passages SET quote=substr(quote,1,length(quote)-9)");
    await check();
    await rm(join(root, 'library', 'effect.pdf'));
    await assert.rejects(async () => check(), /PDF/u);
  });
});
