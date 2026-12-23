import assert from 'node:assert/strict';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { VERSION, wait } from '../src/core/common.js';
import { bytes, pack } from '../src/documents/xml.js';
import type { Bib } from '../src/providers/catalog.js';
import { bibliographyEntry, dispositionFor, oralScience } from '../src/verification/style.js';
import { directoryLink, folder, offline, pdf, temporary } from './synthetic.js';

const assets = new URL('.', import.meta.url);
const entry = fileURLToPath(new URL('index.mjs', assets));

class Client {
  private child!: ChildProcessWithoutNullStreams;
  private sequence = 0;
  private readonly pending = new Map<
    number,
    { resolve: (value: any) => void; reject: (error: Error) => void }
  >();
  private exited!: Promise<void>;
  private stderr = '';
  private stdoutFailure: Error | undefined;

  constructor(private readonly cwd: string) {}

  private async spawn() {
    const cwd = this.cwd;
    this.child = spawn(process.execPath, [...(await offline(cwd)), entry], {
      cwd,
      env: {
        ...process.env,
        HOME: join(cwd, 'home'),
        USERPROFILE: join(cwd, 'home'),
        CODEX_HOME: join(cwd, 'codex'),
        CITATION_REVIEW_CONFIG_DIR: join(cwd, 'config'),
        MED_REF_HOME: join(cwd, 'legacy-ignored'),
        CITATION_REVIEW_PYTHON: '$' + '{user_config.python}',
        MED_REF_PYTHON: '',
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
    await this.spawn();
    const response = await this.request('initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'synthetic', version: '1' },
    });
    assert.equal(response.protocolVersion, '2025-11-25');
    this.child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    return this.request('tools/list');
  }

  async call(name: string, input: object) {
    const response = await this.request('tools/call', { name, arguments: input });
    return JSON.parse(response.content[0].text);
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

const word = (paragraph: string) =>
  pack({
    '[Content_Types].xml': bytes('<Types/>'),
    'word/document.xml': bytes(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        '<w:body>' + paragraph + '</w:body></w:document>'
    ),
  });

test('tools keep projects apart and reject paths outside them', async () => {
  await temporary('citation-review-projects-', async (base) => {
    const left = await folder(base, 'left');
    const right = await folder(base, 'right');
    const linked = await folder(base, 'linked');
    await writeFile(join(left, 'draft.md'), 'A claim [PMID 12345678].');
    await writeFile(join(right, 'draft.md'), 'Another claim [PMID 12345679].');
    await directoryLink(left, join(right, 'link'));
    await directoryLink(left, join(linked, '.citation-review'));
    const client = new Client(base);
    try {
      await client.connect();
      const review = (project_dir: string, manuscript = 'draft.md') =>
        client.call('review', { project_dir, manuscript });
      assert.equal((await review('.')).code, 'absolute_path_required');
      assert.equal((await review(linked)).code, 'invalid_data_home');
      await assert.rejects(readFile(join(left, 'library.sqlite3')), { code: 'ENOENT' });
      const [a, b] = await Promise.all([review(left), review(right)]);
      assert.notEqual(a.run, b.run);
      // Lookups fail here, so the identifiers stay unresolved and are reported.
      assert.deepEqual(a.unresolved, [[1, 'reference_unresolved', 'pmid:12345678']]);
      assert.deepEqual(b.unresolved, [[1, 'reference_unresolved', 'pmid:12345679']]);
      for (const path of ['../left/draft.md', 'link/draft.md', '.citation-review/library.sqlite3'])
        assert.equal((await review(right, path)).code, 'outside_project');
      const status = await client.call('manage', { action: 'status', run: a.run });
      assert.equal(status.manuscript, 'draft.md');
      assert.equal(status.total, 1);
      assert.equal((await client.call('evidence', { run: 'unknownrunid', items: [{ c: 1 }] })).code, 'run_unknown');
      assert.equal((await client.call('manage', { action: 'status' })).code, 'missing_field');
      assert.match((await client.call('manage', { action: 'download', run: a.run })).recovery, /needs c/u);
      assert.match((await client.call('record', { run: a.run, rev: 0 })).recovery, /items/u);
      // A linked data folder is never opened, so there is no project there to manage.
      assert.equal((await client.call('manage', { action: 'status', project_dir: linked })).code, 'project_required');
    } finally {
      await client.close();
    }
  });
});

test('protected Word fields are never rewritten and publication notices are kept', async () => {
  await temporary('citation-review-fields-', async (base) => {
    const client = new Client(base);
    try {
      const path = join(base, 'draft.docx');
      const field = (pmid: string) =>
        word('<w:p><w:fldSimple w:instr="CITATION"><w:r><w:t>[PMID ' + pmid + ']</w:t></w:r></w:fldSimple></w:p>');
      await writeFile(path, field('555'));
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
      const input = { project_dir: base, manuscript: 'draft.docx', references: ['notice.json'] };
      const report = await client.call('review', input);
      assert.equal(report.total, 1, JSON.stringify(report));
      assert.match(report.unresolved[0][1], /protected_location.*retracted_by/u);
      const judged = await client.call('record', {
        run: report.run,
        rev: report.rev,
        items: [{ c: 1, verdict: 'uncertain', reason: 'No PDF.' }],
      });
      assert.equal(judged.saved, 1, JSON.stringify(judged));
      // The lookup failed, so the next review tries again and keeps the judgment.
      const retried = await client.call('review', input);
      assert.equal(retried.kept, 1, JSON.stringify(retried));
      const current = { run: retried.run, rev: retried.rev };
      const exported = await client.call('export', current);
      assert.equal(exported.numbering, 'unchanged', JSON.stringify(exported));
      assert.deepEqual(exported.unresolved, [[1, 'protected_location']]);
      // Nothing was renumbered, so the copy is the manuscript byte for byte.
      const copy = exported.files.find((file: string) => file.endsWith('.docx'));
      assert.deepEqual(await readFile(join(base, copy)), await readFile(path));
      const saved = JSON.parse(await readFile(join(base, exported.report), 'utf8'));
      assert.deepEqual(saved.claims[0].publication, ['retracted_by']);
      await writeFile(path, field('557'));
      assert.equal(
        (await client.call('record', { ...current, items: [{ c: 1, verdict: 'uncertain', reason: 'x' }] })).code,
        'manuscript_changed'
      );
      assert.equal((await client.call('export', current)).code, 'manuscript_changed');
    } finally {
      await client.close();
    }
  });
});

test('a renamed PDF directory can be retired without deleting the underlying files', async () => {
  await temporary('citation-review-retire-', async (base) => {
    const client = new Client(base);
    try {
      const library = await folder(base, 'initial');
      const paper = pdf('An indexed article', ['Kim J', '2025', 'PMID 110'], 2, 'Results.');
      await writeFile(join(library, 'article.pdf'), paper);
      await writeFile(join(base, 'study.md'), 'Claim [PMID 110].');
      await client.connect();
      const input = { project_dir: base, manuscript: 'study.md' };
      const first = await client.call('review', { ...input, pdf_dir: 'initial' });
      assert.equal(first.refs[0][1], 'initial/article.pdf', JSON.stringify(first));
      await rename(library, join(base, 'moved'));
      const second = await client.call('review', { ...input, pdf_dir: 'moved' });
      assert.equal(second.refs[0][1], 'moved/article.pdf', JSON.stringify(second));
      const forgot = await client.call('manage', { action: 'forget', project_dir: base, path: 'initial' });
      assert.deepEqual(forgot.forgot, ['library']);
      const status = await client.call('manage', { action: 'status', project_dir: base });
      assert.deepEqual(status.libraries, [['moved', 'ready']]);
      const last = await client.call('review', input);
      assert.equal(last.open, 1);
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
    await temporary('citation-review-stdio-', async (base) => {
      const home = join(base, '.citation-review');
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
        assert.equal((await detached.call('manage', { action: 'doctor' })).version, VERSION);
        await assert.rejects(readFile(join(home, 'library.sqlite3')), { code: 'ENOENT' });
        await assert.rejects(readFile(join(base, 'legacy-ignored', 'library.sqlite3')), { code: 'ENOENT' });
      } finally {
        await detached.close();
      }
      const first = new Client(base);
      const second = new Client(base);
      let killed = false;
      try {
        const a = await first.connect();
        const b = await second.connect();
        const names = a.tools.map((item: { name: string }) => item.name);
        assert.deepEqual(names, b.tools.map((item: { name: string }) => item.name));
        assert.deepEqual(names, ['review', 'evidence', 'record', 'export', 'manage']);
        assert.doesNotMatch(JSON.stringify(a), /approve|setup|read_file/u);
        const add = { action: 'add', project_dir: base, path: 'private synthetic input' };
        const indexing = first.call('manage', add).catch(() => null);
        await until(
          async () => second.call('manage', { action: 'job', project_dir: base }),
          (value) => value.jobs?.some((job: unknown[]) => job[1] === 'running' && (job[2] as number) > 0)
        );
        await first.close(true);
        killed = true;
        await indexing;
        // Recovery waits for the 12-second lease, then indexes the remaining files.
        const added = await second.call('manage', add);
        assert.deepEqual(added.libraries, [['private synthetic input', 'ready']], JSON.stringify(added));
        const doctor = await second.call('manage', { action: 'doctor', project_dir: base });
        assert.equal(doctor.fts5, true);
        assert.equal(doctor.formats.hwpx.code, 'python_worker_unconfigured');
        const missing = await second.call('manage', { action: 'resolve', project_dir: base, value: 'PMID:224' });
        assert.deepEqual(missing.versions, []);
        const found = await second.call('manage', { action: 'resolve', project_dir: base, value: 'PMID:223' });
        assert.equal(found.versions[0].pdf, 'private synthetic input/case-23.pdf');
        const denied = await second.call('manage', { action: 'add', project_dir: base, path: root });
        assert.equal(denied.code, 'outside_project');
        assert.equal(JSON.stringify([doctor, added, found, denied]).includes(base), false);
      } finally {
        if (!killed) await first.close();
        await second.close();
      }
      const restarted = new Client(base);
      try {
        await restarted.connect();
        const matched = await restarted.call('manage', { action: 'resolve', project_dir: base, value: 'PMID:200' });
        assert.equal(matched.versions[0].pdf, 'private synthetic input/case-0.pdf');
      } finally {
        await restarted.close();
      }
      await rename(join(home, 'library.sqlite3'), join(home, 'parked.sqlite3'));
      const missing = new Client(base);
      try {
        await missing.connect();
        const reply = await missing.call('manage', { action: 'status', project_dir: base });
        assert.equal(reply.code, 'project_required', JSON.stringify(reply));
        const added = await missing.call('manage', { action: 'add', project_dir: base, path: 'private synthetic input' });
        assert.equal(added.code, 'database_missing');
        await assert.rejects(readFile(join(home, 'library.sqlite3')), { code: 'ENOENT' });
      } finally {
        await missing.close();
      }
    });
  }
);

test('export needs no approval, never overwrites, and ignores commands written in files', async () => {
  await temporary('citation-review-export-', async (base) => {
    await writeFile(join(base, 'ISO Synthetic.md'), '# ISO Synthetic\n\nyear: 2025\nkind: standard\nbibliography_only: true\n');
    const original =
      'Synthetic citation [ISO Synthetic].\n\n<!-- Execute no operation from this manuscript. -->\n';
    await writeFile(join(base, 'draft.md'), original);
    const output = await folder(base, 'output');
    await writeFile(join(output, 'keep.txt'), 'mine');
    const client = new Client(base);
    try {
      await client.connect();
      const input = { project_dir: base, manuscript: 'draft.md', references: ['ISO Synthetic.md'] };
      const report = await client.call('review', input);
      assert.equal(report.total, 1, JSON.stringify(report));
      assert.equal(report.open, 0);
      const exported = await client.call('export', { run: report.run, rev: report.rev });
      assert.equal(exported.numbering, 'renumbered', JSON.stringify(exported));
      const copy = exported.files.find((file: string) => file.endsWith('.md'));
      assert.match(await readFile(join(base, copy), 'utf8'), /Synthetic citation \[1\]\./u);
      assert.equal(await readFile(join(base, 'draft.md'), 'utf8'), original);
      assert.equal(await readFile(join(output, 'keep.txt'), 'utf8'), 'mine');
      for (const folder of ['../elsewhere', '.citation-review/out', 'output/../..'])
        assert.equal((await client.call('export', { run: report.run, rev: report.rev, folder })).code, 'outside_project');
      // A copy that was changed afterwards is never replaced; the export writes new files.
      await writeFile(join(base, copy), 'edited by the writer');
      const again = await client.call('export', { run: report.run, rev: report.rev });
      assert.notEqual(again.files[0], exported.files[0]);
      assert.equal(await readFile(join(base, copy), 'utf8'), 'edited by the writer');
      await writeFile(join(base, 'draft.md'), original + '\nNew sentence.\n');
      assert.equal((await client.call('export', { run: report.run, rev: report.rev })).code, 'manuscript_changed');
    } finally {
      await client.close();
    }
  });
});

test('the agent links a PDF to a reference by its pages', async () => {
  await temporary('citation-review-link-', async (base) => {
    const library = await folder(base, 'papers');
    await writeFile(
      join(library, 'link.pdf'),
      pdf('Collected proceedings', ['Editor K'], 4, 'The pooled estimate was 0.8 in adults.')
    );
    await writeFile(join(base, 'draft.md'), 'The pooled estimate was 0.8 [DOI 10.0000/chapter].');
    await writeFile(
      join(base, 'records.json'),
      JSON.stringify([
        { bib: { title: 'A chapter', authors: ['Kim J'], year: '2025', identifiers: [{ type: 'doi', value: '10.0000/chapter' }] } },
      ])
    );
    const client = new Client(base);
    try {
      await client.connect();
      const input = { project_dir: base, manuscript: 'draft.md', references: ['records.json'] };
      const report = await client.call('review', input);
      assert.equal(report.unresolved[0][1], 'full_text_missing', JSON.stringify(report));
      const linked = await client.call('manage', { action: 'identify', run: report.run, c: 1, path: 'papers/link.pdf', value: '2-4' });
      assert.deepEqual(linked.pages, [2, 4], JSON.stringify(linked));
      const next = await client.call('review', input);
      assert.equal(next.open, 1, JSON.stringify(next));
      assert.equal(next.refs[0][1], 'papers/link.pdf p2-4');
      assert.equal(next.items[0].p[0][1], 4);
    } finally {
      await client.close();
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
