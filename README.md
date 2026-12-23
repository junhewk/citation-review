# Citation Review (인용 검토)

**서지를 따로 관리하지 말고 원고에 바로 doi만 적어두시면 됩니다. 나머지 작업은 AI에게 맡기세요.**

ChatGPT와 Claude의 대화 안에서 원고의 인용을 내 컴퓨터의 논문 PDF와 대조하는 플러그인입니다. 서지 정보 조회, 철회와 정정 확인, 원문 대조, 판정, 번호 매기기와 참고문헌 목록 작성까지 에이전트가 처리합니다. 결과는 원본을 그대로 둔 새 사본으로 저장합니다. 따로 여는 웹 화면은 없습니다.

```text
0.12% 클로르헥시딘 양치액은 4주 후 치태 지수를 31% 줄였다[DOI 10.1000/example].
두 연구는 4주 이상 관찰하였다[PMID 40000001, 40000002].
```

대괄호 안에는 `DOI`, `PMID`, 직접 적어 둔 노트 이름을 씁니다. `[doi:10.…]`, `[10.…]`, `[https://doi.org/10.…]`처럼 써도 읽습니다. 서지 파일이나 인용 규칙 파일은 없어도 됩니다. RIS, BibTeX, 저널 규칙을 가진 경우에는 함께 지정할 수 있고, 기존의 번호식과 저자연도식 원고도 읽습니다.

[ChatGPT Desktop 설치](#chatgpt-desktop) / [설치 및 제거](docs/install-ko.md) / [대학원 실습 키트](#대학원-실습-키트) / [합성 자료 실습](docs/practice-ko.md) / [macOS 검증 결과](docs/validation/desktop-macos.md) / [시험 기록과 한계](docs/validation/results.md)

## 같은 논문을 인용한 두 문장

[실습 원고](practice/student.md)의 첫 번째와 세 번째 문장은 같은 논문을 인용합니다. 이 논문은 단면 연구에서 A와 B의 연관성을 관찰했고, A를 줄이는 중재는 시험하지 않았습니다.

| 원고의 문장 | PDF 3쪽과 대조한 결과 |
|---|---|
| A와 B는 관련이 있었다. | 연구에서 관찰한 연관성과 일치합니다. |
| A를 줄이면 B가 감소한다. | 인과관계를 주장합니다. 이 논문으로는 중재 효과를 확인할 수 없습니다. |

두 문장의 참고문헌 번호는 같습니다. 판정은 문장마다 따로 기록합니다. 원고를 고쳐 다시 검토하면 바뀐 문장과, 바로 앞 문단이 바뀐 문단의 문장을 다시 판정하고 나머지 판정은 이어집니다.

이 제품은 0.3.0부터 Citation Review입니다. 0.2.0까지의 이름은 med-ref였습니다. med-ref로 검토하던 프로젝트의 `.med-ref/` 폴더는 그대로 이어서 사용합니다.

## 빠른 시작

### ChatGPT Desktop

**ChatGPT Desktop의 일반 채팅(Work)에서 사용합니다.** 명령줄 도구를 설치하거나 터미널에 명령을 입력할 필요가 없습니다.

Windows에서는 GitHub에서 플러그인을 가져올 때 쓸 [Git for Windows](https://git-scm.com/install/windows)와 Citation Review를 실행할 [Node.js](https://nodejs.org/en/download)를 준비하세요. 이미 사용할 수 있는 프로그램은 다시 설치할 필요가 없습니다. 새로 설치했다면 ChatGPT를 완전히 종료하고 다시 여세요.

1. **Plugins → Add → Add a marketplace**를 선택합니다.
2. 저장소 주소에 `https://github.com/junhewk/citation-review`를 입력하고 등록합니다.
3. 추가한 **Citation Review** 마켓플레이스에서 출처와 버전 **0.3.2**을 확인하고 **Citation Review**를 설치합니다.
4. 새 대화에 아래 문장을 입력하세요. 버전이 `0.3.2`이면 연결된 상태이니 바로 쓰면 됩니다.
5. Citation Review가 준비되었다는 알림이 나오면 ChatGPT를 완전히 종료했다가 다시 엽니다. 알림이 없어도 4번에서 연결되었다면 할 일이 없습니다.

> @citation-review 상태를 점검하고 버전을 알려 줘. 도구가 없으면 여기서 멈춰 줘.

검토를 요청할 때는 원고와 PDF가 들어 있는 폴더의 절대 경로를 함께 알려 주세요.

알림은 이 컴퓨터에 백그라운드 서비스를 설치했다는 뜻입니다. 플러그인에 직접 연결하지 못하는 채팅은 이 서비스를 통해 연결됩니다. 끄거나 다시 켤 때는 대화에서 "citation-review 백그라운드 서비스를 꺼 줘"처럼 말하면 됩니다. [서비스가 설치하는 것](docs/install-ko.md#일반-채팅work에서-사용하기)

도구가 보이지 않으면 [로컬 작업에서 연결을 확인](docs/install-ko.md#로컬-작업에서-연결-확인하기)하고 [플러그인과 Node.js를 점검](docs/install-ko.md#앱에서-node를-찾지-못할-때)하세요.

GitHub에서 서버와 스킬을 함께 설치하므로 ZIP 다운로드나 별도 빌드가 필요 없습니다. macOS에도 [Node.js](https://nodejs.org/en/download)가 있어야 합니다. 22.23.4보다 낮은 버전으로 시작하면 이 컴퓨터의 다른 Node.js나 ChatGPT에 들어 있는 Node.js를 스스로 찾아 씁니다.

업데이트할 때는 [마켓플레이스를 갱신하고 다시 설치](docs/install-ko.md#github에서-설치)하세요. Python의 [개인 경로](docs/install-ko.md#개인-경로를-지정할-때)를 지정했다면 새 사본에 다시 적용하세요.

### Claude Desktop과 Cowork

[릴리스](https://github.com/junhewk/citation-review/releases/latest)에서 `citation-review-0.3.2.mcpb`를 내려받아 두 번 클릭하거나 Claude Desktop의 확장 설정에서 설치합니다. 확장을 켜고 이 컴퓨터에 연결된 새 Cowork 작업에서 상태 점검을 요청합니다.

### 첫 검토

1. 작업 폴더 하나에 원고와 PDF를 둡니다. 검토 기록과 색인은 그 안의 `.citation-review/`에만 만듭니다. med-ref로 검토한 프로젝트는 기존 `.med-ref/`를 그대로 사용하며, 두 폴더가 함께 있으면 어느 쪽인지 고르지 않고 멈춥니다.
2. 대화에서 그 폴더를 열고 원고 이름을 말합니다.

> student.docx의 인용을 검토해 줘. PDF는 library 폴더에 있어.

3. 에이전트가 문장별 판정, 문제가 있는 인용, 처리하지 못한 인용과 그 이유, 만든 파일을 알려 줍니다. PDF를 직접 열거나 화면에서 항목을 고를 일은 없습니다. 사본은 `output/`에 저장하고 원본은 바꾸지 않습니다.

PDF가 폴더에 없는 논문은 확인할 수 없는 인용으로 남습니다. 공개 원문을 내려받거나 문헌을 검색하는 일은 "공개 원문을 받아 줘"처럼 요청할 때만 합니다.

다른 앱에서 이어가려면 같은 실제 폴더를 엽니다. 다른 폴더의 기록은 섞이지 않습니다. [도구와 인자](docs/install-ko.md#프로젝트에서-mcp-호출하기)를 참고하세요.

## 대학원 실습 키트

보건의료 분야 대학원 강의 및 세미나에서 초안의 인용 검토, 원문 PDF 추가 색인, 수정본의 변경 추적, 번호를 붙인 사본 만들기를 실습합니다. Windows x64 또는 macOS Apple Silicon용 오프라인 키트에는 Citation Review 설치본, ChatGPT용 Node.js 실행 파일 및 실습 자료가 포함됩니다. 사용할 데스크톱 앱은 미리 설치하고 로그인하세요. 운영체제에 맞는 ZIP을 다운로드 폴더 등 로컬 폴더에 풀고 `시작.html`을 열어 ChatGPT Desktop의 Codex 또는 Claude Desktop의 Cowork를 선택하세요. [키트 빌드 방법](#실습-키트-빌드)

`start.html`과 `guide.js`는 앱 설치부터 선택 실습까지 안내합니다. `project/`에는 초안과 수정본 DOCX, RIS 서지, 인용 규칙 JSON, PRISMA 및 STROBE 원문 PDF 세 편이 있습니다. 논문과 배포 구성 요소의 출처는 `sources.md`에 기록했습니다. [실습 키트 소스](classroom/)

## 지원 범위

| 작업 | 지원 내용 |
|---|---|
| 인용 표기 | `[DOI …]`, `[PMID …]`, `[노트 이름]`, 번호식 및 저자연도식 인용 |
| 서지 확인 | 원고의 DOI와 PMID 조회, 철회와 정정 및 재출판 관계, 판본 구분 |
| 문헌 관리 | 하위 폴더 색인, 파일 이동과 중복 감지, 변경분 재색인, 중단한 작업 재개 |
| 원고 처리 | DOCX와 Markdown 사본 생성, HWPX 부분 수정, DOC에서 DOCX로 변환, HWP 5.0에서 HWPX로 변환 |
| 서지 교환 | RIS, BibTeX, EndNote XML 가져오기와 RIS, BibTeX 내보내기 |
| 투고규정 | 번호식, Journal of Oral Science, [직접 만든 저널 규칙과 연구실 기준](skills/citation-review/references/journal.md) |

DOC, HWP 및 HWPX에는 [전용 Python 환경](packaging/requirements-hwpx.txt)이 필요합니다. 기존 Word 서지 필드와 추적 변경처럼 안전하게 고칠 수 없는 위치의 인용은 바꾸지 않고 보고합니다. OCR과 임의의 CSL 파일 실행은 지원하지 않습니다. 스캔한 쪽이나 표를 읽은 내용은 "글자로 대조하지 못함"으로 함께 기록합니다.

macOS의 Claude에서 파일 선택기가 가상환경의 Python을 원래 실행 파일 경로로 바꿀 수 있습니다. 이때는 확장 설정의 **DOC, HWP 및 HWPX용 Python** 입력란에 가상환경의 `bin/python` 절대 경로를 직접 붙여 넣고 저장하세요. 저장한 뒤 대화에서 "이 작업 폴더로 citation-review 상태를 점검해 줘"라고 요청해 DOC는 0.36.7, HWP와 HWPX는 7.3.1이 표시되는지 확인하세요.

## 데이터와 전송

- 프로젝트의 `.citation-review/`(이전 프로젝트는 `.med-ref/`)에는 원고와 논문의 추출문, 검토 이력이 들어 있습니다. 버전 관리와 공유 대상에서 제외하고 별도로 백업하세요. 0.2.0에서 올라온 프로젝트는 처음 열 때 `backups/`에 이전 데이터베이스를 복사한 뒤 형식을 바꿉니다.
- **원고의 인용 문장과 논문의 관련 문장은 대화에 쓰는 모델이 읽습니다.** 에이전트가 PDF를 직접 열 수도 있습니다.
- **원고에 적은 DOI와 PMID는 PubMed와 Crossref에 조회합니다. 이때 식별자만 보내고 원고 내용, 파일 이름, 사용자 정보는 보내지 않습니다.** 끄려면 "외부 조회를 꺼 줘"라고 말하세요. 이전에 조회를 끈 프로젝트는 꺼진 상태를 유지합니다.
- 판정은 에이전트의 판단으로 기록하며 사람의 승인이 아닙니다. 사용자가 대화에서 말한 결정은 대화에서 전달받은 것으로 따로 남깁니다. 검토한 뒤 원고, 인용한 PDF나 규칙이 달라지면 내보내기를 멈추고 다시 검토합니다. 문서의 조판은 확인하지 않으며, 최종 제출 원고의 책임은 저자에게 있습니다.

## 검증 결과

0.3.0의 토큰 사용량은 [토큰 측정 기록](docs/validation/token-benchmark.md)에 있습니다. 0.2.0(당시 이름 med-ref)에서는 macOS의 프로젝트 폴더 동작, PDF 자동 연결과 MCP 전송량을 확인했습니다. [0.2.0 검증 기록](docs/validation/project-mcp.md)

이전 버전의 검증 범위는 당시 시험 기록에서 확인할 수 있습니다. [이전 데스크톱 시험](docs/validation/desktop-macos.md) / [합성 회귀 시험 기록](docs/validation/results.md)

## 설치본 빌드

Claude용 확장이나 배포용 ZIP이 필요할 때 실행합니다. 빌드에는 Node.js 22.23.4 이상과 npm이 필요합니다. 패키지를 만들고 검증할 때는 Python 3.10 이상을 권장합니다. Windows에서는 `python3` 대신 `py -3`을 쓸 수 있습니다.

```sh
git clone https://github.com/junhewk/citation-review.git
cd citation-review
npm ci
npm run build
python3 scripts/package.py
python3 scripts/verify_packages.py
```

| `dist/`에 생성되는 파일 | 사용 방법 |
|---|---|
| `citation-review-0.3.2.mcpb` | Claude Desktop의 확장 설정에서 로컬 파일을 선택합니다. |
| `citation-review-0.3.2-marketplace.zip` | ChatGPT에서 개인 경로를 지정할 때 압축을 풀고 `configure.py`로 설정한 뒤 [로컬 마켓플레이스로 등록](docs/install-ko.md)합니다. |
| `citation-review-0.3.2-practice.zip` | 별도 작업 폴더에 풀고 [실습 안내](docs/practice-ko.md)를 따릅니다. |

`dist/`에는 플러그인 단독 사본과 `SHA256SUMS`도 있습니다. 설치본은 서명되지 않았습니다. 검증 명령은 임시 프로젝트에 두 패키지를 연결해 검토, 판정, 내보내기, 재시작과 HTTP 응답을 검사합니다.

### 실습 키트 빌드

위에서 생성한 `dist/citation-review-0.3.2-marketplace.zip`과 `dist/citation-review-0.3.2.mcpb`를 사용합니다. PDF 텍스트 검사에 필요한 `pypdf`를 패키징에 쓸 Python 환경에 설치하세요. 빌드할 키트에 맞는 Node.js 22.24.0 공식 배포본을 내려받으세요.

| 대상 | Node.js 공식 배포본 | `dist/`에 생성되는 파일 |
|---|---|---|
| Windows x64 | [node-v22.24.0-win-x64.zip](https://nodejs.org/download/release/v22.24.0/node-v22.24.0-win-x64.zip) | `citation-review-0.3.2-windows-x64.zip` |
| macOS Apple Silicon(arm64) | [node-v22.24.0-darwin-arm64.tar.gz](https://nodejs.org/download/release/v22.24.0/node-v22.24.0-darwin-arm64.tar.gz) | `citation-review-0.3.2-macos-arm64.zip` |

명령에 내려받은 파일 경로를 하나 이상 지정하세요.

```sh
python3 scripts/package_classroom.py node-v22.24.0-win-x64.zip node-v22.24.0-darwin-arm64.tar.gz
```

이 명령은 배포본의 SHA-256으로 대상을 확인하고, ZIP에 넣을 Node.js 실행 파일의 SHA-256도 검사합니다. macOS 키트는 압축을 풀 때 Node.js 실행 권한을 보존합니다. 각 ZIP에는 `시작.html`, `준비/`의 ChatGPT 로컬 마켓플레이스와 Node.js 실행 파일 및 라이선스, Claude 설치 파일, `실습/ChatGPT/`와 `실습/Claude/`의 프로젝트가 들어 있습니다. [패키징 스크립트](scripts/package_classroom.py)

## 개발과 시험

저장소 최상위에서 실행합니다. 시연과 색인 벤치마크에는 `npm run build`로 만든 서버가 필요합니다.

| 명령 | 동작 |
|---|---|
| `npm run demo` | 임시 프로젝트에서 합성 자료로 첫 검토를 실행하고 결과를 출력합니다. 외부 조회를 하지 않습니다. |
| `npm test` | 타입과 문서 보존, 검토와 내보내기, 데이터베이스 업그레이드, 재개 동작을 검사합니다. |
| `python3 scripts/check-index.py` | 합성 PDF 1,000개를 색인하고 재실행 성능과 중단 후 복구를 검사합니다. |
| `python3 scripts/make_practice.py OUTPUT_DIR` | [고정 예제](fixtures/eight-markers-three-issues.json)에서 `OUTPUT_DIR/practice/` 자료를 다시 만듭니다. |

GitHub 마켓플레이스는 [plugins/citation-review](plugins/citation-review/)에 커밋된 파일을 설치합니다. 배포할 때는 소스와 원본 문서를 수정한 뒤 `npm run build`와 `python3 scripts/package.py`를 다시 실행하세요. 이 과정에서 플러그인의 `server/`, `skills/`, `docs/`, `practice/`를 갱신합니다. 변경분을 `git add`로 준비한 뒤 `python3 scripts/verify_packages.py --check-git`을 실행하면 커밋할 파일과 배포 ZIP이 일치하는지 확인할 수 있습니다.

자동 시험에서 DOC, HWP, HWPX를 모두 검사하려면 `CITATION_REVIEW_PYTHON`에 전용 환경의 Python 실행 파일의 절대 경로를 지정하세요.

공통 엔진은 [src/core](src/core/), 도구 계약은 [MCP 어댑터](src/adapters/mcp.ts), 근거 검토와 이력 관리는 [src/verification](src/verification/), 문서 처리는 [src/documents](src/documents/)에 있습니다. 플러그인 사용 지침은 [SKILL.md](skills/citation-review/SKILL.md)에 있습니다.

## 라이선스

[PolyForm Noncommercial License 1.0.0](LICENSE)을 적용합니다. 연구, 교육을 포함한 비상업적 목적으로 사용, 수정, 공유할 수 있습니다. 교육기관, 공공 연구기관과 공공 보건기관의 사용도 허용합니다. 상업적으로 쓰려면 별도 허락이 필요하니 이슈로 문의하세요.

이 라이선스는 함께 배포하는 다른 저작물에는 적용되지 않습니다. 실습용 PLOS Medicine 논문은 [자료 출처](classroom/sources.md)의 Creative Commons 저작자표시 조건을 따릅니다. 사용한 라이브러리와 글꼴의 라이선스는 [구성 요소와 고지](docs/components.md)를 참고하세요.
