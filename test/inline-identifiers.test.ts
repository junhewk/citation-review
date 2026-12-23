// The product promise, end to end: write the DOI or PMID in the manuscript, and the rest is
// done in chat. No reference file, no style file, no manual metadata. The network is a
// preloaded stand-in, so nothing leaves the computer.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { sha } from '../src/core/common.js';
import { archive, bytes, pack, utf8 } from '../src/documents/xml.js';
import { listening, pdf, temporary } from './synthetic.js';

const entry = fileURLToPath(new URL('index.mjs', import.meta.url));

const papers = [
  {
    doi: '10.5555/alpha.1',
    pmid: '40000001',
    title: 'Chlorhexidine rinse and plaque in adults',
    family: 'Kim',
    year: '2021',
    journal: 'Journal of Synthetic Dentistry',
    lines: [
      'A 0.12% chlorhexidine rinse reduced plaque scores by 31% at 4 weeks in 84 adults.',
      'No serious adverse events were reported during the trial.',
      'Participants rinsed twice daily under unsupervised conditions.',
    ],
  },
  {
    doi: '10.5555/beta.2',
    pmid: '40000002',
    title: 'Fluoride varnish for young children',
    family: 'Park',
    year: '2020',
    journal: 'Synthetic Pediatric Dentistry',
    lines: [
      'Fluoride varnish was applied every 6 months to 240 children aged 3 to 6 years.',
      'Caries increment did not differ between the groups after 24 months.',
      'Follow-up was completed by 211 children.',
    ],
  },
  {
    doi: '10.5555/gamma.3',
    pmid: null,
    title: 'Probiotic lozenges and gingival bleeding',
    family: 'Lee',
    year: '2022',
    journal: 'Synthetic Periodontology',
    lines: [
      'Probiotic lozenges lowered bleeding on probing from 42% to 28% over 8 weeks.',
      'The placebo group showed little change over the same period.',
    ],
  },
];

const manuscript = [
  '0.12% 클로르헥시딘 양치액은 4주 후 치태 지수를 31% 줄였다[DOI 10.5555/alpha.1].',
  '불소 바니시는 아동의 우식 증가를 줄였다[PMID 40000002].',
  '프로바이오틱스 정제는 잇몸 출혈을 감소시켰다[https://doi.org/10.5555/gamma.3].',
  '두 연구는 4주 이상 관찰하였다[PMID 40000001, 40000002].',
];

const network = `
import { appendFileSync, readFileSync } from 'node:fs';
const papers = JSON.parse(readFileSync(process.env.MOCK_PAPERS, 'utf8'));
const log = (line) => appendFileSync(process.env.MOCK_LOG, JSON.stringify(line) + '\\n');
const reply = (body, type) => new Response(body, { status: 200, headers: { 'content-type': type } });
const author = (paper) =>
  '<Author><LastName>' + paper.family + '</LastName><ForeName>Ji</ForeName><Initials>J</Initials></Author>';
const article = (paper) =>
  '<PubmedArticle><MedlineCitation><PMID>' + paper.pmid + '</PMID><Article><Journal><JournalIssue>' +
  '<Volume>12</Volume><Issue>3</Issue><PubDate><Year>' + paper.year + '</Year><Month>Mar</Month></PubDate>' +
  '</JournalIssue><Title>' + paper.journal + '</Title><ISOAbbreviation>' + paper.journal +
  '</ISOAbbreviation></Journal><ArticleTitle>' + paper.title + '</ArticleTitle><Pagination><MedlinePgn>101-9' +
  '</MedlinePgn></Pagination><AuthorList>' + author(paper) + '</AuthorList><Language>eng</Language>' +
  '<PublicationTypeList><PublicationType>Journal Article</PublicationType></PublicationTypeList></Article>' +
  '</MedlineCitation><PubmedData><ArticleIdList><ArticleId IdType="doi">' + paper.doi +
  '</ArticleId></ArticleIdList></PubmedData></PubmedArticle>';
globalThis.fetch = async (input, init) => {
  const target = new URL(String(input));
  log({ url: target.href, agent: init?.headers?.['User-Agent'] });
  if (target.hostname === 'api.crossref.org') {
    const paper = papers.find((item) => target.pathname === '/works/' + encodeURIComponent(item.doi));
    if (!paper) return new Response('', { status: 404 });
    return reply(JSON.stringify({ status: 'ok', message: {
      DOI: paper.doi, type: 'journal-article', title: [paper.title],
      author: [{ family: paper.family, given: 'Ji' }],
      'container-title': [paper.journal], 'short-container-title': [paper.journal],
      volume: '12', issue: '3', page: '101-109', published: { 'date-parts': [[Number(paper.year), 3]] } } }),
      'application/json');
  }
  if (target.hostname === 'eutils.ncbi.nlm.nih.gov') {
    if (target.pathname.endsWith('esearch.fcgi')) {
      const doi = (target.searchParams.get('term') ?? '').replace(/\\[AID\\]$/, '');
      const idlist = papers.filter((item) => item.pmid && item.doi === doi).map((item) => item.pmid);
      return reply(JSON.stringify({ esearchresult: { idlist } }), 'application/json');
    }
    const ids = (target.searchParams.get('id') ?? '').split(',');
    const found = papers.filter((item) => ids.includes(item.pmid));
    return reply('<?xml version="1.0"?><PubmedArticleSet>' + found.map(article).join('') +
      '</PubmedArticleSet>', 'text/xml');
  }
  throw new Error('unexpected network request ' + target.href);
};
`;

const paragraph = (value: string) =>
  '<w:p><w:r><w:t xml:space="preserve">' + value + '</w:t></w:r></w:p>';

/** A project with only a manuscript and PDFs, plus the stand-in network beside it. */
async function project(base: string) {
  const root = join(base, 'project');
  await mkdir(join(root, 'pdfs'), { recursive: true });
  await writeFile(
    join(root, 'paper.docx'),
    pack({
      '[Content_Types].xml': bytes('<Types/>'),
      'word/document.xml': bytes(
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
          manuscript.map(paragraph).join('') +
          '</w:body></w:document>'
      ),
    })
  );
  for (const [index, paper] of papers.entries())
    await writeFile(
      join(root, 'pdfs', 'paper' + (index + 1) + '.pdf'),
      pdf(paper.title, [paper.family + ' J, ' + paper.year, 'doi:' + paper.doi, ...paper.lines], 2, [
        'The authors declare no competing interests.',
      ])
    );
  await writeFile(join(base, 'network.mjs'), network);
  await writeFile(join(base, 'papers.json'), JSON.stringify(papers));
  const env = {
    ...process.env,
    HOME: join(base, 'home'),
    USERPROFILE: join(base, 'home'),
    CODEX_HOME: join(base, 'codex'),
    CITATION_REVIEW_CONFIG_DIR: join(base, 'config'),
    MOCK_PAPERS: join(base, 'papers.json'),
    MOCK_LOG: join(base, 'requests.log'),
  };
  const preload = ['--import', pathToFileURL(join(base, 'network.mjs')).href];
  return { root, env, preload };
}

type Call = (tool: string, args: object) => Promise<any>;

async function scenario(base: string, root: string, call: Call) {
  const original = await readFile(join(root, 'paper.docx'));
  const first = await call('review', { project_dir: root, manuscript: 'paper.docx', pdf_dir: 'pdfs' });
  assert.equal(first.total, 5, JSON.stringify(first));
  assert.equal(first.open, 5, JSON.stringify(first));
  assert.equal(first.unresolved, undefined, JSON.stringify(first));
  assert.equal(first.refs.length, 3);
  assert.deepEqual(
    first.refs.map((item: string[]) => item[1]),
    ['pdfs/paper1.pdf', 'pdfs/paper2.pdf', 'pdfs/paper3.pdf']
  );
  const item = (c: number) => first.items.find((value: any) => value.c === c);
  const passage = (c: number, text: string) => item(c).p.find((value: any[]) => value[2].includes(text))?.[0];
  assert.match(item(1).claim, /클로르헥시딘/u);
  assert.doesNotMatch(item(1).claim, /10\.5555/u);
  assert(passage(1, 'reduced plaque scores by 31%'), JSON.stringify(item(1)));
  assert(passage(3, 'lowered bleeding on probing'), JSON.stringify(item(3)));

  const more = await call('evidence', { run: first.run, items: [{ c: 2, q: ['caries increment'] }] });
  const [found] = more.results;
  assert(found.search, JSON.stringify(found));
  // The answering sentence already came with the claim, so the search names it by id only.
  const increment = item(2).p.find((value: any[]) => value[2].includes('did not differ'));
  assert(increment, JSON.stringify(item(2)));
  assert(found.seen?.includes(increment[0]), JSON.stringify(found));
  assert(found.p.every((value: any[]) => value[0] !== increment[0]), JSON.stringify(found));

  const saved = await call('record', {
    run: first.run,
    rev: first.rev,
    items: [
      { c: 1, verdict: 'supports', reason: '31% 감소를 4주에 보고했다.', passages: [passage(1, '31%')] },
      {
        c: 2,
        verdict: 'contradicts',
        reason: '우식 증가에 차이가 없었다.',
        passages: [increment[0]],
        issues: ['comparison_mismatch'],
      },
      { c: 3, verdict: 'supports', reason: '출혈이 42%에서 28%로 줄었다.', passages: [passage(3, 'lowered')] },
      {
        c: 4,
        verdict: 'supports',
        reason: '4주 결과를 보고했다.',
        quotes: [{ page: 1, quote: 'reduced plaque scores by 31% at 4 weeks in 84 adults' }],
      },
      {
        c: 5,
        verdict: 'partial',
        reason: '6개월 간격 도포이며 24개월 관찰이다.',
        quotes: [{ page: 1, quote: 'after 24 months' }],
      },
    ],
  });
  assert.equal(saved.saved, 5, JSON.stringify(saved));
  assert.equal(saved.open, 0);
  assert.equal(saved.unverified, undefined);
  // Sending the same batch again changes nothing.
  assert.equal(
    (
      await call('record', {
        run: first.run,
        rev: saved.rev,
        items: [{ c: 1, verdict: 'supports', reason: '31% 감소를 4주에 보고했다.', passages: [passage(1, '31%')] }],
      })
    ).saved,
    0
  );

  const exported = await call('export', { run: first.run, rev: saved.rev });
  assert.equal(exported.numbering, 'renumbered', JSON.stringify(exported));
  assert.equal(exported.references, 3);
  assert.deepEqual(exported.verdicts, { supports: 3, contradicts: 1, partial: 1 });
  assert.equal(exported.unresolved, undefined);
  const copy = exported.files.find((file: string) => file.endsWith('.docx'));
  const list = exported.files.find((file: string) => file.endsWith('.ris'));
  assert(copy.startsWith('output/') && list.startsWith('output/'), JSON.stringify(exported));
  const xml = utf8(archive(await readFile(join(root, copy)))['word/document.xml']!);
  const lines = [...xml.matchAll(/<w:p>(.*?)<\/w:p>/gsu)].map(([, value]) =>
    [...value!.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/gu)].map((match) => match[1]).join('')
  );
  assert.equal(lines[0], manuscript[0]!.replace('[DOI 10.5555/alpha.1]', '[1]'));
  assert.equal(lines[1], manuscript[1]!.replace('[PMID 40000002]', '[2]'));
  assert.equal(lines[2], manuscript[2]!.replace('[https://doi.org/10.5555/gamma.3]', '[3]'));
  assert.match(lines[3]!, /관찰하였다\[1,\s?2\]\.$/u);
  const references = lines.slice(lines.indexOf('References') + 1);
  assert.equal(references.length, 3, lines.join('\n'));
  assert.match(references[0]!, /^\[1\] Kim J.*Chlorhexidine rinse and plaque in adults.*Journal of Synthetic Dentistry.*2021/u);
  assert.match(references[1]!, /^\[2\] Park J.*Fluoride varnish/u);
  assert.match(references[2]!, /^\[3\] Lee J.*Probiotic lozenges/u);
  assert.match(await readFile(join(root, list), 'utf8'), /DO {2}- 10\.5555\/gamma\.3/u);
  assert.equal(sha(await readFile(join(root, 'paper.docx'))), sha(original), 'the original is untouched');

  const report = JSON.parse(await readFile(join(root, exported.report), 'utf8'));
  assert.equal(report.judged_by, 'chat agent; not a human approval');
  assert.equal(report.claims.length, 5);
  assert.equal(report.claims[1].verdict, 'contradicts');
  assert.match(report.claims[1].evidence[0].quote, /did not differ/u);
  // Asking again returns the same files instead of writing new ones.
  assert.deepEqual(await call('export', { run: first.run, rev: saved.rev }), exported);
  assert.equal((await readdir(join(root, 'output'))).length, 3);

  // Only identifiers left the computer, with a generic client name.
  const requests = (await readFile(join(base, 'requests.log'), 'utf8'))
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as { url: string; agent: string });
  assert(requests.length > 0);
  for (const { url, agent } of requests) {
    const target = new URL(url);
    const sent =
      target.hostname === 'api.crossref.org'
        ? [decodeURIComponent(target.pathname.replace('/works/', ''))]
        : [target.searchParams.get('term')?.replace(/\[AID\]$/u, ''), target.searchParams.get('id')].filter(Boolean);
    for (const value of sent) assert.match(value!, /^(?:10\.5555\/[a-z]+\.\d|\d{8}(?:,\d{8})*)$/u, url);
    assert.doesNotMatch(url, /mailto|email|paper\.docx|%ED|Chlorhexidine|varnish/iu);
    assert.match(agent, /^citation-review\/\d+\.\d+\.\d+$/u);
  }
}

async function stdio(env: NodeJS.ProcessEnv, preload: string[], work: (call: Call) => Promise<void>) {
  const child = spawn(process.execPath, [...preload, entry], { env, stdio: 'pipe' });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (value) => (stderr += value));
  const pending = new Map<number, (value: any) => void>();
  createInterface({ input: child.stdout }).on('line', (line) => {
    const reply = JSON.parse(line) as { id: number; result: unknown };
    pending.get(reply.id)?.(reply);
  });
  let sequence = 0;
  const request = (method: string, params: object) =>
    new Promise<any>((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => reject(new Error(method + ' timed out\n' + stderr)), 40_000);
      pending.set(id, (value) => {
        clearTimeout(timer);
        resolve(value);
      });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  try {
    await request('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const listed = await request('tools/list', {});
    assert.deepEqual(
      listed.result.tools.map((tool: { name: string }) => tool.name),
      ['review', 'evidence', 'record', 'export', 'manage']
    );
    await work(async (name, args) => {
      const reply = await request('tools/call', { name, arguments: args });
      const value = JSON.parse(reply.result.content[0].text);
      assert.notEqual(reply.result.isError, true, name + ': ' + JSON.stringify(value) + '\n' + stderr);
      return value;
    });
  } finally {
    child.stdin.end();
    await ended(child);
  }
}

const ended = (child: ChildProcess) =>
  child.exitCode !== null || child.signalCode !== null
    ? Promise.resolve()
    : new Promise<void>((resolve) => child.once('exit', () => resolve()));

async function http(base: string, env: NodeJS.ProcessEnv, preload: string[], work: (call: Call) => Promise<void>) {
  const settings = join(base, 'settings');
  await mkdir(settings, { mode: 0o700 });
  const token = 'cd'.repeat(32);
  await writeFile(join(settings, 'http.token'), token + '\n', { mode: 0o600 });
  const child = spawn(process.execPath, [...preload, entry, 'serve', '--config-dir', settings, '--port', '0'], {
    env,
    stdio: 'pipe',
  });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (value) => (stderr += value));
  try {
    const port = await listening(child);
    const url = 'http://127.0.0.1:' + port + '/mcp';
    let session = '';
    let sequence = 0;
    const rpc = async (method: string, params: object, notify = false) => {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
          ...(session ? { 'Mcp-Session-Id': session } : {}),
        },
        body: JSON.stringify({ jsonrpc: '2.0', ...(notify ? {} : { id: ++sequence }), method, params }),
      });
      session = response.headers.get('mcp-session-id') ?? session;
      return notify ? null : ((await response.json()) as any);
    };
    await rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    await rpc('notifications/initialized', {}, true);
    await work(async (name, args) => {
      const reply = await rpc('tools/call', { name, arguments: args });
      const value = JSON.parse(reply.result.content[0].text);
      assert.notEqual(reply.result.isError, true, name + ': ' + JSON.stringify(value) + '\n' + stderr);
      return value;
    });
  } finally {
    child.kill('SIGTERM');
    await ended(child);
  }
}

test('a manuscript with only DOI and PMID markers is reviewed and exported over stdio', async () => {
  await temporary('citation-review-inline-', async (base) => {
    const { root, env, preload } = await project(base);
    await stdio(env, preload, (call) => scenario(base, root, call));
  });
});

test('the same manuscript over the HTTP service', async () => {
  await temporary('citation-review-inline-http-', async (base) => {
    const { root, env, preload } = await project(base);
    await http(base, env, preload, (call) => scenario(base, root, call));
  });
});
