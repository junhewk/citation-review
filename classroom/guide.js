'use strict';

// Only the address of this extracted page is used. No access to the user's files is needed.
function windowsFolder(url) {
  if (url.protocol !== 'file:' || url.host) return null;
  const path = decodeURIComponent(url.pathname);
  if (!/^\/[A-Za-z]:\//.test(path)) return null;
  return path.slice(1, path.lastIndexOf('/')).replaceAll('/', '\\');
}

const root = windowsFolder(new URL(window.location.href));
const byId = id => document.getElementById(id);
const body = byId('body');
const notice = byId('notice');
const connectionConfirmation = '연결되었습니다';
let app = '';
let stage = 0;
let exercise = 0;

const exercises = [
  {
    title: '초안 원고 인용 대조',
    task: '초안의 인용을 서지와 대조하고 library에 있는 원문 PDF 두 편을 연결하세요.',
    prompt: 'med-ref의 run audit에 manuscript="01-draft.docx", references=["records.ris"], pdf_dir="library", style="style.json", request_id="lesson-first"를 지정하세요. '
      + 'later는 이 단계에서 색인하지 마세요. project_id와 audit_id를 이후 단계에 사용하세요. '
      + '인용 위치 수, 고유 문헌 수, 원문이 연결된 위치 수와 미연결 위치를 보고하세요.',
    expected: '문헌 3편을 인용한 8곳 중 6곳(6/8)에 원문이 연결됩니다. 미연결 위치는 5번과 8번입니다.',
    help: '첫 대조에서 8곳 모두 원문이 연결되면 기존 색인이 있을 수 있습니다. ZIP을 새 폴더에 풀고 그 안의 시작.html을 여세요.'
  },
  {
    title: '미보유 원문 PDF 추가 색인',
    task: 'later에 있는 원문 PDF 한 편을 추가 색인하고 같은 초안을 다시 대조하세요.',
    prompt: 'med-ref의 run audit에 같은 project_id와 manuscript="01-draft.docx", pdf_dir="later", request_id="lesson-later"를 지정하세요. '
      + '기존 library 색인을 유지하고 새 audit_id를 기록하세요. '
      + 'read list_indexed_pdfs와 read review_report로 색인한 PDF 수와 새로 원문이 연결된 인용 위치를 보고하세요.',
    expected: '색인한 원문은 3편입니다. 5번과 8번까지 연결되어 인용 8곳 모두(8/8)에서 원문을 확인할 수 있습니다.',
    help: '첫 실습을 진행한 대화에서 같은 project_id와 초안을 사용했는지 확인하세요.'
  },
  {
    title: '수정본 재대조 및 변경 추적',
    task: '같은 프로젝트에서 수정본을 대조하고 직전 초안과 비교하세요.',
    prompt: 'med-ref의 run audit에 같은 project_id와 manuscript="02-revised.docx", request_id="lesson-revised"를 지정하세요. '
      + '새 audit_id를 기록하세요. read에서 review_report, project_history, get_review_status를 조회해 직전 초안과 비교하세요. '
      + '변경된 인용 위치, 인용 번호 미리보기 순서와 검토 상태만 보고하세요.',
    expected: '3번과 4번 위치의 문장이 변경되었습니다. 인용 번호 미리보기는 1, 2, 1, 2, 3, 1, 2, 3 순서입니다.',
    help: '앞선 실습과 같은 대화에서 02-revised.docx를 대조했는지 확인하세요.'
  },
  {
    title: '로컬 확인표에서 원문 근거 직접 검증',
    task: '로컬 확인표의 4번 인용 위치에서 STROBE 원문 PDF의 첫 쪽을 열어 세 연구 설계에 공통으로 적용되는 항목 수를 확인하세요.',
    prompt: 'med-ref의 read project_history로 직전 수정본의 audit_id를 확인하고 run open_review로 해당 확인표를 여세요. '
      + '확인표를 연 시점에서 도구 사용을 마치세요. 원문 검토, 결정 및 승인은 연구자가 직접 수행합니다.',
    expected: 'STROBE 원문에 명시된 공통 항목은 18개입니다. 초안의 20개를 수정본에서 18개로 바로잡았습니다.',
    help: '확인표가 닫혔거나 만료되면 같은 요청을 다시 보내세요. 이 단계는 원문 확인까지 진행합니다.'
  }
];

const more = [
  ['로컬 문헌 검색 및 PMID 조회',
    'med-ref의 run search_literature로 PRISMA를 sources=["local"]에서 검색하세요. '
    + 'run resolve_reference로 PMID 17941714를 로컬에서 조회하세요. 응답에 제목과 연도가 있으면 해당 값만 보고하세요. '
    + '해당 항목이 제공되지 않으면 검색 결과 수와 원문 연결 여부를 보고하세요.'],
  ['미승인 내보내기 차단 확인',
    'med-ref의 read get_review_status로 최신 대조가 미승인 상태인지 확인하세요. 미승인인 경우에만 run export_manuscript를 '
    + '해당 audit_id, path="out", formats=["ris","bib"], request_id="lesson-block"으로 한 번 시도하세요. '
    + '실행 여부와 오류를 보고하세요. 승인이나 우회는 시도하지 마세요.'],
  ['연구자 승인 후 투고용 사본 및 서지 내보내기',
    'med-ref의 read get_review_status로 최신 project_id와 audit_id의 승인 여부를 확인하세요. 승인된 경우에만 run export_manuscript에 '
    + '해당 audit_id, path="out", formats=["ris","bib"], request_id="lesson-export"를 지정하세요. '
    + '생성된 파일과 확인할 사항을 보고하세요. 미승인 상태에서는 남은 검토 결정 수만 보고하세요.']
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
  document.title = title + ' | med-ref';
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
      notice.textContent = '선택된 내용을 Ctrl+C로 복사하고 앱에서 Ctrl+V로 붙여 넣으세요.';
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
  screen(1, 'med-ref 설치');
  if (!root) {
    note('Windows 로컬 폴더에서 실행', '실습 ZIP을 Windows 컴퓨터의 다운로드 폴더에 저장하고 모두 압축을 푼 뒤 시작.html을 여세요.');
    return;
  }
  const chat = app === 'ChatGPT';
  item(body, 'p', chat
    ? '아래 버튼을 누르세요. 브라우저에 확인 창이 표시되면 ChatGPT 열기를 선택하세요.'
    : '아래 버튼으로 설치 파일을 내려받으세요. 다운로드 목록에서 med-ref.mcpb를 두 번 클릭하세요.');
  const list = item(body, 'ol', null, 'tips');
  item(list, 'li', '앱에서 med-ref와 버전 0.2.0을 확인한 뒤 설치(Install)를 누르세요.');
  item(list, 'li', chat
    ? 'med-ref가 활성화되어 있는지 확인한 뒤 이 화면으로 돌아오세요.'
    : '추가 입력란은 비워 두고 확장을 활성화한 뒤 이 화면으로 돌아오세요.');
  item(body, 'p', '서명 없는 실습용 설치본입니다. 강의 담당자가 배포한 파일인지 확인한 뒤 설치하세요.', 'hint');
  const actions = item(body, 'div', null, 'actions');
  if (chat) {
    const market = root + '\\준비\\.agents\\plugins\\marketplace.json';
    const open = link(actions, 'ChatGPT에서 설치 화면 열기',
      'codex://plugins/med-ref?marketplacePath=' + encodeURIComponent(market));
    open.onclick = () => { notice.textContent = 'ChatGPT에서 설치를 마친 뒤 이 화면에서 “설치 완료”를 누르세요.'; };
  } else {
    const download = link(actions, 'Claude 설치 파일 받기', '준비/med-ref.mcpb');
    download.download = 'med-ref.mcpb';
  }
  button(actions, '설치 완료 →', connect, true);
  const help = details('설치 화면이 열리지 않는 경우');
  item(help, 'p', chat
    ? 'ChatGPT 데스크톱 앱에서 로그인한 뒤 이 화면의 설치 버튼을 다시 누르세요.'
    : '압축을 푼 폴더의 준비 폴더에서 med-ref.mcpb를 두 번 클릭하세요. 또는 Claude 설정의 Extensions에서 Manage → Advanced settings → Install Extension을 누르고 같은 파일을 선택하세요.');
  item(help, 'p', '설치 버튼이 표시되지 않거나 대학 또는 기관에서 설치를 제한한 경우, 강의 담당자에게 앱 이름과 화면의 안내 문구를 전달하세요.');
}

function projectFolder() {
  return root + '\\실습\\' + app;
}

function checkPrompt() {
  return 'med-ref로 실습 폴더를 여세요. open_project의 project_dir은 "' + projectFolder()
    + '"입니다. 반환된 workspace로 doctor를 실행하세요. '
    + '실제 버전이 0.2.0이고 initialized=true이면 “' + connectionConfirmation + '”와 버전만 보고하세요. '
    + '실패하면 실제 오류를 보고하세요. 다른 도구, 셸, 외부 조회, 원문 전송 및 승인 대행은 사용하지 마세요.';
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
  } else {
    copyButton(actions, prompt, '연결 확인 요청 복사', 'Claude의 Cowork 대화에 붙여 넣고 전송하세요.');
    item(body, 'p', 'Claude에서 Cowork를 열고 이 컴퓨터에서 작업하세요. 폴더 선택 창에서 실습 폴더의 Claude 하위 폴더를 선택하세요. 대화창에 요청을 Ctrl+V로 붙여 넣고 전송하세요.');
    copyButton(body, projectFolder(), '폴더 경로 복사', '폴더 선택 창의 주소 표시줄에 붙여 넣고 Enter를 누르세요.', true);
  }
  note('연결 확인 기준', '“' + connectionConfirmation + '”와 0.2.0이 함께 표시되는지 확인하세요.');
  button(item(body, 'div', null, 'actions'), '연결 확인 →', () => practice(0), true);
  const help = details(chat ? '대화가 열리지 않거나 오류가 표시되는 경우' : '폴더나 도구를 찾지 못한 경우');
  item(help, 'p', chat
    ? '“Work in the cloud isn\'t available for this project”가 표시되면 ChatGPT 앱 왼쪽 위에서 Codex를 선택하세요. 새 대화에서 Work in → This computer를 먼저 선택하고 Choose project에서 실습 폴더의 ChatGPT 하위 폴더를 여세요.'
    : 'Claude 데스크톱 앱의 설정에서 med-ref가 활성화되어 있는지 확인한 뒤 Cowork에서 새 작업을 시작하세요.');
  if (chat) {
    copyButton(help, projectFolder(), '폴더 경로 복사', '폴더 선택 창의 주소 표시줄에 붙여 넣고 Enter를 누르세요.', true);
    item(help, 'p', '입력창이 비어 있으면 연결 확인 요청을 복사해 대화창에 Ctrl+V로 붙여 넣으세요.');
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
  const text = task.prompt + ' 작업이 진행 중이면 job_status를 확인하며 완료될 때까지 기다리세요. '
    + '로컬 med-ref 도구만 사용하고 외부 조회, 원문 전송 및 승인 대행은 하지 마세요.';
  copyButton(item(body, 'div', null, 'actions'), text, '실습 요청 복사', app + '의 같은 대화에 붙여 넣고 전송하세요.');
  item(body, 'p', '이전 단계와 같은 ' + app + ' 대화에 Ctrl+V로 붙여 넣고 전송하세요.', 'hint');
  note('예상 결과', task.expected);
  button(item(body, 'div', null, 'actions'), index === exercises.length - 1 ? '핵심 실습 완료 →' : '다음 실습 →',
    () => practice(index + 1), true);
  item(details('응답이 예상 결과와 다른 경우'), 'p', task.help);
  item(details('전송할 요청 미리 보기'), 'p', text, 'prompt');
}

function finish() {
  screen(3, '핵심 실습 완료');
  item(body, 'p', '논문 세 편을 연결하고 수정본의 변경 위치를 확인했습니다. 인용 근거가 원고의 주장을 뒷받침하는지는 원문을 읽고 판단합니다.');
  note('검토 이력 이어가기', '같은 실습 폴더를 열면 기존 대조와 검토 이력을 확인할 수 있습니다.');
  const extra = details('선택 실습');
  item(extra, 'p', '원하는 요청을 복사해 대화에 붙여 넣으세요. 투고용 사본을 만들려면 연구자가 로컬 확인표에서 직접 승인해야 합니다.');
  for (const [label, prompt] of more) {
    copyButton(item(extra, 'div', null, 'actions'), prompt, label, '같은 대화에 붙여 넣고 전송하세요.', true);
  }
  const handoff = '실습 폴더 "' + projectFolder() + '"를 med-ref의 open_project로 여세요. 반환된 workspace로 '
    + 'read에서 project_status, project_history, list_indexed_pdfs를 조회하세요. 대조 횟수와 PDF 수만 보고하세요. '
    + '새 대조, 승인, 내보내기 및 외부 조회는 실행하지 마세요.';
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
choose();
