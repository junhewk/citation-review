import assert from 'node:assert/strict';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { sha } from '../src/core/common.js';
import type { SourceRecord, Reference } from '../src/providers/catalog.js';
import type { LiteratureSources } from '../src/providers/remote.js';
import { parseExchange } from '../src/providers/exchange.js';
import type { Assessment, ReviewInput } from '../src/verification/audit.js';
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
    can_export_as_approved: boolean;
  };
};

test('section 10 fixture, mocked assessments, claims and editions on rerun, and verified export', async () => {
  await temporary('med-ref-eight-', async (temp) => {
    const fixture = JSON.parse(await readFile('fixtures/eight-markers-three-issues.json', 'utf8')) as Fixture;
    assert.equal(fixture.network, 'mock_only');
    const root = await folder(temp, '합성 Library');
    const destination = await folder(temp, 'output');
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
    const engine = await Engine.open(assets, { home: join(temp, 'db'), create: true, sources: mock });
    try {
      engine.localPolicy({ externalMetadata: true, publicFullText: true, modelEvidence: true });
      await writeFile(note, '# ISO 3950\n\nyear: 2016\nkind: standard\nbibliography_only: true\n');
      await engine.importReferences(await engine.localGrant('note', note));
      const outputId = await engine.localGrant('output', destination);
      const rootInfo = engine.index.register(await engine.localGrant('library', root));
      const indexed = await engine.jobs.wait(rootInfo.job_id);
      assert.equal(indexed.state, 'complete', indexed.error ?? '');
      assert.equal(JSON.parse(indexed.summary).extracted, 5);
      const manuscriptGrant = await writeFile(
        manuscript,
        fixture.citations.map((item) => item.text).join('\n\n') + '\n'
      ).then(() => engine.localGrant('manuscript', manuscript));
      const original = await readFile(manuscript);
      const style = await engine.prepareStyle({ preset: 'journal_of_oral_science_2026_06' });
      const scanned = await engine.scanManuscript(manuscriptGrant);
      const audit = async (projectId: string) => {
        const started = engine.audits.start(projectId, {
          styleId: style.style_id,
          external: true,
          publicFullText: true,
        });
        const job = await engine.jobs.wait(started.job_id);
        assert.equal(job.state, 'complete', job.error ?? '');
        return started.audit_id;
      };
      const first = await audit(scanned.project_id);
      const report = (auditId: string) => engine.audits.view(auditId, 0, 30, true);
      const assess = (
        citationId: string,
        work: Work,
        status: Assessment['status'] = 'supports',
        issue?: Assessment['issue']
      ) =>
        engine.audits.propose(citationId, {
          reason: 'Synthetic assessment queued by the test',
          status,
          issue,
          evidence: [{ quote: work.text, page: work.page, section: 'results' }],
        });
      const initial = report(first);
      assert.deepEqual(initial.preview_numbers, fixture.expected.preview_numbers);
      assert.equal(initial.distinct_cited_works, fixture.expected.distinct_cited_works);
      for (const [i, citation] of fixture.citations.entries()) {
        const work = fixture.works[citation.work];
        if (i === 2) assess(initial.checks[i].citation_id, work, 'partial', 'causal_overstatement');
        else if (work.page && initial.checks[i].availability === 'full_text')
          assess(initial.checks[i].citation_id, work);
      }
      const checked = report(first);
      const issues = Object.fromEntries(
        checked.checks.filter((row) => row.issue).map((row) => ['c' + row.position, row.issue])
      );
      assert.deepEqual(issues, fixture.expected.issues);
      assert.equal(checked.checks[5].assessment?.quotes[0].page, fixture.expected.verified_physical_page.c6);
      assert.ok(
        checked.checks[6].relation_graph?.some((node) =>
          node.events.some((event) => event.kind === 'corrected_by')
        )
      );
      assert.equal((await engine.reviewStatus(first)).approved, fixture.expected.can_export_as_approved);
      await assert.rejects(engine.export(first, outputId, 'manuscript', ['ris']), {
        code: 'human_approval_required',
      });
      const c1: ReviewInput = { citationId: checked.checks[0].citation_id, action: 'approve', reason: '' };
      await engine.audits.review(
        first,
        engine.audits.fingerprint(first),
        'Synthetic reviewer',
        [c1],
        false,
        false
      );
      const corrected = fixture.citations.map((item) => ({ ...item }));
      corrected[2].text = '연구에서 A와 B의 연관성이 관찰되었다. [DOI ' + fixture.works.A.doi + ']';
      await writeFile(manuscript, corrected.map((item) => item.text).join('\n\n') + '\n');
      await engine.scanManuscript(manuscriptGrant, scanned.project_id);
      const second = await audit(scanned.project_id);
      const rerun = report(second);
      assert.equal(rerun.checks[0].decision?.carried, true);
      assert.equal(rerun.checks[2].recheck, 'changed');
      assert.equal(rerun.checks[2].assessment, null);
      assess(rerun.checks[2].citation_id, fixture.works.A);
      await writeFile(join(root, 'C.pdf'), syntheticPdf('C', fixture.works.C));
      const added = await engine.jobs.wait(engine.index.refresh(rootInfo.root_id));
      assert.equal(JSON.parse(added.summary).extracted, 1);
      const third = await audit(scanned.project_id);
      const acquired = report(third);
      assert.equal(acquired.checks[4].availability, 'full_text');
      assert.equal(acquired.checks[4].last_page, 5);
      assert.equal(acquired.checks[6].issue, 'retracted_version');
      assess(acquired.checks[4].citation_id, fixture.works.C);
      corrected[6].text = '재출판본의 추정치는 1.1이었다. [PMID ' + fixture.works.E2.pmid + ']';
      const current = corrected.map((item) => item.text).join('\n\n') + '\n';
      await writeFile(manuscript, current);
      await engine.scanManuscript(manuscriptGrant, scanned.project_id);
      const fourth = await audit(scanned.project_id);
      const final = report(fourth);
      assert.notEqual(final.checks[6].version_id, checked.checks[6].version_id);
      assert.ok(final.checks[6].publication_events.includes('corrected_by'));
      assess(final.checks[6].citation_id, fixture.works.E2);
      const decisions = report(fourth)
        .checks.filter((row) => !row.decision)
        .map((row) => ({ citationId: row.citation_id, action: 'approve' as const, reason: '' }));
      await engine.audits.review(
        fourth,
        engine.audits.fingerprint(fourth),
        'Synthetic reviewer',
        decisions,
        true,
        true
      );
      assert.equal((await engine.reviewStatus(fourth)).approved, true);
      const exported = await engine.export(fourth, outputId, 'manuscript', ['ris', 'bib']);
      assert.equal(exported.state, 'exported');
      assert.equal(sha(await readFile(manuscript)), sha(current));
      assert.notEqual(sha(original), sha(current));
      const ris = exported.files.find((file) => file.format === 'ris')!;
      const recordsOut = parseExchange(await readFile(join(destination, ris.file), 'utf8'), 'ris').records;
      assert.deepEqual(
        recordsOut.map((item) => item.bib.identifiers.find((ref) => ref.type === 'pmid')?.value ?? 'ISO'),
        ['A', 'B', 'ISO', 'C', 'D', 'E2'].map((name) => fixture.works[name].pmid ?? 'ISO')
      );
      assert.equal(engine.audits.history(scanned.project_id, 0, 20).audits.length, 4);
      assert.equal(engine.audits.view(first, 0, 30, true).checks[6].issue, 'retracted_version');
      const parked = join(temp, 'offline-a.pdf');
      await rename(join(root, 'A.pdf'), parked);
      assert.equal((await engine.reviewStatus(fourth)).approval_preserved, true);
      await assert.rejects(engine.export(fourth, outputId, 'references', ['ris']), {
        code: 'pdf_unavailable',
      });
      await rename(parked, join(root, 'A.pdf'));
      assert.equal((await engine.reviewStatus(fourth)).approved, true);
      await writeFile(join(root, 'Extra.pdf'), syntheticPdf('Extra', extra));
      await writeFile(
        manuscript,
        '색인에는 17건의 사건이 기록되었다. [PMID ' + extra.pmid + ']\n\n' + current
      );
      await engine.scanManuscript(manuscriptGrant, scanned.project_id);
      const fifth = await audit(scanned.project_id);
      const appended = report(fifth);
      assert.deepEqual(appended.preview_numbers, [1, 2, 3, 2, 4, 5, 6, 7, 3]);
      assert.equal(appended.checks[0].recheck, 'new');
      assert.ok(appended.checks.slice(1).every((row) => row.recheck === 'retained'));
      assert.ok(requests.some((ref) => ref.value === fixture.works.C.pmid));
    } finally {
      globalThis.fetch = net;
      await engine.close();
    }
  });
});
