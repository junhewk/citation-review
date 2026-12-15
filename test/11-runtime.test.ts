import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Engine } from '../src/core/engine.js';
import { wait } from '../src/core/common.js';
import { LocalUI } from '../src/local/review-ui.js';
import type { Bib } from '../src/providers/catalog.js';
import { bibliographyEntry, dispositionFor, oralScience } from '../src/verification/style.js';
import { folder, pdf, temporary } from './synthetic.js';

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

  constructor(home: string, cwd: string) {
    this.child = spawn(process.execPath, [entry], {
      cwd,
      env: {
        ...process.env,
        MED_REF_HOME: home,
        MED_REF_PYTHON: '$' + '{user_config.python}',
        MED_REF_SOFFICE: '$' + '{user_config.soffice}',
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
    return this.request('tools/list');
  }

  async call(name: string, input: object = {}) {
    const result = await this.request('tools/call', { name, arguments: input });
    return result.structuredContent;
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

test(
  'T01 and T12: standalone stdio processes share a library, recover a killed job and keep local data private',
  { timeout: 30000 },
  async () => {
    await temporary('med-ref-stdio-', async (base) => {
      const home = join(base, 'database');
      const otherHome = await folder(base, 'unused');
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
      const detached = new Client(otherHome, base);
      try {
        await detached.connect();
        assert.equal((await detached.call('doctor')).initialized, false);
        await assert.rejects(readFile(join(otherHome, 'library.sqlite3')), { code: 'ENOENT' });
      } finally {
        await detached.close();
      }
      execFileSync(process.execPath, [entry, 'init'], {
        cwd: base,
        env: { ...process.env, MED_REF_HOME: home },
        stdio: 'pipe',
      });
      const seed = await Engine.open(assets, { home });
      const grant = await seed.localGrant('library', root);
      await seed.close();
      const first = new Client(home, base);
      const second = new Client(home, base);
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
        const doctors = await Promise.all([first.call('doctor'), second.call('doctor')]);
        assert.equal(doctors[0].library_id, doctors[1].library_id);
        assert.equal(doctors[0].fts5, true);
        assert.equal(doctors[0].formats.hwpx.code, 'python_worker_unconfigured');
        const setup = await second.call('setup_status');
        assert.deepEqual(setup.grants, [{ grant_id: grant, role: 'library', ordinal: 1, extension: null }]);
        const indexed = await first.call('register_library', { grant_id: grant, request_id: 'same-request' });
        jobId = indexed.job_id;
        const replay = await second.call('register_library', { grant_id: grant, request_id: 'same-request' });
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
        const finished = await until(
          () => second.call('job_status', { job_id: jobId }),
          (value) => value.state === 'complete'
        );
        assert.equal(finished.attempts, 2);
        assert.equal(finished.summary.extracted, 24);
        const result = await second.call('resolve_reference', { reference: { type: 'pmid', value: '224' } });
        assert.equal(result.versions.length, 0);
        const found = await second.call('resolve_reference', { reference: { type: 'pmid', value: '223' } });
        assert.equal(found.versions[0].pdf_count, 1);
        assert.equal(found.versions[0].title, undefined);
        const denied = await second.call('register_library', { grant_id: root });
        assert.equal(denied.code, 'invalid_input');
        assert.equal(JSON.stringify([doctors, indexed, found, denied]).includes(base), false);
      } finally {
        if (!killed) await first.close();
        await second.close();
      }
      const restarted = new Client(home, base);
      try {
        await restarted.connect();
        const matched = await restarted.call('resolve_reference', {
          reference: { type: 'pmid', value: '200' },
        });
        assert.equal(matched.versions[0].pdf_count, 1);
      } finally {
        await restarted.close();
      }
      await rename(join(home, 'library.sqlite3'), join(home, 'parked.sqlite3'));
      const missing = new Client(home, base);
      try {
        await missing.connect();
        assert.equal((await missing.call('doctor')).code, 'database_missing');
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
      await t.test('loopback bootstrap and request origin', async (subtest) => {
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
          assert.equal((await engine.reviewStatus(started.audit_id)).approved, false);
          const approval = await fetch(origin + '/review', {
            method: 'POST',
            headers: { cookie, origin, 'sec-fetch-site': 'same-origin' },
            body: data,
          });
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
