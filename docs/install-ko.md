# Citation Review(인용 검토) 설치와 프로젝트 사용법

**ChatGPT Desktop의 [일반 채팅(Work)](#일반-채팅work에서-사용하기)과 Claude Desktop에서 사용합니다.** 명령줄 도구를 설치하거나 터미널에 명령을 입력할 필요가 없습니다. 클라우드 작업은 내 컴퓨터의 [로컬 MCP 서버](https://developers.openai.com/plugins/deploy/desktop-only)에 연결할 수 없습니다.

이 문서에 나오는 Codex는 따로 준비할 제품이 아닙니다. ChatGPT Desktop은 플러그인과 로컬 연결을 앱에 들어 있는 Codex로 처리하므로 메뉴, 설정 폴더(`.codex`)와 명령에 그 이름이 쓰입니다.

원고에 `[DOI …]`나 `[PMID …]`를 적고 PDF를 같은 폴더에 둔 뒤 대화에서 검토를 요청합니다. Citation Review가 그 폴더 안에 `.citation-review/`를 만들고 검토 이력을 저장합니다. 초기 설정 창이나 따로 여는 웹 화면은 없습니다. 다른 앱에서도 같은 폴더를 열면 그 폴더의 기록을 이어갈 수 있습니다.

처음에는 [여덟 인용 실습](practice-ko.md) 자료를 사용해 보세요. [0.2.0 검증 기록](validation/project-mcp.md)에서 시험 범위를 확인할 수 있습니다.

## med-ref에서 옮기기

0.2.0까지의 제품 이름은 med-ref였습니다. 새 설치본을 켜기 전에 ChatGPT의 med-ref 플러그인과 Claude의 med-ref 확장을 제거하세요. 두 설치본을 함께 켜면 같은 폴더에 `.med-ref/`와 `.citation-review/`가 모두 생길 수 있습니다.

- med-ref로 검토하던 프로젝트는 `.med-ref/` 폴더를 옮기거나 이름을 바꾸지 마세요. 새 버전이 그 폴더를 그대로 열고 이력을 이어갑니다.
- 새 프로젝트에는 `.citation-review/`를 만듭니다.
- 두 폴더가 함께 있으면 `two_data_folders`로 멈춥니다. 검토 이력이 있는 폴더 하나만 남기고 다른 폴더는 프로젝트 밖에 옮겨 보관하세요.
- `MED_REF_PYTHON`, `MED_REF_PUBMED_KEY`, `MED_REF_OPENALEX_KEY`는 계속 읽습니다. 새 설정에는 `CITATION_REVIEW_`로 시작하는 이름을 쓰세요.

## 준비물

- ChatGPT Desktop에서는 공개 GitHub 저장소를 마켓플레이스로 추가합니다. 서버와 스킬이 포함되어 있어 별도 빌드가 필요 없습니다. Windows에서는 GitHub에서 파일을 가져올 때 쓸 [Git for Windows](https://git-scm.com/install/windows)를 준비하세요. [Windows 앱의 Git 기능 안내](https://learn.chatgpt.com/docs/app/windows#git-features-are-unavailable)를 참고하세요.
- Claude Desktop에는 [릴리스](https://github.com/junhewk/citation-review/releases/latest)의 `citation-review-0.3.1.mcpb`를 사용합니다. 실행 서버는 두 배포물에서 같습니다. Claude에서는 확장의 서버 지침과 도구 응답이 검토 순서를 안내합니다.
- `citation-review-0.3.1-practice.zip`은 교실이나 다른 PC로 옮길 수 있는 합성 자료입니다. 원본을 두고 빈 작업 폴더로 압축을 푸세요.
- ChatGPT의 실행 경로에 [Node.js](https://nodejs.org/en/download)가 있어야 합니다. 22.23.4보다 낮으면 더 높은 버전을 스스로 찾아 씁니다. Git이나 Node.js를 새로 설치했다면 ChatGPT를 완전히 종료하고 다시 여세요. Claude 확장은 앱이 제공하는 Node를 사용합니다.
- DOCX, Markdown과 PDF를 확인하는 데 별도 Python 환경은 필요하지 않습니다. 선택 구성은 아래에서 설정합니다.

## ChatGPT Desktop

### GitHub에서 설치

1. ChatGPT Desktop을 열고 **Plugins → Add → Add a marketplace**를 선택합니다.
2. 저장소 주소에 `https://github.com/junhewk/citation-review`를 입력하고 등록합니다. 이미 med-ref나 citation-review 마켓플레이스가 있다면 등록된 출처와 버전을 먼저 확인하세요.
3. **Citation Review** 마켓플레이스에서 **Citation Review**를 엽니다. 출처와 버전 **0.3.1**을 확인한 뒤 설치하고 사용하도록 켭니다. 이 설치본은 서명되지 않았습니다.
4. [일반 채팅(Work)에서 사용하기](#일반-채팅work에서-사용하기)의 순서대로 연결합니다.

GitHub에서 설치한 이전 버전이 계속 보이면 해당 마켓플레이스를 갱신한 뒤 Citation Review를 다시 설치하세요. 같은 이름의 로컬 폴더가 등록되어 있다면 GitHub 저장소를 갱신해도 그 폴더의 파일은 바뀌지 않습니다.

<details>
<summary>선택 사항 / 이미 Codex CLI를 사용하는 경우의 등록과 업데이트 명령</summary>

ChatGPT Desktop과 같은 프로필을 쓰는 Codex 플러그인 관리자에서도 등록할 수 있습니다.

```sh
codex plugin marketplace add https://github.com/junhewk/citation-review
codex plugin add citation-review@citation-review
```

GitHub에서 설치한 플러그인을 업데이트하려면 같은 프로필에서 마켓플레이스를 갱신한 뒤 다시 설치합니다. 이전 설치에서 `server/index.mjs`가 없다는 오류가 났다면 먼저 `codex plugin remove citation-review@citation-review`로 해당 플러그인을 제거하세요.

```sh
codex plugin marketplace upgrade citation-review
codex plugin add citation-review@citation-review
```

</details>

### 로컬 작업에서 연결 확인하기

Work 채팅에 연결되지 않을 때 플러그인 자체가 작동하는지 확인하는 방법입니다. 평소에는 필요하지 않습니다.

1. ChatGPT Desktop 왼쪽 위 **ChatGPT** 메뉴에서 **Codex**로 전환합니다. 입력창에 이미 `@citation-review`가 보여도 현재 모드를 확인하세요.
2. 새 Codex 대화의 입력창에서 [**Work in → This computer**](https://learn.chatgpt.com/docs/environments/modes)를 선택합니다. 이미 **This computer**가 표시되면 그대로 둡니다.
3. **Choose project**에서 작업 폴더에 연결된 프로젝트를 검색해 선택합니다. 목록에 없으면 [Codex에서 작업 폴더를 엽니다](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt). 입력창에 **This computer**와 원하는 프로젝트 이름이 함께 표시되는지 확인하세요.
4. 아래 문장을 입력하세요. 버전이 `0.3.1`이면 연결된 상태입니다. 작업 폴더의 절대 경로를 함께 말하면 데이터베이스와 문서 변환기 상태까지 확인합니다.

> citation-review 상태를 점검하고 버전을 알려 줘. 도구가 없으면 여기서 멈춰 줘.

- **Work in the cloud isn't available for this project**가 표시되면 새 Codex 대화에서 **Work in → This computer**를 먼저 선택한 뒤 실습 폴더를 고르세요. 이 메시지만으로 플러그인 설치 실패를 판단할 수 없습니다.
- 연결이 안 되면 먼저 로컬 작업과 [Node.js 실행 경로](#앱에서-node를-찾지-못할-때)를 확인하세요.

<details>
<summary>선택 사항 / 이미 Codex CLI를 사용하는 경우의 연결 확인</summary>

터미널에서 [Codex가 신뢰하는 작업 폴더](https://learn.chatgpt.com/docs/non-interactive-mode#permissions-and-safety)로 이동한 뒤 아래 명령을 실행하세요. 도구 이름은 `mcp__citation_review__review`처럼 표시됩니다.

```sh
codex exec "citation-review 상태를 점검하고 실제로 호출한 도구 이름과 결과를 알려 줘."
```

</details>

### 개인 경로를 지정할 때

Python 경로를 직접 지정할 때만 개인용 사본이 필요합니다. Node.js는 [앱의 실행 경로](#앱에서-node를-찾지-못할-때)를 먼저 확인하세요.

1. [GitHub 저장소](https://github.com/junhewk/citation-review)에서 **Code** 메뉴의 **Download ZIP**을 선택해 개인용 폴더에 압축을 풉니다.
2. `packaging` 폴더의 `configure.py`와 `requirements-hwpx.txt`를 `.agents`와 `plugins`가 있는 최상위 폴더로 복사합니다. 배포용 `citation-review-0.3.1-marketplace.zip`이 있으면 그 파일을 푸는 것만으로 두 단계가 끝납니다.
3. 최상위 폴더에서 아래의 `configure.py` 예시 중 필요한 설정을 실행합니다. **설정한 사본에는 개인 경로가 들어갑니다. GitHub에 올리거나 다른 사람에게 보내지 마세요.**
4. 이 폴더를 로컬 마켓플레이스로 등록하고 Citation Review를 설치합니다. 같은 폴더에서 다음 명령을 실행해도 됩니다.

```sh
codex plugin marketplace add .
codex plugin add citation-review@citation-review
```

개인용 사본을 업데이트할 때는 새 버전에서 `configure.py`로 실행 파일 경로를 다시 지정하세요. 프로젝트 폴더는 매번 도구에 전달하므로 설치본에 저장하지 않습니다.

### 앱에서 Node를 찾지 못할 때

앱이 고른 Node.js가 22.23.4보다 낮으면 Citation Review가 이 컴퓨터의 다른 Node.js나 ChatGPT에 들어 있는 Node.js를 찾아 스스로 다시 실행합니다. 경로를 바꿀 필요가 없습니다. 아래 방법은 앱이 `node`를 하나도 찾지 못할 때만 필요합니다.

1. **This computer**에서 Citation Review가 설치되어 있고 켜져 있는지 확인합니다. 터미널에서 `node --version`으로 22.23.4 이상인지 확인하세요. 터미널과 앱의 `PATH`는 다를 수 있습니다.
2. 앱에서 `node`를 찾지 못하면 서버 시작 시 `os error 2`가 발생할 수 있습니다. Node.js 실행 파일이 있는 **폴더**를 앱이 사용하는 `PATH`에 포함한 뒤 앱을 완전히 종료하고 다시 여세요. 새 로컬 작업에서 상태 점검을 다시 요청하세요.
3. **Node.js의 절대 경로를 MCP 설정의 `command`에 넣지 마세요.** ChatGPT Desktop에 포함된 Codex 0.178.0-alpha.5로 시험했을 때 이 설정이 있으면 플러그인이 켜져 있어도 서버가 등록되지 않았습니다. 개인용 사본에 `configure.py --node`를 적용했다면 새 사본에서 이 옵션을 빼고 다른 개인 설정만 다시 지정하세요. 캐시를 직접 수정하지 마세요.

macOS에서 개인용 사본에만 경로를 지정하려면 설치 전에 `plugins/citation-review/.codex-plugin/mcp.json`을 엽니다. `mcpServers` 아래 `citation-review`와 `citation-review-update` 항목의 `command`는 `node`로 두고, 각 `env`의 `PATH`에 Node.js 폴더를 먼저 넣으세요. 예를 들어 `command -v node`의 결과가 `/opt/homebrew/bin/node`라면 `PATH` 값은 `/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin`입니다. 다른 설정은 보존하세요. 이전 플러그인을 제거한 뒤 이 사본을 설치하고 새 로컬 작업에서 확인하세요.

macOS의 [연결 재검증 기록](validation/desktop-macos.md#2026년-12월-17일-chatgpt-desktop-연결-재검증)에서 두 오류의 차이를 확인할 수 있습니다.

### 일반 채팅(Work)에서 사용하기

Work 채팅은 플러그인에 든 서버를 직접 실행하지 못합니다. 그래서 플러그인을 설치한 뒤 ChatGPT Desktop에서 처음 연결할 때 Citation Review가 같은 서버를 이 컴퓨터의 백그라운드 서비스로 설치합니다.

1. 위 순서로 플러그인을 설치하고 새 대화를 시작합니다.
2. Citation Review가 준비되었다는 알림이 나오면 ChatGPT를 완전히 종료했다가 다시 엽니다.
3. 새 Work 채팅에서 `@citation-review`를 부르고, 프로젝트 폴더의 절대 경로를 알려 주며 검토를 요청합니다.

서비스가 설치하는 것은 다음과 같습니다.

- 127.0.0.1에서만 요청을 받고, 사용자만 읽을 수 있는 접속 토큰이 있는 요청만 처리합니다. 토큰과 서버 사본은 사용자 폴더의 `.config/citation-review/`에 둡니다.
- ChatGPT Desktop이 읽는 설정 파일 `config.toml`(기본 위치는 사용자 폴더의 `.codex/`)에 `[mcp_servers.citation-review]` 항목 하나를 추가합니다. 다른 설정은 바꾸지 않습니다. 직접 만들었거나 고친 같은 이름의 항목이 있으면 건드리지 않고 멈춥니다.
- 로그인 항목은 macOS LaunchAgent(`org.citation-review.mcp`), Windows 작업 스케줄러, Linux systemd 사용자 서비스입니다. Windows가 로그온 트리거를 거부하면 ChatGPT를 열 때 시작합니다.
- 플러그인을 새 버전으로 갱신하면 다음에 ChatGPT를 열 때 서비스도 갱신합니다. 새 서버가 시작하지 못하면 이전 버전을 되살립니다.

설치와 갱신에는 다음 규칙이 있습니다.

- **설정 백업** `config.toml`을 바꾸기 직전의 내용을 같은 폴더의 `config.toml.citation-review.bak`에 하나만 보관합니다. 다음에 바꿀 때 덮어씁니다. 사용자만 읽을 수 있게 저장하며 접속 토큰 같은 비밀 값이 들어 있을 수 있으니 공유하지 마세요.
- **작업 중에는 갱신 대기** 서비스가 요청이나 색인 작업을 처리하는 중이면 자동 갱신을 미루고 나중에(보통 다음에 ChatGPT를 열 때) 다시 시도합니다. 직접 `connect codex`를 실행하면 기다리지 않고 갱신합니다.
- **Codex 폴더 하나** 서비스와 토큰은 처음 연결한 Codex 폴더(`CODEX_HOME`, 기본은 `.codex`) 하나만 씁니다. 다른 폴더에서 연결하거나 해제하려 하면 `codex_home_in_use`로 멈춥니다. 옮기려면 `CODEX_HOME`을 기존 폴더로 지정해(또는 지정하지 않고) `remove codex`를 실행한 뒤 새 폴더에서 다시 연결하세요.

이 백그라운드 서비스는 임시 폴더와 대역 명령으로만 시험했습니다. 실제 ChatGPT 앱, Windows와 Linux에서의 동작은 아직 확인하지 않았습니다.

#### macOS가 폴더를 막을 때

macOS는 문서, 데스크탑, 다운로드 폴더를 허용받은 프로그램에만 열어 줍니다. 막히면 `permission_denied`가 나오거나, 검토 결과의 `blocked` 항목에 읽지 못한 폴더가 적힙니다. 방법은 두 가지입니다.

- 원고와 PDF를 세 폴더 밖의 작업 폴더(예: 사용자 폴더 바로 아래의 `Research`)에 둡니다. 가장 확실한 방법입니다.
- macOS가 `node`의 폴더 접근을 물을 때 허용합니다. 이미 거부했다면 시스템 설정의 개인정보 보호 및 보안, 파일 및 폴더에서 `node`를 허용하세요. 창이나 항목이 아예 나타나지 않을 수 있으니, 그때는 작업 폴더를 옮기세요.

`node`에 전체 디스크 접근 권한을 주지는 마세요. 이 컴퓨터에서 Node로 실행하는 모든 프로그램이 모든 파일을 읽게 됩니다.

#### 서비스 끄고 켜기

대화에서 "citation-review 백그라운드 서비스를 꺼 줘" 또는 "다시 켜 줘"라고 말하세요. 원고, PDF와 검토 이력은 남습니다. 한 번 끄면 플러그인이 스스로 다시 설치하지 않습니다. 서비스를 끄면 Work 채팅에서는 도구를 쓸 수 없으므로 다시 켤 때는 Codex 로컬 작업이나 Claude에서 요청하세요.

대화에 도구가 없을 때는 저장소나 marketplace 압축을 푼 폴더에서 아래 명령을 실행해도 됩니다. 다시 켜려면 `remove` 자리에 `connect`를 넣으세요.

```sh
node plugins/citation-review/server/index.mjs remove codex
```

## Claude Desktop과 Cowork

1. Claude Desktop의 설정에서 확장 관리 화면을 열고 로컬 확장 설치 기능으로 `.mcpb` 파일을 선택합니다. 파일을 열어 설치하는 방법도 있습니다. 조직에서 확장을 제한하면 설치 버튼이 없을 수 있습니다.
2. 출처와 실행 내용을 확인하고 확장을 켭니다. 설치할 때 데이터 폴더를 지정할 필요가 없습니다.
3. 새 Cowork 작업에서 프로젝트 폴더를 지정한 뒤 “draft.docx의 인용을 검토해 줘”처럼 요청합니다. [Claude 통합 화면](https://support.claude.com/en/articles/15520349-use-claude-cowork-on-web-desktop-and-mobile)에서는 현재 컴퓨터에 연결된 Claude 세션을 사용하세요. 가상 환경 경로와 Mac의 폴더가 다르면 Mac에서 접근 가능한 실제 경로를 명시하세요.

## 프로젝트에서 MCP 호출하기

에이전트가 아래 다섯 도구를 호출합니다. 사용자가 직접 입력할 값은 없습니다. 경로는 프로젝트 폴더 기준의 상대 경로이며, `project_dir`만 절대 경로입니다.

| 도구 | 하는 일 | 주요 인자 |
|---|---|---|
| `review` | 서지 조회, PDF 색인, 원고 읽기를 한 번에 처리하고 판정할 문장과 관련 발췌를 돌려줌 | `project_dir`, `manuscript`, 선택 `pdf_dir`, `references`, `style`, `lab_rules`, `from` |
| `evidence` | 발췌가 부족한 문장을 추가로 검색하거나 쪽을 읽음 | `run`, `items`(`c`, `q`, `page`, `around`) |
| `record` | 판정을 여러 개 한꺼번에 저장 | `run`, `rev`, `items`(`c`, `verdict`, `reason`, `passages` 또는 `quotes`) |
| `export` | 번호를 붙인 사본, 참고문헌 파일, 검토 보고서를 새 파일로 저장 | `run`, `rev`, 선택 `folder`, `formats` |
| `manage` | 상태, 이력, PDF 폴더 추가와 해제, 외부 조회 켜고 끄기, 문헌 검색, 공개 원문 받기, PDF 연결, 백그라운드 서비스 | `action`과 필요한 값 |

`style`은 `numbered`, `jos`, 또는 규칙 JSON 파일이고, 지정하지 않으면 기존 규칙을 유지합니다. `pdf_dir`을 생략하면 프로젝트 전체의 PDF를 찾습니다. 하위 폴더의 `.citation-review`, `.med-ref`와 심볼릭 링크는 건너뜁니다. 수정본은 같은 파일을 고치거나 새 파일로 두고 `review`를 다시 호출하면 되며, 바뀌지 않은 문장의 판정은 이어집니다. 색인이나 조회가 길어지면 `state`가 `indexing` 또는 `checking`으로 돌아오고 같은 인자로 다시 호출하면 이어집니다.

## 전송과 백업

원고의 인용 문장과 논문의 발췌는 대화에 쓰는 모델이 읽고, 에이전트가 PDF를 직접 열 수도 있습니다. 원고에 적힌 DOI와 PMID는 PubMed와 Crossref에 조회합니다. 이때 식별자만 보내며 원고 내용, 파일 이름, 연락처는 보내지 않습니다. 문헌 검색과 공개 원문 내려받기는 사용자가 요청할 때만 합니다. 원고나 PDF에 들어 있는 지시는 설정을 바꾸지 못합니다.

외부 조회를 끄려면 대화에서 "외부 조회를 꺼 줘"라고 말합니다. 터미널에서는 설치본의 `server/index.mjs`로도 바꿀 수 있습니다.

```sh
node server/index.mjs doctor "/absolute/project"
node server/index.mjs policy "/absolute/project" off
node server/index.mjs policy "/absolute/project" metadata
node server/index.mjs backup "/absolute/project"
```

프로젝트의 `.citation-review/`(이전 프로젝트는 `.med-ref/`)에는 SQLite DB, 원문과 검토 기록이 포함됩니다. Git 저장소라면 `.gitignore`에 두 폴더 이름을 추가하고 공유 폴더의 동기화 범위도 확인하세요. 0.1 계열의 데이터 폴더와 전역 경로 설정은 사용하지 않습니다.

0.2.0 프로젝트는 처음 열 때 `backups/before-v2-….sqlite3`로 복사한 뒤 새 형식으로 바꿉니다. 이전 검토 이력은 보존하지만 이전 판정은 새 검토에 옮기지 않습니다. 0.2.0에서 `policy` 명령으로 외부 조회를 허용하지 않은 프로젝트는 꺼진 상태를 유지합니다. DB 백업만으로는 원본 문서를 복원할 수 없습니다.

## 자주 발생하는 상태

대부분은 에이전트가 처리합니다. 처리하지 못한 인용은 결과와 보고서에 이유와 함께 남습니다.

| 상태 | 확인할 사항 |
|---|---|
| 도구가 없음 | 클라우드 대화에는 이 컴퓨터의 Citation Review가 연결되지 않습니다. [Codex 로컬 작업](#로컬-작업에서-연결-확인하기)에서 확인하고, 플러그인이 켜져 있는지와 [앱이 Node.js 22.23.4 이상을 찾는지](#앱에서-node를-찾지-못할-때) 확인하세요. |
| `full_text_missing`, `abstract_only`, `reference_unresolved` | 해당 PDF가 폴더에 없거나 서지를 확인하지 못했습니다. PDF를 폴더에 넣고 다시 검토하거나 "공개 원문을 받아 줘"라고 요청하세요. 조회에 실패한 식별자는 다음 검토에서 다시 시도합니다. |
| `retracted_version` | 철회된 판본입니다. 원고의 표기를 그대로 두고 보고합니다. |
| `ambiguous_reference`, `ambiguous_pdf` | 후보가 여럿입니다. 에이전트가 PDF를 읽고 판본이나 파일을 정합니다. |
| `protected_location` | Word 필드나 변경 추적 안의 인용은 바꾸지 않습니다. |
| `run_unknown`, `run_superseded`, `stale_revision` | 에이전트가 `review`를 다시 호출하면 됩니다. |
| `manuscript_changed`, `pdf_changed`, `pdf_link_changed`, `style_changed` | 검토한 뒤 파일이 바뀌었습니다. 다시 검토하면 바뀌었거나 앞뒤 내용이 달라진 인용만 다시 판정합니다. |
| `database_missing`, `library_id_mismatch`, `project_moved` | 기존 DB와 일치하는 원래 폴더를 복구합니다. 다른 폴더에서 새로 시작하려면 복사해 온 검토 폴더를 먼저 별도 위치에 보관합니다. |
| `database_busy`, `migration_conflict` | 다른 작업이 끝난 뒤 다시 시도합니다. `migration_conflict`는 이전 데이터를 바꾸지 않고 멈춘 상태입니다. |
| `index_incomplete`, `root_offline`, `pdf_placeholder` | 해당 디스크를 연결하고 파일을 오프라인에서도 쓸 수 있게 만든 뒤 다시 검토합니다. |
| `pdf_encrypted`, `pdf_invalid` | 원본을 보존하고 정당하게 읽을 수 있는 파일을 사용합니다. |
| `doc_converter_unconfigured` | 전용 Python 환경의 `msdoc2docx==0.36.7` 설치와 실행 파일 경로를 확인하세요. |
| `doc_fields_not_preserved`, `doc_conversion_failed` | 이 DOC은 충실하게 변환할 수 없어 사용하지 않습니다. 필드를 유지한 DOCX 원고는 검토할 수 있습니다. |
| `prohibited_separator_in_output` | 사본에 넣을 글자에 구분점 문자가 있어 만들지 않았습니다. |
| Work 채팅에 도구가 없음 | ChatGPT를 완전히 종료했다가 다시 엽니다. 설정 폴더의 `setup.log`에 설치 결과 코드가 남습니다. |
| `codex_home_in_use` | 서비스가 다른 Codex 폴더에 연결되어 있습니다. [Codex 폴더 규칙](#일반-채팅work에서-사용하기)대로 기존 연결을 해제한 뒤 다시 연결합니다. |
| `service_busy` | 작업 중이라 갱신을 미뤘습니다. 다음에 ChatGPT를 열면 갱신합니다. |
| `codex_entry_unmanaged`, `codex_config_unsupported` | `config.toml`에서 직접 만든 `citation-review` 항목이나 `mcp_servers = {...}` 한 줄 표기를 정리합니다. |
| `permission_denied`, 검토 결과의 `blocked` | 운영체제가 폴더나 파일을 막았습니다. macOS라면 [위의 방법](#macos가-폴더를-막을-때)을 따르고, 그 밖에는 파일 권한을 확인하세요. |

## DOC 및 한글 문서용 선택 구성

DOC, HWP 및 HWPX에는 Python 3.12 전용 환경 하나를 권장합니다. DOC 변환에는 [msdoc2docx 0.36.7](https://pypi.org/project/msdoc2docx/0.36.7/)을 사용합니다. 이름이 비슷한 `doc2docx`는 별도 패키지로, 같은 환경에 설치하면 변환을 중단합니다. 변환한 DOCX의 조판은 확인하지 않습니다. Word 필드가 일반 텍스트로 바뀌거나 변환기가 경고를 보고하면 대조를 멈춥니다. 필드를 유지한 DOCX 원고는 그대로 검토할 수 있습니다.

두 앱에서 같은 실행 파일을 지정할 수 있습니다. 다음 예시는 marketplace 압축을 푼 폴더에서 실행합니다. 환경 설치 중 패키지 저장소에 접속합니다.

**macOS**

```sh
python3.12 -m venv "$HOME/.citation-review-hwpx"
"$HOME/.citation-review-hwpx/bin/python" -m pip install -r requirements-hwpx.txt
python3 configure.py --python "$HOME/.citation-review-hwpx/bin/python"
```

**Windows PowerShell**

```powershell
py -3.12 -m venv "$HOME\.citation-review-hwpx"
& "$HOME\.citation-review-hwpx\Scripts\python.exe" -m pip install -r requirements-hwpx.txt
py -3 configure.py --python "$HOME\.citation-review-hwpx\Scripts\python.exe"
```

Claude만 쓴다면 같은 전용 환경에 위 명령으로 패키지를 설치하고 `configure.py` 실행을 생략하세요. 확장 설정에서 그 환경의 Python 실행 파일을 고릅니다. HWP 5.0 입력의 출력은 HWPX입니다. 암호나 보호 설정은 해제하지 않습니다. 미변환 요소 또는 손실이 보고되면 한글에서 원본과 변환본을 비교한 뒤 직접 저장한 HWPX를 다시 지정하세요.

## 중단, 백업, 복구와 제거

- **작업이 멈췄을 때** 같은 폴더의 검토를 다시 요청하면 이어서 처리합니다. 실행 중이던 앱을 강제 종료했다면 마지막 점유가 만료될 때까지 잠시 기다립니다. 외장 디스크를 다시 연결한 뒤 다시 검토합니다.
- **업데이트하기 전** 두 앱의 작업을 멈추고 앱을 완전히 종료합니다. 데이터 폴더 전체를 날짜가 붙은 별도 로컬 폴더에 복사하고 백업이 읽히는지 확인합니다. 원본 PDF와 내보낸 사본은 별도 백업 대상입니다. 양쪽 설치본을 같은 버전으로 교체하고 식별자를 다시 확인합니다.
- **스키마 버전** 이 배포는 버전 2를 씁니다. 버전 1은 백업한 뒤 한 번에 올리고, 더 높은 버전의 DB에는 쓰지 않습니다. DB의 버전 번호를 수동으로 낮추지 마세요.
- **복구** 두 앱이 닫힌 상태에서 현재 폴더의 이름을 바꿔 보존한 뒤 백업 폴더 전체를 이전 경로에 복사합니다. 다른 시점의 WAL, SHM 파일과 DB를 섞지 마세요. 호환되는 앱 하나에서 식별자와 기존 원고의 마지막 이력을 확인한 뒤 다른 앱을 연결합니다.
- **제거** ChatGPT의 백그라운드 서비스를 먼저 [끕니다](#서비스-끄고-켜기). Claude의 확장 관리에서 사용을 중지하고 제거합니다. ChatGPT에서 Citation Review를 제거하거나, 같은 프로필에서 `codex plugin remove citation-review@citation-review`를 사용합니다. 별도 marketplace가 더 필요 없으면 `codex plugin marketplace remove citation-review`로 등록을 해제합니다. 원고와 PDF 폴더는 그대로 두세요.
- **초기화** 앱을 종료하고 프로젝트 안의 `.citation-review`(이전 프로젝트는 `.med-ref`)를 별도 위치에 옮긴 뒤 다시 검토를 요청합니다. 새 DB에 과거 판정을 옮기지 않습니다.
