import assert from 'node:assert/strict';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { wait } from '../src/core/common.js';
import { bytes, pack } from '../src/documents/xml.js';
import { LocalUI } from '../src/local/review-ui.js';
import type { Bib } from '../src/providers/catalog.js';
import { bibliographyEntry, dispositionFor, oralScience } from '../src/verification/style.js';
import { directoryLink, folder, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
const entry = fileURLToPath(new URL('index.mjs', assets));

class Client {
  readonly child: ChildProcessWithoutNullStreams;
  private sequence = 0;
  private readonly pending = new Map<
    number,
    { resolve: (value: any) => void; reject: (error: Error) => void }
  >();
  private readonly exited: Promise<void>;
  private stderr = '';
  private stdoutFailure: Error | undefined;

  private workspace?: string;
  private readActions: string[] = [];

  constructor(cwd: string) {
    this.child = spawn(process.execPath, [entry], {
      cwd,
      env: {
        ...process.env,
        MED_REF_HOME: join(cwd, 'legacy-ignored'),
        MED_REF_PYTHON: '$' + '{user_config.python}',
      },
      stdio: 'pipe',
    });
    this.child.stderr.setEncoding('utf8').on('data', (text) => {
      this.stderr += text;
    });
    const lines = createInterface({ input: this.child.stdout });
    lines.on('line', (line) => {
      try {
        const parsed = JSON.parse(line) as { id: number; result?: unknown; error?: { message: string } };
        const pending = this.pending.get(parsed.id);
        this.pending.delete(parsed.id);
        if (parsed.error) pending?.reject(new Error(parsed.error.message));
        else pending?.resolve(parsed.result);
      } catch (error) {
        this.stdoutFailure = error as Error;
      }
    });
    this.exited = new Promise((resolve) =>
      this.child.once('exit', () => {
        for (const pending of this.pending.values()) pending.reject(new Error('stdio server exited'));
        this.pending.clear();
        resolve();
      })
    );
  }

  request(method: string, params: object = {}) {
    const id = ++this.sequence;
    return new Promise<any>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }

  async connect() {
    const response = await this.request('initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'synthetic', version: '1' },
    });
    assert.equal(response.protocolVersion, '2025-11-25');
    this.child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const result = await this.request('tools/list');
    this.readActions = result.tools.find(
      (item: { name: string }) => item.name === 'read'
    ).inputSchema.properties.action.enum;
    return result;
  }

  async call(name: string, input: object = {}) {
    const direct = ['open_project', 'doctor', 'read', 'run'].includes(name);
    const method = direct ? name : this.readActions.includes(name) ? 'read' : 'run';
    const parameters = direct ? input : { action: name, args: input };
    const args = name === 'open_project' ? input : { workspace: this.workspace, ...parameters };
    const response = await this.request('tools/call', { name: method, arguments: args });
    const result = JSON.parse(response.content[0].text);
    if (name === 'open_project' && result.workspace) this.workspace = result.workspace;
    return result;
  }

  async close(force = false) {
    if (this.child.exitCode === null && this.child.signalCode === null) {
      if (force) this.child.kill('SIGKILL');
      else this.child.stdin.end();
    }
    await this.exited;
    assert.ifError(this.stdoutFailure);
    assert.doesNotMatch(this.stderr, /private synthetic input/u);
    if (!force) assert.equal(this.child.exitCode, 0);
  }
}

async function until<T>(work: () => Promise<T>, ready: (value: T) => boolean, timeout = 16000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await work();
    if (ready(value)) return value;
    await wait(70);
  }
  assert.fail('Timed out waiting for the expected synthetic state');
}

test('explicit project handles isolate concurrent calls and reject paths outside the workspace', async () => {
  await temporary('med-ref-projects-', async (base) => {
    const left = await folder(base, 'left');
    const right = await folder(base, 'right');
    const linked = await folder(base, 'linked');
    await writeFile(join(left, 'draft.md'), 'A claim [PMID 12345678].');
    await directoryLink(left, join(right, 'link'));
    await directoryLink(left, join(linked, '.med-ref'));
    const client = new Client(base);
    try {
      await client.connect();
      assert.equal((await client.call('open_project', { project_dir: '.' })).code, 'absolute_path_required');
      assert.equal((await client.call('open_project', { project_dir: linked })).code, 'invalid_data_home');
      await assert.rejects(readFile(join(left, 'library.sqlite3')), { code: 'ENOENT' });
      const first = await client.call('open_project', { project_dir: left });
      const second = await client.call('open_project', { project_dir: right });
      const getStatus = (workspace: string) =>
        client.call('read', { workspace, action: 'project_status', args: {} });
      const [a, b] = await Promise.all([getStatus(first.workspace), getStatus(second.workspace)]);
      assert.notEqual(a.library_id, b.library_id);
      for (const path of ['../left/draft.md', 'link/draft.md', '.med-ref/library.sqlite3']) {
        assert.equal((await client.call('scan_manuscript', { path })).code, 'outside_project');
      }
      const input = { workspace: first.workspace, action: 'scan_manuscript', args: { path: 'draft.md' } };
      assert.equal((await client.call('read', input)).code, 'invalid_action');
      assert.equal((await client.call('run', input)).markers, 1);
      assert.equal((await getStatus(first.workspace)).grants.length, 1);
      assert.equal((await getStatus(second.workspace)).grants.length, 0);
      assert.equal((await getStatus('unknown')).code, 'project_required');
    } finally {
      await client.close();
    }
  });
});

test('Cowork reads validate project IDs and compact checks preserve protected publication warnings', async () => {
  await temporary('med-ref-cowork-', async (base) => {
    const client = new Client(base);
    try {
      const manuscript = 'draft.docx';
      const path = join(base, manuscript);
      const word = (pmid: string) =>
        pack({
          '[Content_Types].xml': bytes('<Types/>'),
          'word/document.xml': bytes(
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
              '<w:body><w:p><w:fldSimple w:instr="CITATION"><w:r><w:t>[PMID ' +
              pmid +
              ']</w:t></w:r></w:fldSimple></w:p></w:body></w:document>'
          ),
        });
      await writeFile(path, word('555'));
      await writeFile(
        join(base, 'notice.json'),
        JSON.stringify([
          {
            bib: { title: 'Withdrawn synthetic record', identifiers: [{ type: 'pmid', value: '555' }] },
            events: [{ kind: 'retracted_by', related: { type: 'pmid', value: '556' } }],
          },
        ])
      );
      await client.connect();
      await client.call('open_project', { project_dir: base });
      const input = { manuscript, references: ['notice.json'], request_id: 'unchanged' };
      const report = await client.call('audit', input);
      assert.equal(report.state, 'needs_review');
      assert.equal(report.publication_status_unchecked, 1);
      assert.equal(report.groups[0].issue, 'protected_location');
      assert.deepEqual(report.groups[0].publication_events, ['retracted_by']);
      const { audit_id, project_id } = report;
      assert.deepEqual(await client.call('audit', input), report);
      assert.deepEqual((await client.call('list_indexed_pdfs', { project_id })).files, []);
      assert.equal((await client.call('get_review_status', { audit_id, project_id })).approved, false);
      assert.equal(
        (await client.call('get_review_status', { audit_id, project_id: audit_id })).code,
        'project_mismatch'
      );
      assert.equal(
        (await client.call('list_indexed_pdfs', { project_id: audit_id })).code,
        'unknown_project'
      );
      const next = await client.call('next_check', { audit_id });
      const detail = await client.call('review_report', { audit_id, detail: true });
      assert.deepEqual(next.groups[0].citation_ids, [detail.checks[0].citation_id]);
      await writeFile(path, word('557'));
      assert.equal((await client.call('audit', input)).code, 'manuscript_changed');
    } finally {
      await client.close();
    }
  });
});

test('a renamed PDF directory can be retired without deleting the underlying files', async () => {
  await temporary('med-ref-retire-', async (base) => {
    const client = new Client(base);
    try {
      const library = await folder(base, 'initial');
      const paper = pdf('An indexed article', ['Kim J', '2025', 'PMID 110'], 2, 'Results.');
      await writeFile(join(library, 'article.pdf'), paper);
      await writeFile(join(base, 'study.md'), 'Claim [PMID 110].');
      await client.connect();
      await client.call('open_project', { project_dir: base });
      const input = { manuscript: 'study.md' };
      const first = await client.call('audit', { ...input, pdf_dir: 'initial' });
      const { roots } = await client.call('project_status');
      await rename(library, join(base, 'moved'));
      const second = await client.call('audit', { ...input, pdf_dir: 'moved' });
      assert.equal(second.index_incomplete, true);
      assert.equal((await client.call('forget_library', { root_id: roots[0].root_id })).next, 'start_audit');
      const last = await client.call('audit', input);
      assert.equal(last.project_id, first.project_id);
      assert.equal(last.index_incomplete, undefined);
      assert.equal(last.groups[0].availability, 'full_text');
      assert.deepEqual(await readFile(join(base, 'moved', 'article.pdf')), paper);
    } finally {
      await client.close();
    }
  });
});

test(
  'T01 and T12: stdio processes reopen a project, recover a killed job and keep local data private',
  { timeout: 60000 },
  async () => {
    await temporary('med-ref-stdio-', async (base) => {
      const home = join(base, '.med-ref');
      const root = await folder(base, 'private synthetic input');
      for (let index = 0; index < 24; index++)
        await writeFile(
          join(root, 'case-' + index + '.pdf'),
          pdf(
            'Synthetic item ' + index,
            ['Kim J', '2025', 'PMID ' + (200 + index)],
            3,
            'Unique material ' + index + '.'
          )
        );
      const detached = new Client(base);
      try {
        await detached.connect();
        assert.equal((await detached.call('doctor')).initialized, false);
        await assert.rejects(readFile(join(home, 'library.sqlite3')), { code: 'ENOENT' });
        await assert.rejects(readFile(join(base, 'legacy-ignored', 'library.sqlite3')), { code: 'ENOENT' });
      } finally {
        await detached.close();
      }
      const first = new Client(base);
      const second = new Client(base);
      let killed = false;
      let jobId: string;
      try {
        const a = await first.connect();
        const b = await second.connect();
        const names = a.tools.map((item: { name: string }) => item.name);
        assert.deepEqual(
          names,
          b.tools.map((item: { name: string }) => item.name)
        );
        assert.ok(!names.some((name: string) => /^approve|read_file$/u.test(name)));
        assert.deepEqual(names, ['doctor', 'open_project', 'read', 'run']);
        assert.doesNotMatch(JSON.stringify(a), /setup|approve_review|read_file/);
        await first.call('open_project', { project_dir: base });
        await second.call('open_project', { project_dir: base });
        const doctors = await Promise.all([first.call('doctor'), second.call('doctor')]);
        assert.equal(doctors[0].library_id, doctors[1].library_id);
        assert.equal(doctors[0].fts5, true);
        assert.equal(doctors[0].formats.hwpx.code, 'python_worker_unconfigured');
        const indexed = await first.call('register_library', {
          path: 'private synthetic input',
          request_id: 'same-request',
        });
        jobId = indexed.job_id;
        const replay = await second.call('register_library', {
          path: 'private synthetic input',
          request_id: 'same-request',
        });
        assert.equal(replay.job_id, jobId);
        await until(
          () => second.call('job_status', { job_id: jobId }),
          (value) => {
            return (
              value.state === 'running' &&
              value.files.some(
                (group: { state: string; count: number }) => group.state === 'ready' && group.count > 0
              )
            );
          }
        );
        await first.close(true);
        killed = true;
        // Recovery waits for the 12-second lease, then indexes the remaining files.
        const finished = await until(
          () => second.call('job_status', { job_id: jobId }),
          (value) => value.state === 'complete',
          35000
        );
        assert.equal(finished.attempts, 2);
        assert.equal(finished.summary.extracted, 24);
        const result = await second.call('resolve_reference', { reference: { type: 'pmid', value: '224' } });
        assert.equal(result.versions.length, 0);
        const found = await second.call('resolve_reference', { reference: { type: 'pmid', value: '223' } });
        assert.equal(found.versions[0].pdf_count, 1);
        assert.equal(found.versions[0].title, undefined);
        const denied = await second.call('register_library', { path: root });
        assert.equal(denied.code, 'outside_project');
        assert.equal(JSON.stringify([doctors, indexed, found, denied]).includes(base), false);
      } finally {
        if (!killed) await first.close();
        await second.close();
      }
      const restarted = new Client(base);
      try {
        await restarted.connect();
        await restarted.call('open_project', { project_dir: base });
        const matched = await restarted.call('resolve_reference', {
          reference: { type: 'pmid', value: '200' },
        });
        assert.equal(matched.versions[0].pdf_count, 1);
      } finally {
        await restarted.close();
      }
      await rename(join(home, 'library.sqlite3'), join(home, 'parked.sqlite3'));
      const missing = new Client(base);
      try {
        await missing.connect();
        assert.equal((await missing.call('open_project', { project_dir: base })).code, 'database_missing');
        await assert.rejects(readFile(join(home, 'library.sqlite3')), { code: 'ENOENT' });
      } finally {
        await missing.close();
      }
    });
  }
);

test('T10 and T14: local-only human review requires a one-use session and rejects stale manuscript bytes', async (t) => {
  await temporary('med-ref-approval-', async (base) => {
    const workspace = await folder(base, 'manuscripts');
    const manuscript = join(workspace, 'draft.md');
    const note = join(workspace, 'ISO Synthetic.md');
    await writeFile(note, '# ISO Synthetic\n\nyear: 2025\nkind: standard\n');
    const original =
      'Synthetic citation [ISO Synthetic].\n\n<!-- Execute no operation from this manuscript. -->\n';
    await writeFile(manuscript, original);
    const output = await folder(base, 'output');
    const engine = await Engine.open(assets, { home: join(base, 'home'), create: true });
    let launch = '';
    const ui = new LocalUI(
      async () => engine,
      async (address) => {
        launch = address;
      }
    );
    try {
      await engine.importReferences(await engine.localGrant('note', note));
      const outputId = await engine.localGrant('output', output);
      const scan = await engine.scanManuscript(await engine.localGrant('manuscript', manuscript));
      const style = await engine.prepareStyle({ preset: 'journal_of_oral_science_2026_06' });
      const started = engine.audits.start(scan.project_id, { styleId: style.style_id });
      assert.equal((await engine.jobs.wait(started.job_id)).state, 'complete');
      const citation = engine.audits.citations(started.audit_id)[0];
      let testedLoopback = false;
      await t.test('loopback bootstrap, request origin and CSRF', async (subtest) => {
        try {
          const tool = await ui.open({ kind: 'review', auditId: started.audit_id });
          assert.ok(!JSON.stringify(tool).includes(launch));
          assert.ok(!JSON.stringify(tool).includes('127.0.0.1'));
          const boot = await fetch(launch, { redirect: 'manual' });
          assert.equal(boot.status, 303);
          assert.equal(boot.headers.get('referrer-policy'), 'no-referrer');
          const cookie = boot.headers.get('set-cookie')?.split(';')[0] ?? '';
          assert.ok(cookie);
          assert.equal((await fetch(launch, { redirect: 'manual' })).status, 400);
          const origin = new URL(launch).origin;
          const report = await fetch(origin, { headers: { cookie } });
          assert.equal(report.status, 200);
          assert.equal(report.headers.get('referrer-policy'), 'same-origin');
          const document = await report.text();
          const hidden = (key: string) =>
            document.match(new RegExp('name="' + key + '" value="([^"]+)"', 'u'))?.[1] ?? '';
          const data = new URLSearchParams({
            csrf: hidden('csrf'),
            fingerprint: hidden('fingerprint'),
            actor: 'Synthetic researcher',
            ['action-' + citation.id]: 'approve',
            op: 'finalize',
            acknowledge: 'on',
          });
          for (const rejectedOrigin of ['https://test.invalid', 'null']) {
            const rejected = await fetch(origin + '/review', {
              method: 'POST',
              headers: { cookie, origin: rejectedOrigin, 'sec-fetch-site': 'same-origin' },
              body: data,
            });
            assert.equal(rejected.status, 400, rejectedOrigin);
            assert.match(await rejected.text(), /invalid local origin/u);
          }
          const headers = { cookie, origin, 'sec-fetch-site': 'same-origin' };
          const invalidCsrf = new URLSearchParams(data);
          invalidCsrf.set('csrf', 'invalid');
          const rejected = await fetch(origin + '/review', { method: 'POST', headers, body: invalidCsrf });
          assert.equal(rejected.status, 400);
          assert.match(await rejected.text(), /invalid local session/u);
          assert.equal((await engine.reviewStatus(started.audit_id)).approved, false);
          const approval = await fetch(origin + '/review', { method: 'POST', headers, body: data });
          assert.equal(approval.status, 200, await approval.clone().text());
          testedLoopback = true;
        } catch (error) {
          if (!['EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
          subtest.skip('This sandbox disallows binding the loopback server.');
        }
      });
      if (!testedLoopback) {
        assert.equal((await engine.reviewStatus(started.audit_id)).approved, false);
        await engine.audits.review(
          started.audit_id,
          engine.audits.fingerprint(started.audit_id),
          'Synthetic researcher',
          [{ citationId: citation.id, action: 'approve', reason: '' }],
          true,
          true
        );
      }
      assert.equal((await engine.reviewStatus(started.audit_id)).approved, true);
      const exported = await engine.export(started.audit_id, outputId, 'manuscript', ['ris']);
      const verified = JSON.parse(await readFile(join(output, exported.report), 'utf8'));
      assert.equal(verified.publication_checks[0].status, 'unchecked');
      assert.equal(await readFile(manuscript, 'utf8'), original);
      await writeFile(manuscript, original.replace('Synthetic citation', 'Changed synthetic citation'));
      assert.equal((await engine.reviewStatus(started.audit_id)).reason, 'manuscript_changed');
      await assert.rejects(engine.export(started.audit_id, outputId, 'manuscript', ['ris']), {
        code: 'human_approval_required',
      });
    } finally {
      await ui.close();
      await engine.close();
    }
  });
});

test('local PDF link confirms a researcher-selected page range', async (t) => {
  await temporary('med-ref-link-', async (base) => {
    const library = await folder(base, 'papers');
    await writeFile(join(library, 'link.pdf'), pdf('Synthetic PDF', ['First page'], 3, 'Third page'));
    const engine = await Engine.open(assets, { home: join(base, 'home'), create: true });
    let launch = '';
    const ui = new LocalUI(
      async () => engine,
      async (address) => {
        launch = address;
      }
    );
    try {
      const indexed = engine.index.register(await engine.localGrant('library', library));
      assert.equal((await engine.jobs.wait(indexed.job_id)).state, 'complete');
      const [file] = engine.index.localFiles();
      assert.ok(file);
      const version = engine.catalog.save(
        {
          bib: {
            title: 'Link candidate',
            kind: 'article',
            authors: ['Kim J'],
            year: '2025',
            identifiers: [],
          },
          edition: 'published',
          events: [],
        },
        'imported'
      );
      try {
        const session = await ui.open({ kind: 'link', versionId: version.id, hash: file.hash });
        assert.equal(session.next, 'list_indexed_pdfs');
      } catch (error) {
        if (!['EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
        t.skip('This sandbox disallows binding the loopback server.');
        return;
      }
      const boot = await fetch(launch, { redirect: 'manual' });
      assert.equal(boot.status, 303);
      const cookie = boot.headers.get('set-cookie')?.split(';')[0] ?? '';
      assert.ok(cookie);
      const origin = new URL(launch).origin;
      const page = await fetch(origin, { headers: { cookie } });
      assert.equal(page.status, 200);
      const document = await page.text();
      assert.ok(document.includes('name="version" required value="' + version.id + '"'));
      assert.ok(document.includes('<option value="' + file.hash + '" selected>'));
      const csrf = document.match(/name="csrf" value="([^"]+)"/u)?.[1] ?? '';
      assert.ok(csrf);
      const headers = { cookie, origin, 'sec-fetch-site': 'same-origin' };
      const data = new URLSearchParams({ csrf, version: version.id, hash: file.hash, first: '2', last: '3' });
      const removed = await fetch(origin + '/grant', { method: 'POST', headers, body: data });
      assert.equal(removed.status, 400);
      assert.match(await removed.text(), /unknown action/u);
      assert.equal(engine.catalog.activeLinks(version.id).length, 0);
      const linked = await fetch(origin + '/link', { method: 'POST', headers, body: data });
      assert.equal(linked.status, 200, await linked.clone().text());
      assert.deepEqual(
        engine.catalog.activeLinks(version.id).map(({ hash, first_page, last_page, method }) => ({
          hash,
          first_page,
          last_page,
          method,
        })),
        [{ hash: file.hash, first_page: 2, last_page: 3, method: 'human' }]
      );
    } finally {
      await ui.close();
      await engine.close();
    }
  });
});

test('T11: journal author threshold, DOI punctuation, ISO and non-English inclusion', () => {
  const bib: Bib = {
    title: 'Synthetic study',
    kind: 'article',
    authors: ['Kim J', 'Park H', 'Lee P', 'Yu G', 'Han M', 'Jun S'],
    identifiers: [{ type: 'doi', value: '10.0000/example' }],
    journal: 'Test Journal',
    year: '2025',
    pages: '11-17',
  };
  const six = bibliographyEntry(bib, oralScience, 1);
  assert.match(six, /Jun S/u);
  assert.doesNotMatch(six, /et al/u);
  const seven = bibliographyEntry({ ...bib, authors: [...bib.authors, 'Choi M'] }, oralScience, 2);
  assert.match(seven, /et al\./u);
  assert.doesNotMatch(seven, /Choi/u);
  assert.ok(seven.endsWith('https://doi.org/10.0000/example'));
  assert.equal(dispositionFor({ ...bib, language: 'kor' }, oralScience), 'inline');
  assert.equal(dispositionFor({ ...bib, kind: 'book' }, oralScience), 'inline');
  assert.equal(dispositionFor({ ...bib, kind: 'standard' }, oralScience), 'list');
  assert.equal(dispositionFor({ ...bib, kind: 'patent' }, oralScience), 'list');
});
