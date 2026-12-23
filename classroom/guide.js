'use strict';

// Only the address of this extracted page is used. No access to the user's files is needed.
function localFolder(url) {
  if (url.protocol !== 'file:' || url.host) return null;
  let path;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  const lastSlash = path.lastIndexOf('/');
  if (!path.startsWith('/') || lastSlash === path.length - 1 || path.includes('\0')) return null;
  const parent = path.slice(0, lastSlash);
  if (/^\/[A-Za-z]:\//.test(path)) {
    const root = parent.slice(1).replaceAll('/', '\\');
    return {os: 'windows', sep: '\\', root: root.endsWith(':') ? root + '\\' : root};
  }
  return {os: 'macos', sep: '/', root: parent || '/'};
}

const folder = localFolder(new URL(window.location.href));
const isMac = folder?.os === 'macos';
const modifier = isMac ? 'Cmd' : 'Ctrl';
const copyShortcut = `${modifier}+C`;
const pasteShortcut = `${modifier}+V`;
const folderHint = isMac
  ? `폴더 선택 창에서 Cmd+Shift+G를 누른 뒤 복사한 경로를 ${pasteShortcut}로 붙여 넣고 Enter를 누르세요.`
  : `폴더 선택 창의 주소 표시줄에 복사한 경로를 ${pasteShortcut}로 붙여 넣고 Enter를 누르세요.`;
const byId = id => document.getElementById(id);
const body = byId('body');
const notice = byId('notice');
const connectionConfirmation = '연결되었습니다';
let app = '';
let stage = 0;
let exercise = 0;

function joinPath(...parts) {
  const {root, sep} = folder;
  return root + (root.endsWith(sep) ? '' : sep) + parts.join(sep);
}

// "{folder}" stands for the practice folder of the chosen app.
const exercises = [
  {
    title: '초안 원고 인용 검토',
    task: '본문에 [DOI]와 [PMID]만 적은 초안을 검토하세요. 서지 파일은 주지 않아도 됩니다. library에는 원문 PDF 두 편이 있습니다.',
    prompt: '폴더 "{folder}"의 01-draft.docx 인용을 citation-review로 검토해 줘. PDF는 library 폴더만 써. '
      + '인용 위치 수, 원문과 대조해 판정한 위치와 판정하지 못한 위치, 그 이유를 알려 줘.',
    expected: '인용 8곳 중 6곳을 원문과 대조합니다. 5번과 8번은 PRISMA 2020 원문 PDF가 library에 없어(초록만 확보) 판정하지 않습니다. 3번과 4번은 원문과 다른 내용으로 판정합니다.',
    help: '서지 조회에는 인터넷 연결이 필요합니다. 조회가 안 되면 "서지는 records.ris를 써"를 덧붙여 다시 요청하세요. 첫 검토에서 8곳 모두 원문이 연결되면 이전 실습 기록이 있는 폴더입니다. ZIP을 새 폴더에 풀고 그 안의 시작.html을 여세요.'
  },
  {
    title: '원문 PDF를 더해 다시 검토',
    task: 'later 폴더의 원문 PDF 한 편을 더해 같은 초안을 다시 검토하세요.',
    prompt: 'later 폴더의 PDF도 써서 01-draft.docx를 다시 검토해 줘. 새로 판정한 위치와 그대로 이어진 판정의 수를 알려 줘.',
    expected: '5번과 8번을 새로 판정합니다. 앞에서 판정한 6곳은 다시 판정하지 않습니다.',
    help: '첫 실습을 진행한 대화에서 이어서 요청하세요.'
  },
  {
    title: '수정본 검토와 변경 추적',
    task: '원고를 고친 수정본을 검토하세요. 바뀐 문장과, 바로 앞 문단이 바뀐 문장을 다시 판정합니다.',
    prompt: '수정본 02-revised.docx를 검토해 줘. 초안에서 바뀐 인용을 다시 판정한 결과와 그대로 이어진 판정의 수를 알려 줘.',
    expected: '3번, 4번, 5번을 다시 판정하며 모두 원문과 일치합니다. 5번은 문장이 그대로지만 바로 앞 문단인 4번이 바뀌어 다시 판정합니다. 나머지 5곳의 판정은 이어집니다.',
    help: '앞선 실습과 같은 대화에서 02-revised.docx를 검토했는지 확인하세요.'
  },
  {
    title: '번호를 붙인 투고용 사본',
    task: '수정본의 [DOI], [PMID] 표시를 번호로 바꾸고 참고문헌을 만드세요. 원본 원고는 바꾸지 않습니다.',
    prompt: '검토한 02-revised.docx의 번호를 붙인 사본과 참고문헌 RIS, BibTeX를 style.json 규칙으로 out 폴더에 만들어 줘. 만든 파일과 확인할 사항을 알려 줘.',
    expected: 'out 폴더에 원고 사본, RIS, BibTeX와 검토 보고서가 생깁니다. 참고문헌은 3편이고 본문 번호는 1, 2, 1, 2, 3, 1, 2, 3 순서입니다. 쪽 나눔과 서식 같은 조판은 확인하지 않습니다.',
    help: '검토를 마치지 않은 인용이 있으면 결과에 함께 표시됩니다. 앞선 실습을 먼저 진행하세요.'
  }
];

const more = [
  ['원문 근거 보기',
    '4번 인용의 근거 문장과 PDF 파일, 쪽 번호를 알려 줘.'],
  ['PMID로 서지와 원문 찾기',
    'PMID 17941714의 서지 정보와 원문 PDF가 있는지 알려 줘.'],
  ['전송하는 정보 확인',
    'citation-review가 외부로 무엇을 보내는지 설명하고, 이 폴더의 외부 조회를 꺼 줘.']
];

function screen(number, title) {
  stage = number;
  byId('steps').hidden = byId('panel').hidden = byId('foot').hidden = false;
  byId('fallback').hidden = true;
  [...byId('steps').children].forEach((item, index) => {
    if (index === number) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  byId('back').hidden = number === 0;
  byId('home').hidden = number === 0;
  byId('appName').textContent = number === 3 && exercise < exercises.length
    ? app + ' / 핵심 실습 ' + (exercise + 1) + '/' + exercises.length : app;
  body.replaceChildren();
  notice.textContent = '';
  byId('title').textContent = title;
  document.title = title + ' | Citation Review';
  if (number) byId('title').focus({preventScroll: true});
  window.scrollTo(0, 0);
}

function item(parent, tag, text, className) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  parent.append(element);
  return element;
}

function button(parent, label, handler, secondary = false) {
  const control = item(parent, 'button', label, secondary ? 'button secondary' : 'button');
  control.onclick = handler;
  return control;
}

function link(parent, label, url) {
  const anchor = item(parent, 'a', label, 'button');
  anchor.href = url;
  return anchor;
}

function details(label, parent = body) {
  const wrap = item(parent, 'details');
  item(wrap, 'summary', label);
  return wrap;
}

function note(title, text) {
  const box = item(body, 'div', null, 'note');
  item(box, 'b', title);
  item(box, 'p', text);
}

function copyButton(parent, text, label, success, secondary = false) {
  const control = button(parent, label, async () => {
    try {
      await navigator.clipboard.writeText(text);
      control.textContent = '복사 완료';
      if (body.contains(control)) notice.textContent = success;
    } catch {
      let field = parent.querySelector('textarea');
      if (!field) {
        field = item(parent, 'textarea');
        field.setAttribute('aria-label', '직접 복사할 내용');
        field.readOnly = true;
        field.rows = 4;
      }
      field.value = text;
      field.focus();
      field.select();
      notice.textContent = `선택된 내용을 ${copyShortcut}로 복사하고 앱에서 ${pasteShortcut}로 붙여 넣으세요.`;
    }
  }, secondary);
}

function choose() {
  app = '';
  exercise = 0;
  screen(0, '실습에 사용할 앱 선택');
  body.append(byId('choose').content.cloneNode(true));
  byId('chatgpt').onclick = () => install('ChatGPT');
  byId('claude').onclick = () => install('Claude');
}

function install(selected) {
  app = selected;
  screen(1, 'Citation Review 설치');
  if (!folder) {
    note('로컬 폴더에서 실행', 'Windows 또는 macOS의 다운로드 폴더 등 로컬 폴더에 실습 ZIP의 압축을 푼 뒤 시작.html을 여세요.');
    return;
  }
  const chat = app === 'ChatGPT';
  item(body, 'p', chat
    ? '아래 버튼을 누르세요. 브라우저에 확인 창이 표시되면 ChatGPT 열기를 선택하세요.'
    : '아래 버튼으로 설치 파일을 내려받으세요. 다운로드 목록에서 citation-review.mcpb를 두 번 클릭하세요.');
  const list = item(body, 'ol', null, 'tips');
  item(list, 'li', '앱에서 Citation Review와 버전 0.3.2을 확인한 뒤 설치(Install)를 누르세요.');
  item(list, 'li', chat
    ? 'Citation Review가 활성화되어 있는지 확인한 뒤 이 화면으로 돌아오세요.'
    : '추가 입력란은 비워 두고 확장을 활성화한 뒤 이 화면으로 돌아오세요.');
  item(body, 'p', '서명 없는 실습용 설치본입니다. 강의 담당자가 배포한 파일인지 확인한 뒤 설치하세요.', 'hint');
  const actions = item(body, 'div', null, 'actions');
  if (chat) {
    const market = joinPath('준비', '.agents', 'plugins', 'marketplace.json');
    const open = link(actions, 'ChatGPT에서 설치 화면 열기',
      'codex://plugins/citation-review?marketplacePath=' + encodeURIComponent(market));
    open.onclick = () => { notice.textContent = 'ChatGPT에서 설치를 마친 뒤 이 화면에서 “설치 완료”를 누르세요.'; };
  } else {
    const download = link(actions, 'Claude 설치 파일 받기', '준비/citation-review.mcpb');
    download.download = 'citation-review.mcpb';
  }
  button(actions, '설치 완료 →', connect, true);
  const help = details('설치 화면이 열리지 않는 경우');
  item(help, 'p', chat
    ? 'ChatGPT 데스크톱 앱에서 로그인한 뒤 이 화면의 설치 버튼을 다시 누르세요.'
    : '압축을 푼 폴더의 준비 폴더에서 citation-review.mcpb를 두 번 클릭하세요. 또는 Claude 설정의 Extensions에서 Manage → Advanced settings → Install Extension을 누르고 같은 파일을 선택하세요.');
  item(help, 'p', '설치 버튼이 표시되지 않거나 대학 또는 기관에서 설치를 제한한 경우, 강의 담당자에게 앱 이름과 화면의 안내 문구를 전달하세요.');
}

function projectFolder() {
  return joinPath('실습', app);
}

function checkPrompt() {
  return 'citation-review 상태를 점검해 줘. 실습 폴더는 "' + projectFolder() + '"이야. '
    + '버전이 0.3.2이면 “' + connectionConfirmation + '”와 버전만 알려 줘. 실패하면 실제 오류를 알려 줘. '
    + '다른 도구는 쓰지 마.';
}

function connect() {
  const chat = app === 'ChatGPT';
  screen(2, '실습 프로젝트 연결');
  const prompt = checkPrompt();
  const actions = item(body, 'div', null, 'actions');
  if (chat) {
    link(actions, 'ChatGPT에서 실습 열기', 'codex://new?path=' + encodeURIComponent(projectFolder())
      + '&prompt=' + encodeURIComponent(prompt));
    item(body, 'p', '새 대화에 입력된 연결 확인 요청을 전송하세요. 입력창이 비어 있으면 아래 도움말에서 요청을 복사하세요.');
    note('백그라운드 서비스 알림', '플러그인을 처음 설치하면 Citation Review가 이 컴퓨터에 백그라운드 서비스를 설치하고 알림을 띄웁니다. 알림이 나오면 ChatGPT를 완전히 종료했다가 다시 여세요.');
  } else {
    copyButton(actions, prompt, '연결 확인 요청 복사', 'Claude의 Cowork 대화에 붙여 넣고 전송하세요.');
    item(body, 'p', `Claude에서 Cowork를 열고 이 컴퓨터에서 작업하세요. 폴더 선택 창에서 실습 폴더의 Claude 하위 폴더를 선택하세요. 대화창에 요청을 ${pasteShortcut}로 붙여 넣고 전송하세요.`);
    copyButton(body, projectFolder(), '폴더 경로 복사', '폴더 경로를 복사했습니다.', true);
    item(body, 'p', folderHint, 'hint');
  }
  note('연결 확인 기준', '“' + connectionConfirmation + '”와 0.3.2이 함께 표시되는지 확인하세요.');
  button(item(body, 'div', null, 'actions'), '연결 확인 →', () => practice(0), true);
  const help = details(chat ? '대화가 열리지 않거나 오류가 표시되는 경우' : '폴더나 도구를 찾지 못한 경우');
  item(help, 'p', chat
    ? '“Work in the cloud isn\'t available for this project”가 표시되면 ChatGPT 앱 왼쪽 위에서 Codex를 선택하세요. 새 대화에서 Work in → This computer를 먼저 선택하고 Choose project에서 실습 폴더의 ChatGPT 하위 폴더를 여세요.'
    : 'Claude 데스크톱 앱의 설정에서 Citation Review가 활성화되어 있는지 확인한 뒤 Cowork에서 새 작업을 시작하세요.');
  if (chat) {
    copyButton(help, projectFolder(), '폴더 경로 복사', folderHint, true);
    item(help, 'p', `입력창이 비어 있으면 연결 확인 요청을 복사해 대화창에 ${pasteShortcut}로 붙여 넣으세요.`);
    copyButton(help, prompt, '연결 확인 요청 복사', '대화창에 붙여 넣고 전송하세요.', true);
  }
  item(help, 'p', '다른 버전이 표시되거나 연결 문제가 계속되면 실습을 중단하고 강의 담당자에게 응답을 보여 주세요.');
}

function practice(index) {
  exercise = index;
  if (index === exercises.length) return finish();
  const task = exercises[index];
  screen(3, task.title);
  item(body, 'p', task.task);
  const text = task.prompt.replace('{folder}', projectFolder());
  copyButton(item(body, 'div', null, 'actions'), text, '실습 요청 복사', app + '의 같은 대화에 붙여 넣고 전송하세요.');
  item(body, 'p', `이전 단계와 같은 ${app} 대화에 ${pasteShortcut}로 붙여 넣고 전송하세요.`, 'hint');
  note('예상 결과', task.expected);
  button(item(body, 'div', null, 'actions'), index === exercises.length - 1 ? '핵심 실습 완료 →' : '다음 실습 →',
    () => practice(index + 1), true);
  item(details('응답이 예상 결과와 다른 경우'), 'p', task.help);
  item(details('전송할 요청 미리 보기'), 'p', text, 'prompt');
}

function finish() {
  screen(3, '핵심 실습 완료');
  item(body, 'p', 'DOI와 PMID만 적은 원고에서 원문 대조, 수정본의 변경 추적, 번호를 붙인 사본까지 대화로 마쳤습니다. 판정은 에이전트의 판단이며, 투고 원고의 책임은 저자에게 있습니다.');
  note('검토 이력 이어가기', '같은 실습 폴더를 열면 기존 검토 이력을 확인할 수 있습니다.');
  const extra = details('선택 실습');
  item(extra, 'p', '원하는 요청을 복사해 대화에 붙여 넣으세요.');
  for (const [label, prompt] of more) {
    copyButton(item(extra, 'div', null, 'actions'), prompt, label, '같은 대화에 붙여 넣고 전송하세요.', true);
  }
  const handoff = '폴더 "' + projectFolder() + '"의 citation-review 검토 이력을 보여 줘. 검토 횟수와 만든 파일만 알려 줘.';
  copyButton(item(extra, 'div', null, 'actions'), handoff, '앱 간 프로젝트 이력 공유',
    '다른 앱의 로컬 작업에 붙여 넣고 전송하세요. 앞서 사용한 실습 폴더에 접근할 수 있어야 합니다.', true);
  const source = item(body, 'p', null, 'hint');
  item(source, 'a', '실습 논문 및 구성 요소 출처').href = '준비/출처.txt';
}

byId('home').onclick = choose;
byId('back').onclick = () => {
  if (stage === 1) choose();
  else if (stage === 2) install(app);
  else if (exercise > 0) practice(exercise - 1);
  else connect();
};
if (folder) byId('kitLabel').textContent = `${isMac ? 'macOS' : 'Windows'} 실습용 / Citation Review 0.3.2`;
choose();
