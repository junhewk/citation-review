import assert from 'node:assert/strict';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { sha } from '../src/core/common.js';
import { exportRun, record, review } from '../src/core/review.js';
import type { SourceRecord, Reference } from '../src/providers/catalog.js';
import type { LiteratureSources } from '../src/providers/remote.js';
import { parseExchange } from '../src/providers/exchange.js';
import { parseFacts } from '../src/verification/audit.js';
import { folder, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
type Work = {
  pmid: string;
  doi: string;
  page: number;
  text: string;
  retracted_and_republished_in?: string;
  erratum?: string;
};
type Fixture = {
  network: string;
  works: Record<string, Work>;
  initial_files: string[];
  citations: { id: string; text: string; work: string }[];
  expected: {
    preview_numbers: number[];
    distinct_cited_works: number;
    issues: Record<string, string>;
    verified_physical_page: Record<string, number>;
  };
};

test('section 10 fixture: agent judgments, carried claims and editions on rerun, and safe export', async () => {
  await temporary('citation-review-eight-', async (temp) => {
    const fixture = JSON.parse(await readFile('fixtures/eight-markers-three-issues.json', 'utf8')) as Fixture;
    assert.equal(fixture.network, 'mock_only');
    const root = await folder(temp, 'library');
    await folder(temp, 'output');
    const manuscript = join(temp, 'working.md');
    const note = join(temp, 'ISO 3950.md');
    const records = new Map<string, SourceRecord>();
    const versionRecord = (name: string, work: Work): SourceRecord => ({
      bib: {
        title: 'Synthetic study ' + name,
        kind: 'article',
        authors: ['Kim J'],
        year: '2025',
        journal: 'Mock Journal',
        language: 'eng',
        volume: '1',
        pages: '1-9',
        identifiers: [
          { type: 'pmid', value: work.pmid },
          { type: 'doi', value: work.doi },
        ],
      },
      edition: name === 'E2' ? 'republished' : 'published',
      events: [],
      key: name,
    });
    const syntheticPdf = (name: string, work: Work) =>
      pdf(
        'Synthetic study ' + name,
        ['Kim J', '2025', 'Mock Journal, volume 1, pages 1-9', 'PMID ' + work.pmid, 'DOI ' + work.doi],
        work.page,
        work.text
      );
    const extra: Work = {
      pmid: '99000007',
      doi: '10.0000/mock.extra',
      page: 3,
      text: 'The index recorded 17 cases.',
    };
    for (const [name, work] of Object.entries({ ...fixture.works, Extra: extra })) {
      if (!work.pmid) continue;
      const record = versionRecord(name, work);
      if (work.retracted_and_republished_in)
        record.events.push({
          kind: 'retracted_and_republished_in',
          related: { type: 'pmid', value: fixture.works[work.retracted_and_republished_in].pmid },
          detail: 'Retracted and republished',
        });
      if (work.erratum)
        record.events.push({
          kind: 'corrected_by',
          related: { type: 'local', value: work.erratum },
          detail: 'Author affiliation only',
        });
      if (name === 'E2')
        record.events.push({
          kind: 'republished_from',
          related: { type: 'pmid', value: fixture.works.E.pmid },
          detail: 'Republished edition',
        });
      for (const ref of record.bib.identifiers) records.set(ref.value, record);
      if (fixture.initial_files.includes(name))
        await writeFile(join(root, name + '.pdf'), syntheticPdf(name, work));
    }
    const requests: Reference[] = [];
    const mock: LiteratureSources = {
      resolve: async (ref) => {
        requests.push(ref);
        return [
          {
            source: 'pubmed',
            status: records.has(ref.value) ? 'ok' : 'not_found',
            records: records.has(ref.value) ? [records.get(ref.value)!] : [],
            checked: 1,
          },
        ];
      },
      search: async () => {
        throw new Error('The fixture performs no external topic searches');
      },
      publicCopy: async () => ({ status: 'not_found' }),
    };
    const net = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error('Network disabled for section 10');
    };
    const engine = await Engine.open(assets, {
      home: join(temp, '.citation-review'),
      create: true,
      sources: mock,
      projectDir: temp,
    });
    try {
      await writeFile(note, '# ISO 3950\n\nyear: 2016\nkind: standard\nbibliography_only: true\n');
      let text = fixture.citations.map((item) => item.text).join('\n\n') + '\n';
      await writeFile(manuscript, text);
      const start = () =>
        review(engine, {
          manuscript: 'working.md',
          pdf_dir: 'library',
          references: ['ISO 3950.md'],
          style: 'jos',
        }) as Promise<any>;
      const first = await start();
      assert.equal(first.total, 8, JSON.stringify(first));
      // c4 is a standard listed from its note: it needs no judgment and is not unresolved.
      assert.deepEqual(
        first.items.map((item: any) => item.c),
        [1, 2, 3, 6, 7, 8]
      );
      assert.deepEqual(
        first.unresolved.map((item: unknown[]) => item.slice(0, 2)),
        [[5, 'full_text_missing']]
      );
      assert.equal(first.items.find((item: any) => item.c === 7).note, 'retracted_version');
      const judge = (run: any, c: number, work: Work, verdict = 'supports', more: object = {}) =>
        record(engine, {
          run: run.run,
          rev: run.rev,
          items: [
            { c, verdict: verdict as 'supports', reason: 'Synthetic judgment', quotes: [{ page: work.page, quote: work.text }], ...more },
          ],
        });
      const saved = await record(engine, {
        run: first.run,
        rev: first.rev,
        items: [1, 2, 3, 6, 7, 8].map((c) => {
          const work = fixture.works[fixture.citations[c - 1]!.work]!;
          return {
            c,
            verdict: c === 3 ? ('partial' as const) : ('supports' as const),
            issues: c === 3 ? ['causal_overstatement' as const] : undefined,
            reason: 'Synthetic judgment',
            quotes: [{ page: work.page, quote: work.text }],
          };
        }),
      });
      assert.equal(saved.saved, 6);
      assert.equal(saved.unverified, undefined);
      const firstAudit = engine.store.one<{ audit_id: string }>(
        'SELECT audit_id FROM snapshots WHERE run=?',
        first.run
      )!.audit_id;
      const facts = (auditId: string) => engine.audits.citations(auditId).map(parseFacts);
      assert.equal(new Set(engine.audits.citations(firstAudit).map((row) => row.version_id)).size, 6);
      assert.equal(facts(firstAudit)[4]!.issue, fixture.expected.issues.c5);
      assert.equal(facts(firstAudit)[6]!.issue, fixture.expected.issues.c7);
      const judgmentOf = (auditId: string, c: number) =>
        engine.judgments.latest(engine.audits.citations(auditId)[c - 1]!.id);
      assert.equal(judgmentOf(firstAudit, 3)!.issues, JSON.stringify([fixture.expected.issues.c3]));
      assert.equal(judgmentOf(firstAudit, 6)!.spans[0]!.page, fixture.expected.verified_physical_page.c6);

      const exported = (await exportRun(engine, { run: first.run, rev: saved.rev })) as any;
      assert.equal(exported.numbering, 'renumbered', JSON.stringify(exported));
      assert.deepEqual(exported.unresolved, [[7, 'retracted_version']]);
      const markers = async (result: any) => {
        const file = result.files.find((value: string) => value.endsWith('.md'));
        const copy = await readFile(join(temp, file), 'utf8');
        return copy
          .split('\n')
          .filter((line) => /[가-힣]/u.test(line) && !line.startsWith('['))
          .map((line) => line.match(/\[[^\]]+\]\s*$/u)?.[0]);
      };
      // Settled citations are numbered in order; the retracted one stays as written.
      assert.deepEqual(await markers(exported), ['[1]', '[2]', '[1]', '[3]', '[4]', '[5]', '[PMID 99000005]', '[2]']);
      assert.equal(sha(await readFile(manuscript)), sha(text), 'the original is untouched');

      const corrected = fixture.citations.map((item) => ({ ...item }));
      corrected[2].text = '연구에서 A와 B의 연관성이 관찰되었다. [DOI ' + fixture.works.A.doi + ']';
      text = corrected.map((item) => item.text).join('\n\n') + '\n';
      await writeFile(manuscript, text);
      const second = await start();
      assert.equal(second.kept, 5, JSON.stringify(second));
      assert.deepEqual(
        second.items.map((item: any) => item.c),
        [3]
      );
      await judge(second, 3, fixture.works.A);

      await writeFile(join(root, 'C.pdf'), syntheticPdf('C', fixture.works.C));
      const third = await start();
      assert.deepEqual(
        third.items.map((item: any) => item.c),
        [5]
      );
      assert.equal(third.unresolved, undefined);
      await judge(third, 5, fixture.works.C);

      corrected[6].text = '재출판본의 추정치는 1.1이었다. [PMID ' + fixture.works.E2.pmid + ']';
      text = corrected.map((item) => item.text).join('\n\n') + '\n';
      await writeFile(manuscript, text);
      const fourth = await start();
      // Sentence 8 opens the paragraph after the changed one, so it is judged again as well.
      assert.deepEqual(
        fourth.items.map((item: any) => item.c),
        [7, 8]
      );
      // The republished edition carries its correction notice.
      assert.ok(fourth.refs[0][2].includes('corrected_by'), JSON.stringify(fourth.refs));
      const seventh = await judge(fourth, 7, fixture.works.E2);
      const done = await judge({ run: fourth.run, rev: seventh.rev }, 8, fixture.works.B);
      assert.equal(done.open, 0);
      const final = (await exportRun(engine, { run: fourth.run, rev: done.rev, formats: ['manuscript', 'ris', 'bib'] })) as any;
      assert.equal(final.unresolved, undefined, JSON.stringify(final));
      assert.equal(sha(await readFile(manuscript)), sha(text));
      const ris = final.files.find((file: string) => file.endsWith('.ris'));
      const recordsOut = parseExchange(await readFile(join(temp, ris), 'utf8'), 'ris').records;
      assert.deepEqual(
        recordsOut.map((item) => item.bib.identifiers.find((ref) => ref.type === 'pmid')?.value ?? 'ISO'),
        ['A', 'B', 'ISO', 'C', 'D', 'E2'].map((name) => fixture.works[name].pmid ?? 'ISO')
      );
      const project = engine.audits.audit(firstAudit).project_id;
      assert.equal(engine.audits.history(project, 0, 20).audits.length, 4);
      assert.equal(facts(firstAudit)[6]!.issue, 'retracted_version');

      const parked = join(temp, 'offline-a.pdf');
      await rename(join(root, 'A.pdf'), parked);
      await assert.rejects(exportRun(engine, { run: fourth.run, rev: done.rev }), { code: 'pdf_unavailable' });
      await rename(parked, join(root, 'A.pdf'));
      // The same request returns the files already written.
      assert.deepEqual(await exportRun(engine, { run: fourth.run, rev: done.rev, formats: ['manuscript', 'ris', 'bib'] }), final);

      await writeFile(join(root, 'Extra.pdf'), syntheticPdf('Extra', extra));
      text = '색인에는 17건의 사건이 기록되었다. [PMID ' + extra.pmid + ']\n\n' + text;
      await writeFile(manuscript, text);
      const fifth = await start();
      // The new paragraph, and the sentence that now follows it.
      assert.equal(fifth.kept, 6, JSON.stringify(fifth));
      assert.deepEqual(
        fifth.items.map((item: any) => item.c),
        [1, 2]
      );
      const added = await judge(fifth, 1, extra);
      const appended = await judge({ run: fifth.run, rev: added.rev }, 2, fixture.works.A);
      const last = (await exportRun(engine, { run: fifth.run, rev: appended.rev })) as any;
      assert.deepEqual(await markers(last), ['[1]', '[2]', '[3]', '[2]', '[4]', '[5]', '[6]', '[7]', '[3]']);
      assert.ok(requests.some((ref) => ref.value === fixture.works.C.pmid));
    } finally {
      globalThis.fetch = net;
      await engine.close();
    }
  });
});
