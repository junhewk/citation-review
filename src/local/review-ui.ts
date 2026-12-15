import { reviewStyle } from './review-style.js';
import { execFile } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { ensure, failure, id, clean, limit } from '../core/common.js';
import { defaultHome } from '../core/files.js';
import { Engine } from '../core/engine.js';
import type { Grant, GrantRole } from '../storage/store.js';
import { assessmentSchema, statuses, type ReviewInput } from '../verification/audit.js';

const TOKEN_LIFETIME = 10 * 60 * 1000;
const roles = ['library', 'manuscript', 'output', 'style', 'references', 'note'] as const;
const label: Record<GrantRole, string> = {
  library: 'PDF 폴더',
  manuscript: '원고 파일',
  output: '출력 폴더',
  style: '투고규정 및 연구실 기준',
  references: '서지 파일',
  note: '문헌 노트',
};
const actions = ['approve', 'exception', 'exclude', 'hold', 'revise'] as const;
const secret = () => randomBytes(24).toString('base64url');
const html = (item: unknown) =>
  clean(String(item ?? ''))
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;');
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const input = (name: string, value: string) =>
  '<input type="hidden" name="' + html(name) + '" value="' + html(value) + '">';
const labels: Record<string, string> = {
  approve: '승인',
  exception: '사유를 기록하고 예외 승인',
  exclude: '제외',
  hold: '보류',
  revise: '수정 요청',
  supports: '지지',
  partial: '부분 지지',
  contradicts: '상충',
  not_found: '근거 미발견',
  uncertain: '판단 유보',
  other: '기타',
  abstract: '초록',
  methods: '방법',
  results: '결과',
  discussion: '논의',
  table_figure: '표 또는 그림',
  full_text: '원문 확보',
  full_text_missing: '원문 미확보',
  bibliography_only: '서지만 확인',
  abstract_only: '초록만 확보',
  ambiguous_pdf: 'PDF 판본 선택 필요',
  retracted_version: '철회된 판본',
  new_claim: '새 주장',
  protected_location: '보호된 위치',
  causal_overstatement: '인과관계 과장',
  needs_review: '검토 대기',
  approved: '승인 완료',
  exported: '내보내기 완료',
  claim_and_evidence_unchanged: '주장과 근거 유지',
  full_text_availability_changed: '원문 확보 상태 변경',
  publication_status_unchecked: '출판 상태 외부 미조회',
  index_incomplete: '색인 미완료',
  visual_check: '원문과 눈으로 대조 필요',
  empty_or_image: '빈 쪽 또는 이미지',
  text: '텍스트',
};
const describe = (item: string) => labels[item] ?? item.replaceAll('_', ' ');
const options = (items: readonly string[]) =>
  items.map((item) => '<option value="' + html(item) + '">' + html(describe(item)) + '</option>').join('');
const button = (text: string) => '<button type="submit">' + html(text) + '</button>';
const form = (target: string, csrf: string, fields: string) =>
  '<form method="post" action="' + target + '">' + input('csrf', csrf) + fields + '</form>';
type Mode =
  | { kind: 'setup' }
  | { kind: 'review'; auditId: string }
  | { kind: 'link'; versionId?: string; hash?: string };
type Session = { server: Server; timer: ReturnType<typeof setTimeout> };
export type BrowserLauncher = (url: string) => Promise<void>;

function safeHeaders(response: ServerResponse, referrerPolicy: 'same-origin' | 'no-referrer' = 'same-origin') {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Referrer-Policy', referrerPolicy);
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
  );
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
}

function send(response: ServerResponse, status: number, title: string, body: string) {
  safeHeaders(response);
  response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(
    '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' +
      html(title) +
      ' | med-ref</title><style>' +
      reviewStyle +
      '</style><header class="masthead"><strong>med-ref</strong><span>로컬 검토 / 10분 후 만료</span></header>' +
      '<main><h1>' +
      html(title) +
      '</h1>' +
      body +
      '</main></html>'
  );
}

function banner(text?: string) {
  return text ? '<p role="status">' + html(text) + '</p>' : '';
}

function launchBrowser(url: string) {
  return new Promise<void>((resolve, reject) => {
    const files: Record<string, [string, string[]]> = {
      darwin: ['/usr/bin/open', [url]],
      win32: [join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe'), [url]],
      linux: ['/usr/bin/xdg-open', [url]],
    };
    const spec = files[process.platform];
    if (!spec) {
      reject(new Error('browser_unavailable'));
      return;
    }
    execFile(spec[0], spec[1], { windowsHide: true, timeout: 15000 }, (error) => {
      if (error && !(process.platform === 'win32' && error.code === 1)) reject(error);
      else resolve();
    });
  });
}

async function body(request: IncomingMessage) {
  ensure(
    request.headers['content-type']?.split(';')[0] === 'application/x-www-form-urlencoded',
    'invalid_form',
    'Submit the local review form.'
  );
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    ensure(size <= 2 * 1024 * 1024, 'form_limit', 'Save a smaller set of review decisions.');
    chunks.push(Buffer.from(chunk));
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
}
const text = (data: URLSearchParams, key: string) => data.get(key)?.trim() ?? '';
const integer = (data: URLSearchParams, key: string, fallback: number, max: number) => {
  const raw = data.get(key);
  if (raw === null || raw === '') return fallback;
  const value = Number(raw);
  ensure(
    Number.isInteger(value) && value >= 0 && value <= max,
    'invalid_number',
    'Enter a valid page number or offset.'
  );
  return value;
};

export class LocalUI {
  private readonly sessions = new Map<string, Session>();
  constructor(
    private readonly getEngine: (create?: boolean) => Promise<Engine>,
    private readonly openBrowser: BrowserLauncher = launchBrowser
  ) {}

  async open(mode: Mode) {
    ensure(this.sessions.size < 8, 'too_many_local_windows', 'Close an existing med-ref window and retry.');
    if (mode.kind === 'review') (await this.getEngine()).audits.audit(mode.auditId);
    const sessionId = id();
    const bootstrap = secret(),
      cookie = secret(),
      csrf = secret();
    const cookieName = 'medref_' + sessionId.replaceAll('-', '');
    let used = false;
    let origin = '';
    const close = () => {
      const session = this.sessions.get(sessionId);
      if (session) clearTimeout(session.timer);
      this.sessions.delete(sessionId);
      server.close();
      server.closeIdleConnections();
    };
    const server = createServer(
      { requestTimeout: 15000, headersTimeout: 6000, maxHeaderSize: 16000 },
      (request, response) => {
        void this.route(request, response, mode, {
          origin,
          cookieName,
          cookie,
          csrf,
          bootstrap,
          redeem: () => {
            if (used) return false;
            used = true;
            return true;
          },
          close,
        }).catch((error) => {
          if (!response.headersSent) {
            const issue = failure(error);
            send(
              response,
              400,
              '요청을 처리하지 못했습니다',
              banner(issue.code.replaceAll('_', ' ') + '. ' + issue.recovery) +
                '<p><a href="/">이전 화면으로 돌아가기</a></p>'
            );
          } else response.end();
        });
      }
    );
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address();
    ensure(address && typeof address !== 'string', 'local_window_failed', 'Retry the local review window.');
    origin = 'http://127.0.0.1:' + address.port;
    const timer = setTimeout(close, TOKEN_LIFETIME);
    timer.unref();
    this.sessions.set(sessionId, { server, timer });
    try {
      await this.openBrowser(origin + '/open/' + bootstrap);
    } catch {
      close();
      ensure(false, 'local_browser_unavailable', 'Open setup from a desktop session with a default browser.');
    }
    return {
      session_id: sessionId,
      expires_in_seconds: TOKEN_LIFETIME / 1000,
      state: 'local_window_open',
      next: mode.kind === 'review' ? 'get_review_status' : 'setup_status',
    };
  }

  async close() {
    const sessions = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.all(
      sessions.map(({ server, timer }) => {
        clearTimeout(timer);
        return new Promise<void>((resolve) => {
          server.close(() => resolve());
          server.closeAllConnections();
        });
      })
    );
  }

  private async route(
    request: IncomingMessage,
    response: ServerResponse,
    mode: Mode,
    session: {
      origin: string;
      cookieName: string;
      cookie: string;
      csrf: string;
      bootstrap: string;
      redeem(): boolean;
      close(): void;
    }
  ) {
    const endpoint = new URL(session.origin);
    ensure(
      request.socket.remoteAddress === '127.0.0.1' &&
        request.headers.host === endpoint.host &&
        !request.headers['x-forwarded-host'] &&
        !request.headers.forwarded,
      'invalid_local_origin',
      'Open the window started by med-ref.'
    );
    const target = new URL(request.url ?? '/', session.origin);
    ensure(target.origin === session.origin, 'invalid_local_origin', 'Open the window started by med-ref.');
    if (request.method === 'GET' && target.pathname.startsWith('/open/')) {
      ensure(
        same(target.pathname.slice(6), session.bootstrap) && session.redeem(),
        'invalid_local_session',
        'Open a fresh window from med-ref.'
      );
      safeHeaders(response, 'no-referrer');
      response.setHeader(
        'Set-Cookie',
        session.cookieName +
          '=' +
          session.cookie +
          '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
          TOKEN_LIFETIME / 1000
      );
      response.writeHead(303, { Location: '/' }).end();
      return;
    }
    const cookies = (request.headers.cookie ?? '').split(/;\s*/u);
    ensure(
      cookies.some((item) => same(item, session.cookieName + '=' + session.cookie)),
      'invalid_local_session',
      'Open a fresh window from med-ref.'
    );
    const csrf = session.csrf;
    if (request.method === 'GET') {
      if (mode.kind === 'setup') {
        if (target.pathname === '/style') {
          const engine = await this.getEngine();
          const grant = engine.store.grant(text(target.searchParams, 'grant'), 'style');
          const file = await import('../core/files.js').then((module) =>
            module.stableFile(grant.path, 12 * 1024 * 1024)
          );
          const page = integer(target.searchParams, 'page', 1, 20000);
          const isPdf = grant.path.toLowerCase().endsWith('.pdf');
          const pdf = isPdf ? await engine.extractor.extract(file.bytes) : null;
          const displayed = pdf?.pages[page - 1]?.raw ?? (isPdf ? '' : file.bytes.toString('utf8'));
          send(
            response,
            200,
            '투고규정 및 연구실 기준',
            '<pre>' + html(limit(displayed, 18000)) + '</pre><p><a href="/">설정으로 돌아가기</a></p>'
          );
          return;
        }
        await this.setup(response, csrf);
      } else if (mode.kind === 'link') {
        await this.links(response, csrf, mode, target.searchParams);
      } else if (target.pathname === '/context') {
        await this.context(response, mode.auditId, target.searchParams);
      } else {
        await this.report(response, csrf, mode.auditId, integer(target.searchParams, 'offset', 0, 100000));
      }
      return;
    }
    ensure(
      request.method === 'POST' &&
        request.headers.origin === session.origin &&
        (!request.headers['sec-fetch-site'] || request.headers['sec-fetch-site'] === 'same-origin'),
      'invalid_local_origin',
      'Submit the form in the local review window.'
    );
    const data = await body(request);
    ensure(same(text(data, 'csrf'), csrf), 'invalid_local_session', 'Reload the local review window.');
    if (target.pathname === '/close') {
      safeHeaders(response);
      response.setHeader(
        'Set-Cookie',
        session.cookieName + '=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'
      );
      send(response, 200, '화면을 닫았습니다', '<p>데스크톱 앱으로 돌아가세요.</p>');
      response.once('finish', session.close);
      setImmediate(session.close);
      return;
    }
    if (mode.kind === 'setup') {
      if (target.pathname === '/initialize') {
        await this.getEngine(true);
        await this.setup(response, csrf, '공용 보관함을 만들었습니다.');
        return;
      }
      const engine = await this.getEngine();
      const role = text(data, 'role') as GrantRole;
      let message = '';
      if (target.pathname === '/grant') {
        ensure(roles.includes(role), 'invalid_role', 'Choose a supported file or folder role.');
        const grantId = await engine.localGrant(role, text(data, 'path'));
        message = label[role] + ' 접근을 허용했습니다. ID ' + grantId;
      } else if (target.pathname === '/policy') {
        engine.localPolicy({
          externalMetadata: data.has('externalMetadata'),
          publicFullText: data.has('publicFullText'),
          modelEvidence: data.has('modelEvidence'),
        });
        message = '전송 설정을 저장했습니다.';
      } else if (target.pathname === '/revoke') {
        engine.localRevoke(text(data, 'grant'));
        message = '접근 권한을 해제했습니다. 원본과 로컬 캐시, 검토 이력은 남아 있습니다.';
      } else if (target.pathname === '/backup') {
        await engine.store.snapshot();
        message = '공용 데이터 폴더의 backups에 백업을 만들었습니다.';
      } else if (target.pathname === '/metadata') {
        engine.localMetadata(JSON.parse(text(data, 'record')), text(data, 'reason'));
        message = '보관함에 서지를 추가했습니다.';
      } else ensure(false, 'unknown_action', 'Return to the setup window.');
      await this.setup(response, csrf, message);
      return;
    }
    if (mode.kind === 'link') {
      ensure(target.pathname === '/link', 'unknown_action', 'Return to the link window.');
      const engine = await this.getEngine();
      engine.localLink(
        text(data, 'version'),
        text(data, 'hash'),
        integer(data, 'first', 1, 20000),
        integer(data, 'last', 1, 20000)
      );
      await this.links(response, csrf, mode, new URLSearchParams(), '판본과 연결된 쪽 범위를 저장했습니다.');
      return;
    }
    const engine = await this.getEngine();
    const audit = engine.audits.audit(mode.auditId);
    if (target.pathname === '/edition') {
      const citation = text(data, 'citation');
      ensure(
        engine.audits.cite(citation).audit_id === audit.id,
        'invalid_citation',
        'Choose an edition from this audit.'
      );
      engine.audits.selectVersion(citation, text(data, 'version'));
      send(
        response,
        200,
        '판본을 선택했습니다',
        '<p>선택을 적용하려면 대조를 다시 시작하세요.</p>' + form('/close', csrf, button('닫기'))
      );
      return;
    }
    ensure(target.pathname === '/review', 'unknown_action', 'Return to the review window.');
    const actor = text(data, 'actor');
    ensure(
      actor.length > 0 && actor.length <= 120,
      'reviewer_required',
      'Enter your name or reviewer identifier.'
    );
    const inputs: ReviewInput[] = [];
    for (const row of engine.audits.citations(audit.id)) {
      const action = text(data, 'action-' + row.id) as ReviewInput['action'];
      if (!action) continue;
      ensure(
        actions.includes(action),
        'invalid_review_selection',
        'Choose a decision from the listed actions.'
      );
      const reason = text(data, 'reason-' + row.id);
      ensure(reason.length <= 1500, 'review_reason_limit', 'Keep the reason under 1500 characters.');
      const status = text(data, 'assessment-' + row.id);
      const quote = text(data, 'quote-' + row.id);
      const assessment = status
        ? assessmentSchema.parse({
            status,
            reason: reason || '로컬 화면에서 확인했습니다.',
            evidence: quote
              ? [
                  {
                    quote,
                    page: integer(data, 'page-' + row.id, 0, 20000),
                    start: data.get('start-' + row.id)
                      ? integer(data, 'start-' + row.id, 0, 350000)
                      : undefined,
                    section: text(data, 'section-' + row.id) || 'other',
                  },
                ]
              : [],
          })
        : undefined;
      inputs.push({ citationId: row.id, action, reason, assessment });
    }
    const finalized = text(data, 'op') === 'finalize';
    const result = await engine.audits.review(
      audit.id,
      text(data, 'fingerprint'),
      actor,
      inputs,
      finalized,
      data.has('acknowledge')
    );
    if (result.state === 'approved') {
      send(
        response,
        200,
        '내보내기를 승인했습니다',
        '<p>지금 확인한 원고와 인용, 근거, 적용 규칙에 한해 유효합니다.</p>' +
          form('/close', csrf, button('확인 화면 닫기'))
      );
    } else
      await this.report(
        response,
        csrf,
        audit.id,
        integer(data, 'offset', 0, 100000),
        '검토 내용을 저장했습니다.'
      );
  }

  private async setup(response: ServerResponse, csrf: string, message?: string) {
    const engine = await this.getEngine().catch(() => null);
    if (!engine) {
      send(
        response,
        200,
        '공용 보관함 설정',
        '<p>두 앱에서 같은 폴더를 쓰는지 확인하세요. 이미 보관함이 있다면 새로 만들지 말고 MED_REF_HOME에 기존 데이터 폴더를 지정하세요.</p>' +
          '<pre>' +
          html(defaultHome()) +
          '</pre>' +
          form('/initialize', csrf, button('이 폴더에 공용 보관함 만들기')) +
          form('/close', csrf, button('닫기'))
      );
      return;
    }
    const policy = engine.policy();
    const grants = engine.store.all<Grant & { ordinal: number }>(
      'SELECT *,ROW_NUMBER() OVER (PARTITION BY role ORDER BY created,id) ordinal FROM grants WHERE active=1 ORDER BY created,id LIMIT 200'
    );
    const offline = engine.offlineOnly();
    const checkbox = (name: string, description: string, checked: boolean) =>
      '<label><input type="checkbox" name="' +
      name +
      '"' +
      (checked ? ' checked' : '') +
      (offline && name !== 'modelEvidence' ? ' disabled' : '') +
      '> ' +
      html(description) +
      '</label>';
    const selected = grants
      .map(
        (grant) =>
          '<li><strong>' +
          html(label[grant.role]) +
          ' ' +
          grant.ordinal +
          '</strong><br><code>' +
          html(grant.path) +
          '</code><br><small>' +
          html(grant.id) +
          '</small>' +
          (grant.role === 'style' ? ' <a href="/style?grant=' + html(grant.id) + '">규정 읽기</a>' : '') +
          form('/revoke', csrf, input('grant', grant.id) + button('권한 해제')) +
          '</li>'
      )
      .join('');
    send(
      response,
      200,
      '보관함 설정',
      banner(message) +
        '<p>공용 보관함 ID ' +
        html(engine.store.about().library_id) +
        '</p>' +
        '<h2>파일 및 폴더 접근 권한</h2><p>한 번에 한 경로씩 추가하세요. 권한을 해제하면 원본과 로컬 색인, 검토 이력은 그대로 유지됩니다.</p>' +
        form(
          '/grant',
          csrf,
          '<label>용도 <select name="role">' +
            roles.map((role) => '<option value="' + role + '">' + html(label[role]) + '</option>').join('') +
            '</select></label>' +
            '<label>파일 또는 폴더의 절대 경로 <input name="path" type="text" placeholder="컴퓨터에서 경로를 복사한 뒤 여기에 붙여 넣으세요" required maxlength="3000" autocomplete="off"></label>' +
            button('접근 허용')
        ) +
        '<ul>' +
        selected +
        '</ul><h2>외부 전송 설정</h2><p><strong>이 보관함을 사용하는 두 앱과 모든 프로젝트에 적용됩니다.</strong> 한 프로젝트만 공유하려면 별도 보관함을 사용하세요.</p>' +
        (offline ? '<p>실습 보관함은 외부 서지 조회와 공개 원문 수집을 사용하지 않습니다.</p>' : '') +
        form(
          '/policy',
          csrf,
          checkbox(
            'externalMetadata',
            '서지와 출판 상태를 조회할 때 식별자와 검색어를 문헌 서비스에 보냅니다.',
            policy.externalMetadata
          ) +
            checkbox(
              'publicFullText',
              '보유하지 않은 PDF를 찾을 때 식별자로 공개 원문을 요청합니다.',
              policy.publicFullText
            ) +
            checkbox(
              'modelEvidence',
              '데스크톱 대화에 서지, 원고 일부와 PDF 근거 구절을 전달합니다.',
              policy.modelEvidence
            ) +
            button('전송 설정 저장')
        ) +
        '<details><summary>서지 직접 입력</summary>' +
        form(
          '/metadata',
          csrf,
          '<label>서지 레코드 JSON<textarea name="record" rows="7" required></textarea></label><label>출처 또는 채택 사유 <input name="reason" type="text" required></label>' +
            button('서지 저장')
        ) +
        '</details>' +
        form('/backup', csrf, button('데이터베이스 백업')) +
        form('/close', csrf, button('닫기'))
    );
  }

  private async links(
    response: ServerResponse,
    csrf: string,
    mode: Extract<Mode, { kind: 'link' }>,
    params: URLSearchParams,
    message?: string
  ) {
    const engine = await this.getEngine();
    const offset = integer(params, 'offset', 0, 100000);
    const files = engine.index.localFiles(offset, 30);
    const choices = files
      .map((file) => {
        const path = engine.index.paths(file.hash)[0];
        return (
          '<option value="' +
          file.hash +
          '"' +
          (mode.hash === file.hash ? ' selected' : '') +
          '>' +
          html((path ? path.name : 'PDF') + ' (' + file.page_count + '쪽, ' + file.status + ')') +
          '</option>'
        );
      })
      .join('');
    const version = mode.versionId ? engine.catalog.version(mode.versionId) : null;
    const next =
      files.length === 30 ? '<p><a href="/?offset=' + (offset + 30) + '">다음 PDF 목록</a></p>' : '';
    send(
      response,
      200,
      '판본과 PDF 연결',
      banner(message) +
        form(
          '/link',
          csrf,
          '<label>판본 ID <input type="text" name="version" required value="' +
            html(version?.id ?? '') +
            '"></label>' +
            (version ? '<p>' + html(version.bib.title) + '</p>' : '') +
            '<label>PDF <select name="hash" required>' +
            choices +
            '</select></label>' +
            '<label>PDF 시작 쪽 <input type="number" name="first" value="1" min="1" required></label>' +
            '<label>PDF 마지막 쪽 <input type="number" name="last" min="1" required></label>' +
            button('판본과 범위 확정')
        ) +
        next +
        form('/close', csrf, button('닫기'))
    );
  }

  private async report(
    response: ServerResponse,
    csrf: string,
    auditId: string,
    offset: number,
    message?: string
  ) {
    const engine = await this.getEngine();
    const view = engine.audits.view(auditId, offset, 24, true);
    const fp = engine.audits.fingerprint(auditId);
    const candidateLabel = (versionId: string) => {
      const version = engine.catalog.version(versionId);
      const notes = engine.catalog.records(versionId).filter((record) => record.source === 'note');
      const notePaths = notes.flatMap((record) => {
        const grant = engine.store.one<{ path: string }>(
          "SELECT path FROM grants WHERE role='note' AND id=? AND active=1",
          record.key
        );
        return grant ? [grant.path] : [];
      });
      return html([version.bib.title, ...notePaths, versionId].join(' / '));
    };
    const rows = view.checks.map((item) => {
      const row = item.citation_id;
      const findings =
        item.assessment?.quotes
          .map((span) => '<li>PDF ' + span.page + '쪽 <code>' + html(span.quote) + '</code></li>')
          .join('') ?? '';
      const relations =
        item.relation_graph
          ?.flatMap((node) =>
            node.events.map(
              (event) =>
                event.kind.replaceAll('_', ' ') +
                ' ' +
                (event.related?.value ?? '') +
                (event.detail ? ' (' + event.detail + ')' : '')
            )
          )
          .join('\n') ?? '';
      const context = item.first_page
        ? '<p><a target="_blank" rel="noopener noreferrer" href="/context?citation=' +
          row +
          '&amp;page=' +
          item.first_page +
          '">색인한 원문 보기</a></p>'
        : '';
      const edition =
        item.candidate_versions.length > 1
          ? form(
              '/edition',
              csrf,
              input('citation', row) +
                '<label>인용 위치 ' +
                item.position +
                '의 판본 <select name="version">' +
                item.candidate_versions
                  .map(
                    (candidate) =>
                      '<option value="' + candidate + '">' + candidateLabel(candidate) + '</option>'
                  )
                  .join('') +
                '</select></label>' +
                button('판본 선택 후 다시 대조')
            )
          : '';
      return {
        main:
          '<fieldset data-issue="' +
          Boolean(item.issue) +
          '"><legend>인용 위치 ' +
          item.position +
          ', 주장 ' +
          item.claim_index +
          ', 문헌 ' +
          item.reference_index +
          '</legend>' +
          '<p><strong>' +
          html(item.claim) +
          '</strong> ' +
          html(item.original) +
          '</p>' +
          '<p>' +
          html(item.bibliographic_fields?.title) +
          ' ' +
          html(item.bibliographic_fields?.authors.join(', ')) +
          ' ' +
          html(item.bibliographic_fields?.year) +
          '</p>' +
          '<p>' +
          html(
            [...new Set([item.availability, item.recheck_reason, item.issue, ...item.lookup])]
              .filter((key): key is string => !!key)
              .map(describe)
              .join(', ')
          ) +
          '</p>' +
          (relations ? '<pre>' + html(relations) + '</pre>' : '') +
          (findings ? '<ul>' + findings + '</ul>' : '') +
          context +
          (item.assessment
            ? '<p>' + html(describe(item.assessment.status) + ' ' + (item.assessment.reason ?? '')) + '</p>'
            : '') +
          (item.decision
            ? '<p>저장한 결정 ' +
              html(
                describe(item.decision.action) +
                  (item.decision.carried ? ' (이전 검토 유지)' : '') +
                  (item.decision.reason ? ' ' + item.decision.reason : '')
              ) +
              '</p>'
            : '') +
          '<details><summary>판본 및 서지 대조 내역</summary><p>' +
          html(item.edition) +
          ' / ' +
          html(item.version_id) +
          '</p>' +
          '<p>' +
          html(
            item.bibliographic_fields?.identifiers
              .map((ref) => ref.type.toUpperCase() + ' ' + ref.value)
              .join(', ')
          ) +
          '</p>' +
          '<p>' +
          html(
            item.bibliographic_fields?.sources
              .map(
                (record) =>
                  record.source +
                  ' (' +
                  new Date(record.retrieved).toISOString().slice(0, 10) +
                  ')' +
                  (record.differences.length ? ' 다른 필드 ' + record.differences.join(', ') : '')
              )
              .join(' / ')
          ) +
          '</p>' +
          '<p>PDF SHA-256 <code>' +
          html(item.blob_hash ?? '미확보') +
          '</code></p><p>' +
          html(item.context) +
          '</p></details>' +
          '<label>연구자 결정 <select name="action-' +
          row +
          '"><option value="">결정 유지</option>' +
          options(actions) +
          '</select></label>' +
          '<label>판단 근거와 사유 <textarea name="reason-' +
          row +
          '" maxlength="1500" rows="2"></textarea></label>' +
          '<details><summary>원문 대조 결과 직접 입력</summary>' +
          '<label>의미 판정 <select name="assessment-' +
          row +
          '"><option value="">기존 근거 유지</option>' +
          options(statuses) +
          '</select></label>' +
          '<label>PDF 물리 쪽 <input type="number" name="page-' +
          row +
          '" min="1"></label>' +
          '<label>발췌 시작 위치 <input type="number" name="start-' +
          row +
          '" min="0"></label>' +
          '<label>해당 쪽의 추출문과 일치하는 구절 <textarea name="quote-' +
          row +
          '" maxlength="1200" rows="3"></textarea></label>' +
          '<label>논문 내 위치 <select name="section-' +
          row +
          '">' +
          options(['other', 'abstract', 'methods', 'results', 'discussion', 'table_figure']) +
          '</select></label>' +
          '</details></fieldset>',
        edition,
      };
    });
    const prev = offset > 0 ? '<a href="/?offset=' + Math.max(0, offset - 24) + '">이전 인용</a> ' : '';
    const next = view.next_cursor !== null ? '<a href="/?offset=' + view.next_cursor + '">다음 인용</a>' : '';
    const draft = engine.localDraft(auditId);
    send(
      response,
      200,
      '원고 인용 확인표',
      banner(message) +
        '<p>' +
        html(describe(view.state)) +
        ' | ' +
        view.citations +
        '건의 주장과 인용</p>' +
        '<p>' +
        html(view.diagnostics.join(', ').replaceAll('_', ' ')) +
        '</p>' +
        '<p>원문은 새 탭에서 열립니다. 다음 화면으로 이동하기 전에 결정을 저장하세요. 내보내기 승인은 모든 위치를 확인한 뒤에만 진행하세요.</p>' +
        '<details><summary>참고문헌 미리보기</summary><p>' +
        html(draft.rules) +
        ' / ' +
        view.distinct_cited_works +
        '개 문헌</p>' +
        '<pre>' +
        html(draft.bibliography.join('\n')) +
        '</pre></details>' +
        rows.map((row) => row.edition).join('') +
        form(
          '/review',
          csrf,
          input('fingerprint', fp) +
            input('offset', String(offset)) +
            '<label>확인한 연구자 이름 또는 ID <input type="text" name="actor" required maxlength="120"></label>' +
            rows.map((row) => row.main).join('') +
            '<button name="op" value="save">결정 저장</button>' +
            '<label><input type="checkbox" name="acknowledge"> 이 판본의 인용과 예외 사유, 출판 상태의 확인 범위를 검토했습니다.</label>' +
            '<button name="op" value="finalize">현재 판본의 내보내기 승인</button>'
        ) +
        '<p>' +
        prev +
        next +
        '</p>' +
        form('/close', csrf, button('닫기'))
    );
  }

  private async context(response: ServerResponse, auditId: string, params: URLSearchParams) {
    const engine = await this.getEngine();
    const citation = text(params, 'citation');
    ensure(
      engine.audits.cite(citation).audit_id === auditId,
      'invalid_citation',
      'Use a citation from this review.'
    );
    const page = integer(params, 'page', 1, 20000);
    const start = integer(params, 'start', 0, 350000);
    const scope = engine.audits.readContext(citation, page, start, 18000, true);
    const row = engine.audits.cite(citation);
    const link = fromLink(row.facts);
    const href = (page: number, offset = 0) =>
      '/context?citation=' + html(citation) + '&amp;page=' + page + '&amp;start=' + offset;
    const previous = page > link.first_page ? '<a href="' + href(page - 1) + '">이전 쪽</a> ' : '';
    const next = page < link.last_page ? '<a href="' + href(page + 1) + '">다음 쪽</a> ' : '';
    const more =
      scope.end < scope.total_characters ? '<a href="' + href(page, scope.end) + '">이 쪽 더 보기</a> ' : '';
    send(
      response,
      200,
      'PDF ' + page + '쪽',
      '<p>인쇄 쪽 표시 ' +
        html(scope.printed_label || '없음') +
        '. 발췌 시작 위치 ' +
        start +
        '. ' +
        html(describe(scope.layout)) +
        '</p><pre>' +
        html(scope.text) +
        '</pre>' +
        '<form action="/context" method="get">' +
        input('citation', citation) +
        '<label>PDF 쪽 번호 <input type="number" name="page" value="' +
        page +
        '" min="' +
        link.first_page +
        '" max="' +
        link.last_page +
        '"></label>' +
        button('이동') +
        '</form><p>' +
        previous +
        next +
        more +
        '<a href="/">확인표로 돌아가기</a></p>'
    );
  }
}

function fromLink(facts: string) {
  const value = JSON.parse(facts) as { link: { first_page: number; last_page: number } | null };
  ensure(value.link, 'pdf_not_confirmed', 'Check the PDF link in the review.');
  return value.link;
}
