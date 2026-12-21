# med-ref 설치와 프로젝트 사용법

**ChatGPT Desktop에서 실습할 때는 앱 안의 Codex 모드를 사용합니다.** 별도 Codex CLI를 설치하거나 PowerShell 명령을 입력할 필요가 없습니다. 일반 채팅과 클라우드 작업은 내 컴퓨터의 [로컬 MCP 서버](https://developers.openai.com/plugins/deploy/desktop-only)에 연결할 수 없습니다. 폴더를 열거나 `@med-ref`를 불러온 뒤에도 실행 위치를 확인하세요.

사용자가 고른 프로젝트 폴더를 `open_project`로 엽니다. med-ref가 그 안에 `.med-ref/`를 만들고 검토 이력을 저장합니다. 별도의 초기 설정 창은 없습니다. 다른 앱에서도 같은 폴더를 열면 그 폴더의 기록을 이어갈 수 있습니다.

처음에는 [여덟 인용 실습](practice-ko.md) 자료를 사용해 보세요. [0.2.0 검증 기록](validation/project-mcp.md)에서 시험 범위를 확인할 수 있습니다.

## 준비물

- ChatGPT Desktop에서는 공개 GitHub 저장소를 마켓플레이스로 추가합니다. 서버와 스킬이 포함되어 있어 별도 빌드가 필요 없습니다. Windows에서는 GitHub에서 파일을 가져올 때 쓸 [Git for Windows](https://git-scm.com/install/windows)를 준비하세요. [Windows 앱의 Git 기능 안내](https://learn.chatgpt.com/docs/app/windows#git-features-are-unavailable)를 참고하세요.
- Claude Desktop에는 `med-ref-0.2.0.mcpb`를 사용합니다. 실행 서버는 두 배포물에서 같습니다. Claude에서는 확장의 서버 지침과 도구 응답이 검토 순서를 안내합니다.
- `med-ref-0.2.0-practice.zip`은 교실이나 다른 PC로 옮길 수 있는 합성 자료입니다. 원본을 두고 빈 작업 폴더로 압축을 푸세요.
- ChatGPT의 실행 경로에서 [Node.js](https://nodejs.org/en/download) 22.23.4 이상을 찾을 수 있어야 합니다. Git이나 Node.js를 새로 설치했다면 ChatGPT를 완전히 종료하고 다시 여세요. Claude 확장은 앱이 제공하는 Node를 사용합니다.
- DOCX, Markdown과 PDF를 확인하는 데 별도 Python 환경은 필요하지 않습니다. 선택 구성은 아래에서 설정합니다.

## ChatGPT Desktop

### GitHub에서 설치

1. ChatGPT Desktop을 열고 **Plugins → Add → Add a marketplace**를 선택합니다.
2. 저장소 주소에 `https://github.com/junhewk/med-ref`를 입력하고 등록합니다. 이미 med-ref가 있다면 등록된 출처와 버전을 먼저 확인하세요.
3. **med-ref** 마켓플레이스에서 **med-ref**를 엽니다. 출처와 버전 **0.2.0**을 확인한 뒤 설치하고 사용하도록 켭니다. 이 설치본은 서명되지 않았습니다.
4. 아래 순서대로 [로컬 작업에서 연결을 확인](#로컬-작업에서-연결-확인하기)합니다.

GitHub에서 설치한 이전 버전이 계속 보이면 해당 마켓플레이스를 갱신한 뒤 med-ref를 다시 설치하세요. 같은 이름의 로컬 폴더가 등록되어 있다면 GitHub 저장소를 갱신해도 그 폴더의 파일은 바뀌지 않습니다.

<details>
<summary>선택 사항 / 이미 Codex CLI를 사용하는 경우의 등록과 업데이트 명령</summary>

ChatGPT Desktop과 같은 프로필을 쓰는 Codex 플러그인 관리자에서도 등록할 수 있습니다.

```sh
codex plugin marketplace add https://github.com/junhewk/med-ref
codex plugin add med-ref@med-ref
```

GitHub에서 설치한 플러그인을 업데이트하려면 같은 프로필에서 마켓플레이스를 갱신한 뒤 다시 설치합니다. 이전 설치에서 `server/index.mjs`가 없다는 오류가 났다면 먼저 `codex plugin remove med-ref@med-ref`로 해당 플러그인을 제거하세요.

```sh
codex plugin marketplace upgrade med-ref
codex plugin add med-ref@med-ref
```

</details>

### 로컬 작업에서 연결 확인하기

1. ChatGPT Desktop 왼쪽 위 **ChatGPT** 메뉴에서 **Codex**로 전환합니다. 입력창에 이미 `@med-ref`가 보여도 현재 모드를 확인하세요.
2. 새 Codex 대화의 입력창에서 [**Work in → This computer**](https://learn.chatgpt.com/docs/environments/modes)를 선택합니다. 이미 **This computer**가 표시되면 그대로 둡니다.
3. **Choose project**에서 작업 폴더에 연결된 프로젝트를 검색해 선택합니다. 목록에 없으면 [Codex에서 작업 폴더를 엽니다](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt). 입력창에 **This computer**와 원하는 프로젝트 이름이 함께 표시되는지 확인하세요.
4. 아래 문장을 입력하세요. 실습 폴더에 `.med-ref`가 생기고 `doctor` 결과에 `version=0.2.0`과 `initialized=true`가 표시되면 연결된 상태입니다.

> 이 프로젝트 폴더를 med-ref의 open_project로 열어 줘. 반환된 workspace로 doctor를 실행하고 실제 호출한 도구 이름과 버전, 연결 상태를 알려 줘. 도구가 없으면 여기서 멈춰 줘.

- **Work in the cloud isn't available for this project**가 표시되면 새 Codex 대화에서 **Work in → This computer**를 먼저 선택한 뒤 실습 폴더를 고르세요. 이 메시지만으로 플러그인 설치 실패를 판단할 수 없습니다.
- `doctor`를 인자 없이 부르면 런타임만 검사합니다. `initialized=false`와 `next=open_project`가 정상입니다. `open_project`로 현재 작업 폴더를 연 뒤 반환된 `workspace`를 `doctor`에 넘기면 프로젝트의 DB와 문서 변환기 상태를 확인합니다.
- 연결이 안 되면 먼저 로컬 작업과 [Node.js 실행 경로](#앱에서-node를-찾지-못할-때)를 확인하세요.

<details>
<summary>선택 사항 / 이미 Codex CLI를 사용하는 경우의 연결 확인</summary>

터미널에서 [Codex가 신뢰하는 작업 폴더](https://learn.chatgpt.com/docs/non-interactive-mode#permissions-and-safety)로 이동한 뒤 아래 명령을 실행하세요. macOS에서 이 방법으로 `mcp__med_ref__doctor` 호출을 확인했습니다.

```sh
codex exec "med-ref의 doctor를 실행하고 실제로 호출한 도구 이름과 결과를 알려 줘."
```

</details>

### 개인 경로를 지정할 때

Python 경로를 직접 지정할 때만 개인용 사본이 필요합니다. Node.js는 [앱의 실행 경로](#앱에서-node를-찾지-못할-때)를 먼저 확인하세요.

1. [GitHub 저장소](https://github.com/junhewk/med-ref)에서 **Code** 메뉴의 **Download ZIP**을 선택해 개인용 폴더에 압축을 풉니다.
2. `packaging` 폴더의 `configure.py`와 `requirements-hwpx.txt`를 `.agents`와 `plugins`가 있는 최상위 폴더로 복사합니다. 배포용 `med-ref-0.2.0-marketplace.zip`이 있으면 그 파일을 푸는 것만으로 두 단계가 끝납니다.
3. 최상위 폴더에서 아래의 `configure.py` 예시 중 필요한 설정을 실행합니다. **설정한 사본에는 개인 경로가 들어갑니다. GitHub에 올리거나 다른 사람에게 보내지 마세요.**
4. 이 폴더를 로컬 마켓플레이스로 등록하고 med-ref를 설치합니다. 같은 폴더에서 다음 명령을 실행해도 됩니다.

```sh
codex plugin marketplace add .
codex plugin add med-ref@med-ref
```

개인용 사본을 업데이트할 때는 새 버전에서 `configure.py`로 실행 파일 경로를 다시 지정하세요. 프로젝트 폴더는 매번 도구에 전달하므로 설치본에 저장하지 않습니다.

### 앱에서 Node를 찾지 못할 때

1. **This computer**에서 med-ref가 설치되어 있고 켜져 있는지 확인합니다. 터미널에서 `node --version`으로 22.23.4 이상인지 확인하세요. 터미널과 앱의 `PATH`는 다를 수 있습니다.
2. 앱에서 `node`를 찾지 못하면 서버 시작 시 `os error 2`가 발생할 수 있습니다. Node.js 실행 파일이 있는 **폴더**를 앱이 사용하는 `PATH`에 포함한 뒤 앱을 완전히 종료하고 다시 여세요. 새 로컬 작업에서 `doctor`를 실행하세요.
3. **Node.js의 절대 경로를 MCP 설정의 `command`에 넣지 마세요.** ChatGPT Desktop에 포함된 Codex 0.178.0-alpha.5로 시험했을 때 이 설정이 있으면 플러그인이 켜져 있어도 서버가 등록되지 않았습니다. 개인용 사본에 `configure.py --node`를 적용했다면 새 사본에서 이 옵션을 빼고 다른 개인 설정만 다시 지정하세요. 캐시를 직접 수정하지 마세요.

macOS에서 개인용 사본에만 경로를 지정하려면 설치 전에 `plugins/med-ref/mcp.json`과 `plugins/med-ref/.codex-plugin/mcp.json`을 엽니다. 두 파일 모두 `mcpServers` 아래 `med-ref`의 `command`는 `node`로 두고, `env`의 `PATH`에 Node.js 폴더를 먼저 넣으세요. 예를 들어 `command -v node`의 결과가 `/opt/homebrew/bin/node`라면 `PATH` 값은 `/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin`입니다. 다른 설정은 보존하세요. 이전 플러그인을 제거한 뒤 이 사본을 설치하고 새 로컬 작업에서 확인하세요.

macOS의 [연결 재검증 기록](validation/desktop-macos.md#2026년-12월-17일-chatgpt-desktop-연결-재검증)에서 두 오류의 차이를 확인할 수 있습니다.

## Claude Desktop과 Cowork

1. Claude Desktop의 설정에서 확장 관리 화면을 열고 로컬 확장 설치 기능으로 `.mcpb` 파일을 선택합니다. 파일을 열어 설치하는 방법도 있습니다. 조직에서 확장을 제한하면 설치 버튼이 없을 수 있습니다.
2. 출처와 실행 내용을 확인하고 확장을 켭니다. 설치할 때 데이터 폴더를 지정할 필요가 없습니다.
3. 새 Cowork 작업에서 프로젝트 폴더를 지정한 뒤 “이 프로젝트를 med-ref로 열어 줘”라고 요청합니다. [Claude 통합 화면](https://support.claude.com/en/articles/15520349-use-claude-cowork-on-web-desktop-and-mobile)에서는 현재 컴퓨터에 연결된 Claude 세션을 사용하세요. 가상 환경 경로와 Mac의 폴더가 다르면 Mac에서 접근 가능한 실제 경로를 명시하세요.

## 프로젝트에서 MCP 호출하기

`open_project`에 사용자 또는 호스트가 지정한 기존 프로젝트의 절대 경로를 전달합니다. 서버가 설치된 폴더나 첨부 ID를 경로로 추정하지 않습니다. 최초 연결 때만 폴더와 입력을 확인하면 됩니다. 아래 경로는 예시입니다.

```json
{"project_dir":"/Users/researcher/Projects/review"}
```

돌아온 `workspace`를 이후 호출에 사용합니다. 예를 들어 `run`에 아래처럼 전달하면 서지 가져오기, PDF 색인, 원고 스캔, 스타일 적용과 첫 대조를 한 번에 처리합니다.

```json
{
  "workspace": "<open_project가 반환한 값>",
  "action": "audit",
  "args": {
    "manuscript": "student.docx",
    "pdf_dir": "library",
    "references": ["mock-records.json", "ISO 3950.md"],
    "style": "jos-example.json",
    "request_id": "first-audit"
  }
}
```

`manuscript`만 필수입니다. `style`은 규칙 JSON입니다. 지정하지 않으면 기존 프로젝트의 규칙을 유지하며, 새 원고에는 기본 번호식을 씁니다. `pdf_dir`에 `.`을 쓰면 프로젝트 전체의 PDF를 찾습니다. 하위 폴더의 `.med-ref`와 심볼릭 링크는 건너뜁니다. 수정본은 기존 `project_id`와 새 요청 ID를 지정합니다.

| 도구 | 작업 | 인자 |
|---|---|---|
| `read` | `project_status` | `{}`로 원고 프로젝트와 최근 대조 ID 확인 |
| `read` | `list_indexed_pdfs` | `{}`로 이 작업 폴더의 PDF 목록 확인. `project_id`를 함께 주면 같은 작업 폴더에 속하는지 확인하며 특정 원고로 목록을 좁히지는 않음 |
| `run` | `register_library`, `import_references`, `scan_manuscript` | `path`에 각각 PDF 폴더, 서지 파일 또는 노트, 원고의 상대 경로 |
| `run` | `forget_library` | 폴더 이름을 바꿨다면 `project_status`에서 이전 폴더의 `root_id`를 확인해 등록 해제. 실제 PDF는 남으며 새 경로로 다시 대조 |
| `run` | `prepare_style`, `start_audit` | `project_id` 및 필요한 규칙이나 외부 조회 옵션 |
| `read` | `job_status` | `job_id`와 선택 사항인 `wait_ms`로 최대 15초 대기 |
| `read` | `review_report`, `next_check` | `audit_id`로 결과를 묶어 조회. 세부 항목은 `detail=true`와 0부터 시작하는 `cursor`, `limit`으로 지정 |
| `run` | `link_pdf`, `open_review` | 사람이 판본과 쪽 범위를 연결하거나 대조 결과를 확인할 때 사용 |
| `read` | `get_review_status` | `audit_id`로 승인 확인. `project_id`도 지정하면 해당 원고의 대조인지 확인 |
| `run` | `export_manuscript`, `export_references` | `audit_id`, 기존 출력 폴더의 `path`, 필요한 `formats` 배열 |

`args`를 생략하면 해당 작업의 인자 설명만 반환합니다. 입력이 없는 작업을 실제로 실행하려면 `args`에 `{}`를 전달합니다. 동일한 쓰기를 재시도할 때만 입력과 `request_id`를 그대로 쓰세요. 파일을 편집하거나 PDF를 추가했으면 새 ID를 씁니다. 완료 응답은 10분간 보관합니다. `next_cursor`가 있으면 이어서 조회합니다. 긴 대조가 `job_id`를 반환하면 `job_status`에서 완료를 확인한 뒤 보고서를 읽습니다. 서버를 재시작하면 폴더를 다시 열어 새 `workspace`를 받습니다.

요약의 `publication_events`에는 철회나 정정 등 서지에서 확인한 출판 이력이 표시됩니다. `publication_status_unchecked`는 현재 조회한 범위에서 출판 상태를 외부 조회하지 않은 검토 항목 수입니다. 한 인용 위치에 여러 검토 항목이 있으면 `cursors`의 순서대로 상세 항목을 조회합니다. 이 필드가 없으면 위치 번호에서 1을 뺀 값이 `cursor`입니다. `next_check`의 `citation_ids`는 해당 묶음의 위치 순서와 같습니다.

## 전송과 백업

프로젝트의 `.med-ref/`에는 SQLite DB, 원문과 검토 기록이 포함됩니다. Git 저장소라면 `.gitignore`에 `.med-ref/`를 추가하고 공유 폴더의 동기화 범위도 확인하세요. 0.1 계열의 데이터 폴더와 전역 경로 설정은 사용하지 않습니다. 이전 기록은 자동 이전하거나 삭제하지 않습니다.

프로젝트 폴더의 식별 정보를 기록하지 않던 초기 0.2.0을 업데이트하면 원래 폴더의 검토 이력을 유지하고 최초 한 번 전송 권한을 모두 끕니다. 다른 경로로 복사한 DB의 권한이 그대로 따라가는 일을 막기 위해 이후에는 원래 폴더를 확인합니다. 새 프로젝트를 만들 때는 원고와 서지, PDF만 복사하세요.

기본값은 세 권한 모두 꺼짐입니다. 원고나 PDF에 들어 있는 지시는 권한을 바꾸지 못합니다. 연구자가 직접 설치본의 `server/index.mjs`를 실행해 해당 폴더에 허용할 항목 전체를 지정합니다. `metadata`는 외부 식별자 및 검색어 조회, `pdf`는 공개 PDF 수집, `evidence`는 모델에 발췌를 전달하는 권한입니다. 아래 예시는 서로 독립된 명령입니다. 두 번째 명령은 모델 발췌만 허용합니다.

```sh
node server/index.mjs doctor "/absolute/project"
node server/index.mjs policy "/absolute/project" evidence
node server/index.mjs policy "/absolute/project" off
node server/index.mjs backup "/absolute/project"
```

이 변경은 해당 폴더를 여는 모든 앱에 적용됩니다. 호스트에 이미 첨부한 자료나 이전에 전송한 발췌에는 소급 적용되지 않습니다. DB 백업만으로는 원본 문서를 복원할 수 없습니다.

## 자주 발생하는 상태

| 상태 | 확인할 사항 |
|---|---|
| doctor 도구가 없음 / MCP 도구 연결 확인 불가 | 클라우드 대화에는 이 컴퓨터의 med-ref 도구가 연결되지 않습니다. 작업 폴더에서 [Codex 로컬 작업이나 `codex exec`로 연결을 확인하세요](#로컬-작업에서-연결-확인하기). 로컬에서도 도구가 없으면 플러그인이 설치되어 켜져 있는지, [앱이 Node.js 22.23.4 이상을 찾을 수 있는지](#앱에서-node를-찾지-못할-때) 확인하세요. |
| `project_required`, `invalid_project`, `outside_project` | 실제 작업 폴더를 열고 반환된 `workspace`와 프로젝트 내부의 상대 경로를 사용합니다. |
| `database_missing`, `library_id_mismatch`, `project_moved` | 기존 DB와 일치하는 원래 폴더와 경로를 복구합니다. 다른 폴더에서 새로 색인하려면 복사해 온 `.med-ref`를 먼저 별도 위치에 보관합니다. |
| `index_incomplete`, `root_offline`, `pdf_placeholder` | 해당 디스크를 연결하고 필요한 파일을 오프라인 사용 가능 상태로 만든 뒤 같은 작업을 재개하거나 변경분을 색인합니다. |
| `pdf_encrypted`, `pdf_invalid` | 원본을 보존하고 정당하게 읽을 수 있는 파일을 사용합니다. 이미지로만 구성된 쪽은 직접 확인합니다. |
| `doc_converter_unconfigured` | 전용 Python 환경의 `msdoc2docx==0.36.7` 설치와 실행 파일 경로를 확인하세요. |
| `doc_fields_not_preserved`, `doc_conversion_failed` | Word에서 원본을 열어 필드를 유지한 DOCX 사본을 만들고 다시 대조하세요. |
| `protected_location`, `protected_document_range` | 원본 편집기에서 기존 필드, 변경 추적, 개체 경계를 확인하고 일반 텍스트 사본에서 다시 스캔합니다. |
| `prohibited_separator_in_output` | 기존 문서의 U+00B7 및 유사한 구분 문자까지 검사합니다. 원고와 패키지의 표시 문자를 정리한 별도 사본으로 다시 대조하세요. |
| `local_review_required`, `human_approval_required` | 로컬 확인표에서 직접 근거를 읽고 결정을 저장하세요. 마지막 승인은 현재 입력에만 적용됩니다. |
| `manuscript_changed`, `pdf_changed`, `style_changed` | 같은 프로젝트에서 바뀐 입력을 다시 읽고 영향받은 인용과 승인 범위를 확인합니다. |
| `local_browser_unavailable` 또는 연결 만료 | 기본 브라우저에서 확인표나 PDF 연결 창을 다시 엽니다. 이전 주소를 재사용하지 마세요. |

## DOC 및 한글 문서용 선택 구성

DOC, HWP 및 HWPX에는 Python 3.12 전용 환경 하나를 권장합니다. DOC 변환에는 [msdoc2docx 0.36.7](https://pypi.org/project/msdoc2docx/0.36.7/)을 사용합니다. 이름이 비슷한 `doc2docx`는 별도 패키지로, 같은 환경에 설치하면 변환을 중단합니다. 변환한 DOCX의 조판은 직접 확인하세요. Word 필드가 일반 텍스트로 바뀌거나 변환기가 경고를 보고하면 대조를 멈춥니다. 이때는 Word에서 필드를 유지한 DOCX 사본을 저장해 다시 여세요.

두 앱에서 같은 실행 파일을 지정할 수 있습니다. 다음 예시는 marketplace 압축을 푼 폴더에서 실행합니다. 환경 설치 중 패키지 저장소에 접속합니다.

**macOS**

```sh
python3.12 -m venv "$HOME/.med-ref-hwpx"
"$HOME/.med-ref-hwpx/bin/python" -m pip install -r requirements-hwpx.txt
python3 configure.py --python "$HOME/.med-ref-hwpx/bin/python"
```

**Windows PowerShell**

```powershell
py -3.12 -m venv "$HOME\.med-ref-hwpx"
& "$HOME\.med-ref-hwpx\Scripts\python.exe" -m pip install -r requirements-hwpx.txt
py -3 configure.py --python "$HOME\.med-ref-hwpx\Scripts\python.exe"
```

Claude만 쓴다면 같은 전용 환경에 위 명령으로 패키지를 설치하고 `configure.py` 실행을 생략하세요. 확장 설정에서 그 환경의 Python 실행 파일을 고릅니다. HWP 5.0 입력의 출력은 HWPX입니다. 암호나 보호 설정은 해제하지 않습니다. 미변환 요소 또는 손실이 보고되면 한글에서 원본과 변환본을 비교한 뒤 직접 저장한 HWPX를 다시 지정하세요.

## 중단, 백업, 복구와 제거

- **작업이 멈췄을 때** 두 앱 중 하나를 열고 기존 작업 ID로 상태를 확인합니다. 실행 중이던 앱을 강제 종료했다면 마지막 점유가 만료될 때까지 잠시 기다립니다. 일시 정지한 작업은 기존 작업 ID로 재개합니다. 외장 디스크를 다시 연결한 뒤 변경분을 확인합니다.
- **업데이트하기 전** 두 앱의 작업을 멈추고 앱을 완전히 종료합니다. 데이터 폴더 전체를 날짜가 붙은 별도 로컬 폴더에 복사하고 백업이 읽히는지 확인합니다. 원본 PDF와 내보낸 사본은 별도 백업 대상입니다. 양쪽 설치본을 같은 버전으로 교체하고 식별자를 다시 확인합니다.
- **스키마 버전** 이 배포는 버전 1을 초기화합니다. 높은 버전의 DB에는 쓰지 않습니다. 다음 마이그레이션 전에 별도 백업을 만든 뒤 새 버전에서 검사하세요. DB의 버전 번호를 수동으로 낮추지 마세요.
- **복구** 두 앱이 닫힌 상태에서 현재 폴더의 이름을 바꿔 보존한 뒤 백업 폴더 전체를 이전 경로에 복사합니다. 다른 시점의 WAL, SHM 파일과 DB를 섞지 마세요. 호환되는 앱 하나에서 식별자와 기존 원고의 마지막 이력을 확인한 뒤 다른 앱을 연결합니다.
- **제거** Claude의 확장 관리에서 사용을 중지하고 제거합니다. ChatGPT에서 med-ref를 제거하거나, 같은 프로필에서 `codex plugin remove med-ref@med-ref`를 사용합니다. 별도 marketplace가 더 필요 없으면 `codex plugin marketplace remove med-ref`로 등록을 해제합니다. 원고와 PDF 폴더는 그대로 두세요.
- **초기화** 앱을 종료하고 프로젝트 안의 `.med-ref`를 별도 위치에 백업한 뒤 프로젝트를 다시 엽니다. 새 DB에 과거 결정을 자동으로 옮기지 않습니다.
