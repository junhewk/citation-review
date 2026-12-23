#!/usr/bin/env node
// Counts the tokens a chat agent spends on one complete citation review, over MCP stdio.
//
//   node scripts/token-benchmark.mjs --server <server/index.mjs> --out <empty folder outside the repo>
//     [--flow tools-0.2] [--project classroom/project] [--python <python with tiktoken>] [--label <text>]
//
// Every run uses a temporary HOME, CODEX_HOME and project copy. The task (which citations
// are judged, with which quote) is fixed here so that server versions can be compared.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('..', import.meta.url));

// Equal coverage means: every position below is judged and has a quote that the server
// verified against the PDF. `quote` is matched against the text the server returns, so the
// recorded string is always an exact excerpt. `page` is the physical PDF page.
export const task = {
  manuscript: '01-draft.docx',
  references: ['records.ris'],
  style: 'style.json',
  pdfDir: '.',
  judgments: {
    1: {
      status: 'supports',
      page: 2,
      queries: ['27-item checklist'],
      quote: 'The PRISMA Statement consists of a 27-item checklist',
      section: 'other',
      reason: '2009년 성명이 27개 항목의 점검표라고 명시한다.',
    },
    2: {
      status: 'supports',
      page: 1,
      queries: ['checklist of 22 items'],
      quote: 'checklist of 22 items (the STROBE Statement)',
      section: 'abstract',
      reason: '초록에서 STROBE 점검표가 22개 항목이라고 밝힌다.',
    },
    3: {
      status: 'contradicts',
      issue: 'scope_mismatch',
      page: 2,
      queries: ['not a quality assessment instrument', 'quality of a systematic review'],
      quote: 'the PRISMA checklist is not a quality assessment instrument to gauge the quality of a systematic review.',
      section: 'other',
      reason: '점검표는 체계적 문헌고찰의 질 평가 도구가 아니라고 명시한다.',
    },
    4: {
      status: 'contradicts',
      issue: 'number_mismatch',
      page: 1,
      queries: ['18 items are common to all three study designs'],
      quote: '18 items are common to all three study designs',
      section: 'abstract',
      reason: '세 연구 설계에 공통인 항목은 20개가 아니라 18개다.',
    },
    5: {
      status: 'supports',
      page: 5,
      queries: ['PRISMA 2020 checklist seven sections 27 items'],
      quote: 'The PRISMA 2020 checklist includes seven sections with 27 items',
      section: 'results',
      reason: '2020년 점검표는 27개 항목의 일곱 영역으로 구성된다.',
    },
    6: {
      status: 'supports',
      page: 2,
      queries: ['four-phase flow diagram'],
      quote: 'a four-phase flow diagram',
      section: 'other',
      reason: '2009년 성명은 4단계 흐름도를 포함한다.',
    },
    7: {
      status: 'supports',
      page: 1,
      queries: ['cohort, case-control, and cross-sectional studies'],
      quote: 'three main study designs: cohort, case-control, and cross-sectional studies',
      section: 'methods',
      reason: '단면연구를 포함한 세 설계를 다룬다고 명시한다.',
    },
    8: {
      status: 'supports',
      page: 2,
      queries: ['replaces the 2009 statement'],
      quote: 'The PRISMA 2020 statement replaces the 2009 statement',
      section: 'abstract',
      reason: '2020년 성명이 2009년 성명을 대체한다고 명시한다.',
    },
  },
};

const escaped = (value) => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

// The exact slice of `text` that reads as `quote`, allowing line breaks between words.
export function exactSlice(text, quote) {
  const match = new RegExp(quote.split(/\s+/u).map(escaped).join('\\s+'), 'u').exec(text);
  return match?.[0];
}

const squeezed = (text) => String(text).replace(/\s+/gu, ' ').trim();

// A run counts only with exactly the task's positions, each with the expected judgment, page and
// quotation, verified by the server. A recorded passage may hold more than the quotation.
export function checkCoverage(rows) {
  const expected = Object.keys(task.judgments).join();
  const judged = rows.map((row) => row.position).sort((a, b) => a - b).join();
  const problems = judged === expected ? [] : [`positions ${judged} judged, ${expected} expected`];
  for (const row of rows) {
    const judgment = task.judgments[row.position];
    if (!judgment) continue;
    const differs = [
      row.status !== judgment.status && 'status ' + row.status,
      row.pdf_page !== judgment.page && 'page ' + row.pdf_page,
      !squeezed(row.quote).includes(squeezed(judgment.quote)) && 'quotation',
      !(row.verified_quotes >= 1) && 'not verified',
    ].filter(Boolean);
    if (differs.length) problems.push(`position ${row.position}: ${differs.join(', ')}`);
  }
  if (problems.length) throw new Error('Coverage differs: ' + problems.join('; '));
}

// What each schema stored for one citation: the latest verdict and its quotations.
const stored = {
  1: (db, citation) => {
    const row = db
      .prepare('SELECT assessment,payload FROM evidence WHERE citation_id=? ORDER BY created DESC,rowid DESC LIMIT 1')
      .get(citation.id);
    const quotes = row ? JSON.parse(row.payload).quotes : [];
    return {
      status: row?.assessment,
      quotes: quotes.map((item) => ({ ...item, lo: item.start, hi: item.end, verified: true })),
    };
  },
  2: (db, citation) => {
    const row = db
      .prepare('SELECT id,verdict FROM assessments WHERE citation_id=? ORDER BY seq DESC LIMIT 1')
      .get(citation.id);
    const quotes = row
      ? db
          .prepare(
            `SELECT p.page,p.quote,p.blob_hash hash,p.lo,p.hi,p.page_hash,p.verification
             FROM assessment_spans s JOIN passages p ON p.id=s.passage_id WHERE s.assessment_id=?`
          )
          .all(row.id)
      : [];
    return {
      status: row?.verdict,
      quotes: quotes.map((item) => ({ ...item, verified: item.verification === 'text_verified' })),
    };
  },
};

const digest = (value) => createHash('sha256').update(value).digest('hex');

async function pdfOnDisk(db, hash) {
  const places = db
    .prepare('SELECT g.path root,p.name FROM paths p JOIN grants g ON g.id=p.root_id WHERE p.hash=? AND g.active=1')
    .all(hash);
  for (const { root, name } of places)
    if (digest(await readFile(join(root, name)).catch(() => '')) === hash) return true;
  return false;
}

// Reads the database a flow left behind, outside the measured dialogue. A reply saying that a
// quotation was verified is not proof of it: the citation, its PDF, the page, the quotation and
// its place in the extracted page text must all be on record and agree.
export async function verifyRecords(projectDir, expected) {
  const folder = ['.citation-review', '.med-ref']
    .map((name) => join(projectDir, name, 'library.sqlite3'))
    .find((path) => existsSync(path));
  if (!folder) throw new Error('No review database in ' + projectDir);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(folder, { readOnly: true });
  try {
    const read = stored[db.prepare('PRAGMA user_version').get().user_version];
    const citations = db
      .prepare(
        'SELECT c.id,c.ordinal,c.blob_hash FROM citations c JOIN projects p ON p.current_audit=c.audit_id ORDER BY c.ordinal'
      )
      .all();
    const rows = [];
    const problems = [];
    for (const citation of citations) {
      const { status, quotes } = read(db, citation);
      if (status === undefined) continue;
      const judgment = expected[citation.ordinal];
      const span =
        quotes.find(
          (item) => item.page === judgment?.page && squeezed(item.quote).includes(squeezed(judgment.quote))
        ) ?? quotes[0];
      const sound = [];
      for (const item of quotes) {
        const page = db.prepare('SELECT raw FROM pages WHERE hash=? AND page=?').get(item.hash, item.page);
        if (
          item.verified &&
          item.hash === citation.blob_hash &&
          page?.raw.slice(item.lo, item.hi) === item.quote &&
          (!item.page_hash || item.page_hash === digest(page.raw))
        )
          sound.push(item);
      }
      if (span && !sound.includes(span))
        problems.push(`position ${citation.ordinal}: quote does not match the stored page of its PDF`);
      if (span && !(await pdfOnDisk(db, citation.blob_hash)))
        problems.push(`position ${citation.ordinal}: PDF file missing or changed`);
      rows.push({
        position: citation.ordinal,
        status,
        pdf_page: span?.page,
        quote: span?.quote,
        verified_quotes: sound.length,
      });
    }
    for (const [position, judgment] of Object.entries(expected)) {
      const row = rows.find((item) => item.position === Number(position));
      if (
        !row ||
        row.status !== judgment.status ||
        row.pdf_page !== judgment.page ||
        !squeezed(row.quote).includes(squeezed(judgment.quote))
      )
        problems.push(`position ${position}: verdict, page or quote not on record`);
    }
    if (problems.length) throw new Error('Stored records differ: ' + problems.join('; '));
    return rows;
  } finally {
    db.close();
  }
}

// Flows are the calls a capable agent needs on one version of the tools. Add a new entry when
// the tools change. Each returns the coverage it achieved.
export const flows = {
  // med-ref 0.2.0 and the Phase A rename: open_project, read, run.
  'tools-0.2': {
    note: 'Evidence transfer was enabled with the policy command before the session. Approval cannot be given in chat at this version, so no export is part of the flow.',
    async setup({ server, project, env }) {
      for (const args of [
        ['init', project],
        ['policy', project, 'evidence'],
      ]) {
        const result = spawnSync(process.execPath, [server, ...args], { env, encoding: 'utf8' });
        if (result.status !== 0) throw new Error('Setup failed: ' + result.stderr);
      }
    },
    async run({ call, project }) {
      const open = await call('open_project', { project_dir: project });
      const invoke = (tool, action, args) =>
        call(tool, { workspace: open.workspace, action, ...(args && { args }) });
      let audit = await invoke('run', 'audit', {
        manuscript: task.manuscript,
        references: task.references,
        pdf_dir: task.pdfDir,
        style: task.style,
      });
      while (audit.state !== 'needs_review') {
        const job = await invoke('read', 'job_status', { job_id: audit.job_id, wait_ms: 12000 });
        if (job.state === 'complete') break;
        if (!['queued', 'running'].includes(job.state)) throw new Error('Audit job ' + job.state);
      }
      const report = await invoke('read', 'review_report', { audit_id: audit.audit_id, detail: true });
      // The tool list has no argument schemas. These three need their help once.
      await invoke('read', 'find_evidence');
      await invoke('read', 'read_context');
      await invoke('run', 'record_assessment');
      const coverage = [];
      for (const check of report.checks) {
        const judgment = task.judgments[check.position];
        if (!judgment) throw new Error('No judgment is defined for position ' + check.position);
        const { hits } = await invoke('read', 'find_evidence', {
          citation_id: check.citation_id,
          queries: judgment.queries,
        });
        const hit = hits.find((entry) => entry.pdf_page === judgment.page);
        let start = hit?.start ?? 0;
        let quote;
        for (let attempt = 0; attempt < 8 && !quote; attempt++) {
          const context = await invoke('read', 'read_context', {
            citation_id: check.citation_id,
            pdf_page: judgment.page,
            start,
          });
          quote = exactSlice(context.text, judgment.quote);
          // Continue with an overlap. Return to the top of the page after its end.
          start = context.end >= context.total_characters ? 0 : context.end - 200;
        }
        if (!quote) throw new Error('Expected passage not found for position ' + check.position);
        const recorded = await invoke('run', 'record_assessment', {
          citation_id: check.citation_id,
          assessment: {
            status: judgment.status,
            reason: judgment.reason,
            ...(judgment.issue && { issue: judgment.issue }),
            evidence: [{ page: judgment.page, quote, section: judgment.section }],
          },
        });
        coverage.push({
          position: check.position,
          status: recorded.status,
          pdf_page: judgment.page,
          quote,
          verified_quotes: recorded.verified_spans,
          search_hit_on_page: !!hit,
        });
      }
      await invoke('read', 'get_review_status', { audit_id: audit.audit_id });
      return coverage;
    },
  },
  // Schema v2: review, evidence, record. The same task and the same eight quotes. Where the
  // passages that came with a claim do not hold the expected quote, evidence is asked for,
  // although an agent might accept an equivalent sentence instead.
  'tools-0.3': {
    note: 'Lookups were turned off before the session, as they were in the baseline. Export is not part of the task. The agent opened no PDF itself.',
    setup: setupWithoutLookups,
    run: (context) => judgeInChat(context, false),
  },
  // The same session followed by the copy with numbered citations, which 0.2.0 could not do here.
  'tools-0.3-export': {
    note: 'tools-0.3 plus one export call. Lookups were turned off.',
    setup: setupWithoutLookups,
    run: (context) => judgeInChat(context, true),
  },
};

async function setupWithoutLookups({ server, project, env }) {
  for (const args of [
    ['init', project],
    ['policy', project, 'off'],
  ]) {
    const result = spawnSync(process.execPath, [server, ...args], { env, encoding: 'utf8' });
    if (result.status !== 0) throw new Error('Setup failed: ' + result.stderr);
  }
}

async function judgeInChat({ call, peek, project }, exported) {
  const input = {
    project_dir: project,
    manuscript: task.manuscript,
    references: task.references,
    pdf_dir: task.pdfDir,
    style: task.style,
  };
  const items = [];
  let review;
  for (let from; ; from = review.next) {
    review = await call('review', from ? { ...input, from } : input);
    while (review.state) review = await call('review', input);
    items.push(...review.items);
    if (!review.next) break;
  }
  const { run } = review;
  const chosen = new Map();
  const searched = new Set();
  // p entries are [passage id, physical page, text]. A repeated sentence is named, not resent.
  const sent = new Map();
  const take = (c, listed) => {
    const judgment = task.judgments[c];
    const passages = listed.map(([id, page, text]) => {
      const full = /^same as passage (\d+)$/u.exec(text);
      sent.set(id, full ? sent.get(Number(full[1])) : text);
      return [id, page, sent.get(id)];
    });
    const found = passages.find((p) => p[1] === judgment.page && exactSlice(p[2], judgment.quote));
    if (found && !chosen.has(c)) chosen.set(c, { id: found[0], quote: exactSlice(found[2], judgment.quote) });
  };
  for (const item of items) take(item.c, item.p);
  const missing = () => items.map((item) => item.c).filter((c) => !chosen.has(c));
  if (missing().length) {
    const wanted = missing();
    for (const c of wanted) searched.add(c);
    const reply = await call('evidence', {
      run,
      items: wanted.map((c) => ({ c, q: task.judgments[c].queries })),
    });
    for (const result of reply.results) take(result.c, result.p);
  }
  // Read the expected page, as the baseline did with read_context.
  for (const c of missing()) {
    let start;
    for (let attempt = 0; attempt < 8 && !chosen.has(c); attempt++) {
      const reply = await call('evidence', {
        run,
        items: [{ c, page: task.judgments[c].page, ...(start && { start }) }],
      });
      take(c, reply.results[0].p);
      start = reply.results[0].next;
      if (!start) break;
    }
    if (!chosen.has(c)) throw new Error('Expected passage not found for position ' + c);
  }
  const saved = await call('record', {
    run,
    rev: review.rev,
    items: items.map(({ c }) => {
      const judgment = task.judgments[c];
      return {
        c,
        verdict: judgment.status,
        reason: judgment.reason,
        passages: [chosen.get(c).id],
        ...(judgment.issue && { issues: [judgment.issue] }),
      };
    }),
  });
  if (saved.saved !== items.length) throw new Error('Not every verdict was saved');
  if (exported) await call('export', { run, rev: saved.rev });
  // Coverage is read from what the server stored, in its report. This request is not counted.
  const written = await peek('export', { run, rev: saved.rev });
  const report = JSON.parse(await readFile(join(project, written.report), 'utf8'));
  return report.claims.map((claim) => {
    const spans = claim.evidence ?? [];
    const span = spans.find((item) => item.page === task.judgments[claim.c]?.page) ?? spans[0];
    return {
      position: claim.c,
      status: claim.verdict,
      pdf_page: span?.page,
      quote: span?.quote,
      verified_quotes: spans.filter((item) => item.text_verified).length,
      evidence_call: searched.has(claim.c),
    };
  });
}

// A minimal stdio MCP client that keeps every request argument and response text.
function connect(server, env, cwd) {
  const child = spawn(process.execPath, [server], { env, cwd, stdio: ['pipe', 'pipe', 'pipe'] });
  const waiting = new Map();
  const decoder = new StringDecoder('utf8');
  let buffer = '';
  let errors = '';
  let next = 0;
  child.stderr.on('data', (chunk) => (errors = (errors + chunk).slice(-4000)));
  child.stdout.on('data', (chunk) => {
    buffer += decoder.write(chunk);
    for (let at = buffer.indexOf('\n'); at >= 0; at = buffer.indexOf('\n')) {
      const message = JSON.parse(buffer.slice(0, at));
      buffer = buffer.slice(at + 1);
      waiting.get(message.id)?.resolve(message);
      waiting.delete(message.id);
    }
  });
  const exited = new Promise((done) => child.once('exit', done));
  child.once('exit', () => {
    for (const { reject } of waiting.values()) reject(new Error('Server exited. ' + errors));
  });
  const send = (packet) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...packet }) + '\n');
  return {
    notify: (method) => send({ method }),
    request(method, params) {
      const id = ++next;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(method + ' timed out. ' + errors)), 60000);
        waiting.set(id, {
          resolve: (message) => {
            clearTimeout(timer);
            if (message.error) reject(new Error(method + ': ' + message.error.message));
            else resolve(message.result);
          },
          reject: (error) => {
            clearTimeout(timer);
            reject(error);
          },
        });
        send({ id, method, params });
      });
    },
    async close() {
      child.stdin.end();
      const timer = setTimeout(() => child.kill(), 10000);
      await exited;
      clearTimeout(timer);
    },
  };
}

// Random ids, timestamps and the temporary folder change between runs. Replace them with
// stable values of the same shape so repeated runs give the same counts.
function normalizer(temporary) {
  const seen = new Map();
  const stable = (value, shape) => {
    if (!seen.has(value)) {
      const digest = createHash('sha256').update('id-' + seen.size).digest('hex');
      seen.set(value, shape(digest));
    }
    return seen.get(value);
  };
  const uuid = (d) => `${d.slice(0, 8)}-${d.slice(8, 12)}-4${d.slice(13, 16)}-a${d.slice(17, 20)}-${d.slice(20, 32)}`;
  return (text) =>
    text
      .replaceAll(temporary, '/Users/researcher/review')
      .replace(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gu, (v) => stable(v, uuid))
      .replace(/("workspace":")([A-Za-z0-9_-]{22})(")/gu, (_, a, v, b) =>
        a + stable(v, (d) => Buffer.from(d, 'hex').toString('base64url').slice(0, 22)) + b
      )
      .replace(/("run":")([A-Za-z0-9_-]{12})(")/gu, (_, a, v, b) =>
        a + stable(v, (d) => Buffer.from(d, 'hex').toString('base64url').slice(0, 12)) + b
      )
      .replace(/(citation-review-)([a-f0-9]{8})\b/gu, (_, a, v) => a + stable(v, (d) => d.slice(0, 8)))
      .replace(/\b1[6-9]\d{11}\b/gu, '1800000000000');
}

function tokenizer(python) {
  const code =
    'import json,sys,tiktoken\n' +
    'encoding=tiktoken.get_encoding("o200k_base")\n' +
    'print(json.dumps([len(encoding.encode(t,disallowed_special=())) for t in json.load(sys.stdin)]))';
  return (texts) => {
    const result = spawnSync(python, ['-I', '-c', code], {
      input: JSON.stringify(texts),
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    if (result.status === 0) return { name: 'o200k_base (tiktoken)', counts: JSON.parse(result.stdout) };
    process.stderr.write('tiktoken is unavailable. Using an estimate.\n');
    return {
      name: 'estimate: UTF-8 bytes / 4 (tiktoken unavailable)',
      counts: texts.map((text) => Math.ceil(Buffer.byteLength(text) / 4)),
    };
  };
}

export function measure(transcript, count) {
  const texts = [
    transcript.static.skill,
    transcript.static.instructions,
    transcript.static.tools,
    ...transcript.calls.flatMap((call) => [call.arguments, call.result]),
    ...Object.values(transcript.references),
  ];
  const { name, counts } = count(texts);
  const [skill, instructions, tools] = counts;
  const fixed = skill + instructions + tools;
  let context = fixed;
  let cumulative = 0;
  let requests = 0;
  let responses = 0;
  const actions = {};
  for (const [index, call] of transcript.calls.entries()) {
    const request = counts[3 + index * 2];
    const response = counts[4 + index * 2];
    cumulative += context; // The model reads everything before it writes this call.
    context += request + response;
    requests += request;
    responses += response;
    const entry = (actions[call.label] ??= { calls: 0, arguments: 0, results: 0 });
    entry.calls++;
    entry.arguments += request;
    entry.results += response;
  }
  cumulative += context; // The final turn that reports to the user.
  const references = Object.fromEntries(
    Object.keys(transcript.references).map((file, index) => [file, counts[3 + transcript.calls.length * 2 + index]])
  );
  return {
    tokenizer: name,
    static: { skill, server_instructions: instructions, tool_list: tools, total: fixed },
    tool_calls: transcript.calls.length,
    request_argument_tokens: requests,
    response_text_tokens: responses,
    payload_tokens: fixed + requests + responses,
    cumulative_input_tokens: cumulative,
    by_action: actions,
    reference_files_not_in_totals: references,
  };
}

async function main() {
  const { values } = parseArgs({
    options: {
      server: { type: 'string' },
      out: { type: 'string' },
      flow: { type: 'string', default: 'tools-0.2' },
      project: { type: 'string', default: join(repository, 'classroom/project') },
      python: { type: 'string', default: process.env.TOKEN_PYTHON ?? 'python3' },
      label: { type: 'string', default: '' },
    },
  });
  const flow = flows[values.flow];
  if (!values.server || !values.out || !flow)
    throw new Error('Pass --server, --out and a --flow from: ' + Object.keys(flows).join(', '));
  const started = Date.now();
  const server = resolve(values.server);
  const out = resolve(values.out);
  await mkdir(out, { recursive: true });
  // The skill that ships next to this server build.
  const skills = join(dirname(dirname(server)), 'skills');
  const [skillName, ...more] = await readdir(skills);
  if (more.length) throw new Error('Expected one skill folder');
  const skill = await readFile(join(skills, skillName, 'SKILL.md'), 'utf8');
  const referenceFolder = join(skills, skillName, 'references');
  const references = {};
  for (const file of (await readdir(referenceFolder).catch(() => [])).sort())
    references[file] = await readFile(join(referenceFolder, file), 'utf8');

  const temporary = await mkdtemp(join(await realpath(tmpdir()), 'citation-tokens-'));
  try {
    const home = join(temporary, 'home');
    const project = join(temporary, 'project');
    await cp(resolve(values.project), project, { recursive: true });
    await mkdir(home);
    const env = {
      PATH: process.env.PATH,
      HOME: home,
      USERPROFILE: home,
      CODEX_HOME: join(home, '.codex'),
      XDG_CONFIG_HOME: join(home, '.config'),
      APPDATA: join(home, 'AppData/Roaming'),
      LOCALAPPDATA: join(home, 'AppData/Local'),
      TMPDIR: process.env.TMPDIR ?? '',
    };
    await flow.setup({ server, project, env });
    const client = connect(server, env, temporary);
    const calls = [];
    let initialized;
    let listed;
    let coverage;
    try {
      initialized = await client.request('initialize', {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'token-benchmark', version: '1' },
      });
      client.notify('notifications/initialized');
      listed = await client.request('tools/list', {});
      const call = async (name, args) => {
        const result = await client.request('tools/call', { name, arguments: args });
        const text = result.content.map((item) => item.text ?? '').join('');
        const label = args.action ? `${args.action}${args.args ? '' : ' (help)'}` : name;
        calls.push({ name, label, arguments: JSON.stringify(args), result: text });
        if (result.isError) throw new Error(`${label} failed: ${text}`);
        return JSON.parse(text);
      };
      const peek = async (name, args) => {
        const result = await client.request('tools/call', { name, arguments: args });
        if (result.isError) throw new Error(name + ' failed: ' + result.content[0]?.text);
        return JSON.parse(result.content[0].text);
      };
      coverage = await flow.run({ call, peek, project });
    } finally {
      await client.close();
    }
    checkCoverage(coverage);
    const verified = coverage.length;
    // The server has exited: check what it actually stored.
    const records = await verifyRecords(project, task.judgments);
    checkCoverage(records);

    const transcript = {
      static: {
        skill,
        instructions: initialized.instructions ?? '',
        tools: JSON.stringify(listed),
      },
      references,
      calls,
    };
    await writeFile(join(out, 'transcript.json'), JSON.stringify(transcript, null, 2) + '\n');
    const normal = normalizer(temporary);
    const counted = {
      ...transcript,
      calls: calls.map((entry) => ({ ...entry, arguments: normal(entry.arguments), result: normal(entry.result) })),
    };
    const results = {
      label: values.label,
      flow: values.flow,
      server: initialized.serverInfo,
      server_file: basename(dirname(dirname(server))) + '/server/index.mjs',
      node: process.versions.node,
      ...measure(counted, tokenizer(values.python)),
      coverage: {
        citations_judged: coverage.length,
        with_verified_quote: verified,
        checked_in_database: records.length,
        rows: coverage,
      },
      note: flow.note,
      seconds: Math.round((Date.now() - started) / 100) / 10,
    };
    await writeFile(join(out, 'results.json'), JSON.stringify(results, null, 2) + '\n');
    const { coverage: _, by_action, ...summary } = results;
    const checked = `${verified}/${verified} verified, ${records.length} checked in the database`;
    process.stdout.write(JSON.stringify({ ...summary, coverage: checked }, null, 2) + '\n');
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
