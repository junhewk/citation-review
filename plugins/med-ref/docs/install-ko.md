# med-ref 설치와 보관함 관리

**ChatGPT Desktop에서는 내 컴퓨터에서 실행하는 Codex 로컬 작업에서만 med-ref를 사용할 수 있습니다.** 일반 ChatGPT 채팅과 클라우드 작업에서는 내 컴퓨터의 [로컬 MCP 서버](https://developers.openai.com/plugins/deploy/desktop-only)에 연결할 수 없습니다. **File → Open Folder**로 연 폴더 프로젝트 안에서도 일반 채팅은 클라우드에서 실행됩니다. `@med-ref`로 스킬을 불러와도 도구가 연결되지는 않습니다.

ChatGPT Desktop과 Claude Cowork는 각각 이 컴퓨터에서 서버를 실행합니다. 한 앱만 사용해도 됩니다. 두 앱을 함께 쓴다면 원고를 지정하기 전에 **각 앱의 `doctor` 결과에서 `library_id`를 비교**하세요. 식별자가 같아야 한쪽에서 색인한 PDF와 검토 기록을 다른 쪽에서 이어갈 수 있습니다. 웹 전용 원격 커넥터로 `localhost`를 추가하지 마세요.

처음에는 함께 제공한 [여덟 인용 실습](practice-ko.md) 자료를 사용하세요. [검증 기록](validation/results.md)에서 시험 범위를 확인할 수 있습니다.

이전 0.1.0에서 로컬 설정 또는 승인 화면에 `invalid local origin`이 나타나면 두 설치본을 0.1.1 이상으로 교체하고 창을 새로 여세요. 브라우저 보호 설정이나 서버의 요청 출처 검사를 해제하지 마세요.

## 준비물

- ChatGPT Desktop에서는 GitHub 저장소 `https://github.com/junhewk/med-ref`를 마켓플레이스로 추가하고 med-ref를 설치합니다. 서버와 스킬이 포함되어 있어 별도 빌드가 필요 없습니다.
- Claude Desktop에는 `med-ref-0.1.2.mcpb`를 사용합니다. 실행 서버는 두 배포물에서 같습니다. Claude에서는 확장의 서버 지침과 도구 응답이 검토 순서를 안내합니다.
- `med-ref-0.1.2-practice.zip`은 교실이나 다른 PC로 옮길 수 있는 합성 자료입니다. 원본을 두고 빈 작업 폴더로 압축을 푸세요.
- ChatGPT의 실행 경로에서 [Node.js](https://nodejs.org/) 22.23.4 이상을 찾을 수 있어야 합니다. Claude 확장은 앱이 제공하는 Node를 사용합니다. 두 환경 모두 `node:sqlite`, FTS5와 작업 스레드가 필요합니다. 운영체제에 맞는 설치 여부는 `doctor`에서 확인합니다.
- DOCX, Markdown과 PDF를 확인하는 데 한글용 Python이나 LibreOffice는 필요하지 않습니다. 선택 구성은 아래에서 설정합니다.

## ChatGPT Desktop

### GitHub에서 설치

1. **Plugins → Add → Add a marketplace**를 선택합니다. 저장소 주소에 `https://github.com/junhewk/med-ref`를 입력합니다. 주소 앞의 `https://`까지 포함하세요.
2. 등록한 **med-ref** 마켓플레이스에서 **med-ref**를 설치합니다. 설치본은 서명되지 않았으므로 출처를 확인하세요.
3. [로컬 작업에서 연결을 확인](#로컬-작업에서-연결-확인하기)합니다. 플러그인 0.1.2에는 새 스킬과 기존 서버가 들어 있어 `doctor`가 서버 버전 0.1.1을 표시합니다.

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

### 로컬 작업에서 연결 확인하기

1. ChatGPT Desktop 왼쪽 위 **ChatGPT** 메뉴에서 **Codex**로 전환합니다. 입력창에 이미 `@med-ref`가 보여도 현재 모드를 확인하세요.
2. 새 Codex 대화의 입력창에서 [**Work in → This computer**](https://learn.chatgpt.com/docs/environments/modes)를 선택합니다. 이미 **This computer**가 표시되면 그대로 둡니다.
3. **Choose project**에서 작업 폴더에 연결된 프로젝트를 검색해 선택합니다. 목록에 없으면 [Codex에서 작업 폴더를 엽니다](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt). 입력창에 **This computer**와 원하는 프로젝트 이름이 함께 표시되는지 확인하세요.
4. “med-ref의 `doctor`를 실행하고 실제로 호출한 도구 이름과 결과를 알려 줘”라고 요청합니다.

- 응답에 `mcp__med_ref__doctor`와 같은 도구 이름과 실행 결과가 나오면 **연결에 성공한 것입니다.** 처음에 `setup_required`가 나오면 `setup`으로 보관함을 만든 뒤 `doctor`를 다시 실행해 `library_id`와 사용할 수 있는 문서 형식을 확인하세요.
- 일반 ChatGPT 채팅에서 응답에 호출한 `doctor` 도구 이름이 없으면 **이 대화는 클라우드에서 실행 중입니다.** 위 순서대로 작업 폴더에서 새 로컬 작업을 여세요. 이미 **This computer**를 선택했는데도 같은 안내가 나오면 [플러그인과 Node.js를 점검](#앱에서-node를-찾지-못할-때)하세요.

같은 프로필의 **Codex CLI로도 연결을 확인**할 수 있습니다. 터미널에서 [Codex가 신뢰하는 작업 폴더](https://learn.chatgpt.com/docs/non-interactive-mode#permissions-and-safety)로 이동한 뒤 아래 명령을 실행하세요. macOS에서 이 방법으로 `mcp__med_ref__doctor` 호출을 확인했습니다.

```sh
codex exec "med-ref의 doctor를 실행하고 실제로 호출한 도구 이름과 결과를 알려 줘."
```

### 개인 경로를 지정할 때

ChatGPT에서 Python, LibreOffice 또는 보관함 경로를 직접 지정하려면 개인용 사본을 준비합니다. 빌드할 필요는 없습니다. Node.js는 [앱의 실행 경로](#앱에서-node를-찾지-못할-때)를 먼저 확인하세요.

1. [GitHub 저장소](https://github.com/junhewk/med-ref)에서 **Code** 메뉴의 **Download ZIP**을 선택해 개인용 폴더에 압축을 풉니다.
2. `packaging` 폴더의 `configure.py`와 `requirements-hwpx.txt`를 `.agents`와 `plugins`가 있는 최상위 폴더로 복사합니다. 배포용 `med-ref-0.1.2-marketplace.zip`이 있으면 그 파일을 푸는 것만으로 두 단계가 끝납니다.
3. 최상위 폴더에서 아래의 `configure.py` 예시 중 필요한 설정을 실행합니다. **설정한 사본에는 개인 경로가 들어갑니다. GitHub에 올리거나 다른 사람에게 보내지 마세요.**
4. 이 폴더를 로컬 마켓플레이스로 등록하고 med-ref를 설치합니다. 같은 폴더에서 다음 명령을 실행해도 됩니다.

```sh
codex plugin marketplace add .
codex plugin add med-ref@med-ref
```

개인용 사본을 업데이트할 때는 새 버전의 사본에서 `configure.py`로 개인 경로를 다시 지정한 뒤 설치하세요. 두 설치 방식 모두 마켓플레이스 이름이 `med-ref`입니다. 설치 방식을 바꿀 때는 기존 보관함과 설정을 백업한 뒤 이전 플러그인과 마켓플레이스 등록을 제거합니다. 새 설치 후 보관함 경로와 `library_id`를 다시 확인합니다.

### 앱에서 Node를 찾지 못할 때

1. **This computer**에서 med-ref가 설치되어 있고 켜져 있는지 확인합니다. 터미널에서 `node --version`으로 22.23.4 이상인지 확인하세요. 터미널과 앱의 `PATH`는 다를 수 있습니다.
2. 앱에서 `node`를 찾지 못하면 서버 시작 시 `os error 2`가 발생할 수 있습니다. Node.js 실행 파일이 있는 **폴더**를 앱이 사용하는 `PATH`에 포함한 뒤 앱을 완전히 종료하고 다시 여세요. 새 로컬 작업에서 `doctor`를 실행하세요.
3. **Node.js의 절대 경로를 MCP 설정의 `command`에 넣지 마세요.** ChatGPT Desktop에 포함된 Codex 0.178.0-alpha.5로 시험했을 때 이 설정이 있으면 플러그인이 켜져 있어도 서버가 등록되지 않았습니다. 개인용 사본에 `configure.py --node`를 적용했다면 새 사본에서 이 옵션을 빼고 다른 개인 설정만 다시 지정하세요. 캐시를 직접 수정하지 마세요.

macOS에서 개인용 사본에만 경로를 지정하려면 설치 전에 `plugins/med-ref/mcp.json`과 `plugins/med-ref/.codex-plugin/mcp.json`을 엽니다. 두 파일 모두 `mcpServers` 아래 `med-ref`의 `command`는 `node`로 두고, `env`의 `PATH`에 Node.js 폴더를 먼저 넣으세요. 예를 들어 `command -v node`의 결과가 `/opt/homebrew/bin/node`라면 `PATH` 값은 `/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin`입니다. 다른 설정은 보존하세요. 이전 플러그인을 제거한 뒤 이 사본을 설치하고 새 로컬 작업에서 확인하세요.

macOS의 [연결 재검증 기록](validation/desktop-macos.md#2026년-12월-17일-chatgpt-desktop-연결-재검증)에서 두 오류의 차이를 확인할 수 있습니다.

## Claude Desktop과 Cowork

1. Claude Desktop의 설정에서 확장 관리 화면을 열고 로컬 확장 설치 기능으로 `.mcpb` 파일을 선택합니다. 파일을 열어 설치하는 방법도 있습니다. 조직에서 확장을 제한하면 설치 버튼이 없을 수 있습니다.
2. 출처와 실행 내용을 확인하고 확장을 켭니다. 기본 데이터 경로를 쓸 때는 선택 설정을 비워 둡니다. 경로를 바꾸는 경우 먼저 아래의 공용 데이터 설정을 확인합니다.
3. 새 **Cowork** 작업에서 med-ref의 도구가 보이는지 확인합니다. [Claude 통합 화면](https://support.claude.com/en/articles/15520349-use-claude-cowork-on-web-desktop-and-mobile)에는 별도의 Cowork 선택기가 없습니다. 이 경우 현재 컴퓨터에 연결된 Claude의 새 세션에서 시작하세요. `doctor`를 요청해 ChatGPT와 같은 `library_id`인지 대조합니다. 중복된 원격 서버를 추가하지 마세요.

## 공용 데이터와 권한

| 항목 | 저장 위치 또는 처리 범위 |
|---|---|
| macOS 기본 폴더 | `~/Library/Application Support/med-ref` |
| Windows 기본 폴더 | `%LOCALAPPDATA%\med-ref` |
| 핵심 데이터 | `library.sqlite3`과 사용 중인 WAL 및 SHM 파일에 쪽별 추출문, 파일 연결, 작업, 검토 이력과 승인이 들어갑니다. |
| 등록한 PDF 폴더 | 원본은 읽기 전용입니다. 필요한 파일만 장치에 내려받은 뒤 등록하세요. |
| 원고와 제출 파일 | 원고 입력과 사본을 쓸 폴더를 따로 고릅니다. 서로 겹치지 않는 실습용 입력과 출력 폴더를 권장합니다. |

데이터 폴더에는 논문과 원고의 민감한 내용이 들어갈 수 있습니다. 접근을 제한하고 암호화된 로컬 디스크를 사용하세요. iCloud Drive, OneDrive, Dropbox, 네트워크 드라이브와 플러그인 설치 폴더에는 DB를 두지 마세요. 다른 경로를 처음부터 쓰려면 두 앱을 닫고 전용 폴더를 만든 뒤 ChatGPT 설치 사본의 `configure.py --data`와 Claude의 공용 데이터 폴더에 같은 절대 경로를 지정하세요. 기존 보관함이 있으면 먼저 백업합니다.

첫 설정에서는 한쪽 앱에서만 공용 보관함을 만드세요. 다른 쪽에서 새 보관함을 만들라는 안내가 다시 보이면 중단하고 경로를 대조하세요. 기존 데이터 폴더 안의 `library.id`는 데이터베이스와 함께 보존하세요. 특정 보관함으로 연결을 제한하려면 처음 만든 뒤 확인한 `library_id`를 ChatGPT 설치 사본의 `configure.py --library-id`와 Claude의 보관함 식별자 설정에 입력합니다. 예상 식별자가 다르면 서버가 열기를 중지합니다.

처음에는 전송을 끈 상태로 시작하세요. 로컬 설정 화면에서 PDF 폴더, 원고 파일, 서지 파일과 저장 폴더를 구분해 선택합니다. 첨부 파일 ID는 컴퓨터에서 열 수 있는 경로가 아닙니다. 내려받은 원고 사본을 선택하세요. 파일의 전체 경로나 API 키를 채팅에 붙여 넣지 마세요.

**전송 설정은 같은 보관함을 쓰는 두 앱과 그 안의 모든 프로젝트에 적용됩니다.** 한 프로젝트의 자료만 공유하려면 별도 데이터 폴더를 만드세요. 화면에서 경로를 직접 입력하고 **접근 허용**을 누른 뒤 앱에 등록을 요청합니다. **권한 해제**는 이후의 경로 접근을 막습니다. 원본 파일, 이미 추출한 캐시와 검토 이력은 보존합니다. 개별 원본을 자동으로 지우거나 검토 기록을 지우는 기능은 없습니다. 캐시까지 보관함 단위로 분리하려면 아래의 백업과 초기화 절차를 사용하세요.

| 사용자가 허용하는 동작 | 전송 범위 |
|---|---|
| 서지 조회 | 지정한 식별자나 검색어가 선택한 문헌 서비스로 전송됩니다. 폴더 색인은 전체 목록을 전송하지 않습니다. |
| 공개 원문 수집 | 대상 문헌 식별자와 공개 자료 요청이 해당 서비스로 전송됩니다. 구독 로그인은 처리하지 않습니다. |
| 모델 검토 | 허용한 범위에서 서지, 주장, 근거 발췌와 맥락이 호스트를 통해 전달될 수 있습니다. |
| 모두 끔 | 모델에 원문과 제목, 경로를 반환하지 않습니다. 로컬 확인 화면에서 연구자가 판단합니다. 이미 호스트에 첨부한 자료에는 이 설정이 소급 적용되지 않습니다. |

서지와 검색에는 PubMed, Crossref, OpenAlex를 사용합니다. 공개 원문 경로는 [PMC 공개 데이터](https://pmc.ncbi.nlm.nih.gov/tools/cloud/)와 [Europe PMC](https://europepmc.org/RestfulWebService)입니다. 접근이 차단됐거나 판본 일치를 확인할 수 없으면 해당 PDF를 직접 받아 등록 폴더에 넣고 다시 대조하세요. 원문이 없거나 외부 조회가 실패한 결과는 출판 상태 정상 판정이 아닙니다. 선택 키를 사용한다면 Claude 확장의 비밀 설정이나 앱의 안전한 실행 환경에서 `MED_REF_PUBMED_KEY`와 `MED_REF_OPENALEX_KEY`를 지정합니다. 설치본과 설정 스크립트에 키를 쓰지 마세요.

Windows의 PDF 보관함 색인은 시스템의 Windows PowerShell로 [오프라인 파일 속성](https://learn.microsoft.com/en-us/windows/win32/fileio/file-attribute-constants)을 일괄 확인합니다. 실행이 제한되거나 파일의 속성을 알 수 없으면 해당 파일을 열지 않습니다. macOS에서는 데이터가 할당되지 않은 파일을 건너뜁니다. 동기화 공급자마다 구현이 다를 수 있으니 필요한 PDF를 로컬에서 사용할 수 있는지 먼저 확인하세요. 실제 클라우드 저장소와 Windows는 미시험입니다.

## 자주 발생하는 상태

| 상태 | 확인할 사항 |
|---|---|
| doctor 도구가 없음 / MCP 도구 연결 확인 불가 | 클라우드 대화에는 이 컴퓨터의 med-ref 도구가 연결되지 않습니다. 작업 폴더에서 [Codex 로컬 작업이나 `codex exec`로 연결을 확인하세요](#로컬-작업에서-연결-확인하기). 로컬에서도 도구가 없으면 플러그인이 설치되어 켜져 있는지, [앱이 Node.js 22.23.4 이상을 찾을 수 있는지](#앱에서-node를-찾지-못할-때) 확인하세요. |
| `setup_required`, `database_missing`, `library_id_mismatch` | 데이터 폴더와 외장 디스크 연결을 확인하세요. 기존 보관함이 사라졌으면 빈 DB를 만들지 말고 원래 백업을 복원합니다. |
| `index_incomplete`, `root_offline`, `pdf_placeholder` | 해당 디스크를 연결하고 필요한 파일을 오프라인 사용 가능 상태로 만든 뒤 같은 작업을 재개하거나 변경분을 색인합니다. |
| `pdf_encrypted`, `pdf_invalid` | 원본을 보존하고 정당하게 읽을 수 있는 파일을 사용합니다. 이미지로만 구성된 쪽은 직접 확인합니다. |
| `protected_location`, `protected_document_range` | 원본 편집기에서 기존 필드, 변경 추적, 개체 경계를 확인하고 일반 텍스트 사본에서 다시 스캔합니다. |
| `prohibited_separator_in_output` | 기존 문서의 U+00B7 및 유사한 구분 문자까지 검사합니다. 원고와 패키지의 표시 문자를 정리한 별도 사본으로 다시 대조하세요. |
| `local_review_required`, `human_approval_required` | 로컬 확인표에서 직접 근거를 읽고 결정을 저장하세요. 마지막 승인은 현재 입력에만 적용됩니다. |
| `manuscript_changed`, `pdf_changed`, `style_changed` | 같은 프로젝트에서 바뀐 입력을 다시 읽고 영향받은 인용과 승인 범위를 확인합니다. |
| `local_browser_unavailable` 또는 연결 만료 | 기본 브라우저에서 보관함 설정이나 확인표를 다시 열도록 요청합니다. 이전 주소를 재사용하지 마세요. |

## DOC 및 한글 문서용 선택 구성

DOC에는 [LibreOffice](https://www.libreoffice.org/download/download-libreoffice/)의 `soffice` 실행 파일이 필요합니다. 설치한 위치를 확인한 뒤 ChatGPT의 `configure.py --soffice` 또는 Claude의 DOC 변환 설정에서 절대 경로를 지정합니다. 변환 전후의 차이는 인용 편집과 따로 확인하세요. 변환기를 사용할 수 없으면 Word에서 DOCX 사본으로 저장한 뒤 다시 엽니다. 파일명만 바꾸지 마세요.

HWP와 HWPX에는 Python 3.12 전용 환경을 권장합니다. 두 앱에서 같은 실행 파일을 지정할 수 있습니다. 다음 예시는 marketplace 압축을 푼 폴더에서 실행합니다. 환경 설치 중 패키지 저장소에 접속합니다.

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

Claude만 쓴다면 같은 전용 환경에 `python-hwpx==7.3.1`과 `lxml==6.2.1`을 설치하고 확장 설정에서 그 환경의 Python 실행 파일을 고릅니다. HWP 5.0 입력의 출력은 HWPX입니다. 암호나 보호 설정은 해제하지 않습니다. 미변환 요소 또는 손실이 보고되면 한글에서 원본과 변환본을 비교한 뒤 직접 저장한 HWPX를 다시 지정하세요.

## 중단, 백업, 복구와 제거

- **작업이 멈췄을 때** 두 앱 중 하나를 열고 기존 작업 ID로 상태를 확인합니다. 실행 중이던 앱을 강제 종료했다면 마지막 점유가 만료될 때까지 잠시 기다립니다. 일시 정지한 작업은 기존 작업 ID로 재개합니다. 외장 디스크를 다시 연결한 뒤 변경분을 확인합니다.
- **업데이트하기 전** 두 앱의 작업을 멈추고 앱을 완전히 종료합니다. 데이터 폴더 전체를 날짜가 붙은 별도 로컬 폴더에 복사하고 백업이 읽히는지 확인합니다. 원본 PDF와 내보낸 사본은 별도 백업 대상입니다. 양쪽 설치본을 같은 버전으로 교체하고 식별자를 다시 확인합니다.
- **스키마 버전** 이 배포는 버전 1을 초기화합니다. 높은 버전의 DB에는 쓰지 않습니다. 다음 마이그레이션 전에 별도 백업을 만든 뒤 새 버전에서 검사하세요. DB의 버전 번호를 수동으로 낮추지 마세요.
- **복구** 두 앱이 닫힌 상태에서 현재 폴더의 이름을 바꿔 보존한 뒤 백업 폴더 전체를 이전 경로에 복사합니다. 다른 시점의 WAL, SHM 파일과 DB를 섞지 마세요. 호환되는 앱 하나에서 식별자와 기존 원고의 마지막 이력을 확인한 뒤 다른 앱을 연결합니다.
- **제거** Claude의 확장 관리에서 사용을 중지하고 제거합니다. ChatGPT에서 med-ref를 제거하거나, 같은 프로필에서 `codex plugin remove med-ref@med-ref`를 사용합니다. 별도 marketplace가 더 필요 없으면 `codex plugin marketplace remove med-ref`로 등록을 해제합니다. 원고와 PDF 폴더는 그대로 두세요.
- **초기화** 데이터와 검토 이력을 먼저 백업합니다. 두 앱을 종료하고 기존 데이터 폴더를 별도 위치에 보존한 뒤 빈 보관함을 명시적으로 설정합니다. 새 식별자가 생기면 과거 승인과 이력은 자동으로 이전되지 않습니다. 문제가 있을 때는 원래 경로와 백업을 먼저 복구하세요.
