# med-ref

**ChatGPT Desktop의 Codex 로컬 작업과 Claude Cowork에서 원고의 인용을 내 컴퓨터에 저장한 논문 PDF와 대조하는 플러그인입니다.** 문장마다 어떤 판본의 몇 쪽에서 근거를 찾았는지 기록합니다. 원고를 고치면 다시 확인할 위치를 표시하고, 연구자가 승인하면 원본을 보존한 채 투고용 사본과 참고문헌 파일을 만듭니다.

[ChatGPT Desktop 설치](#chatgpt-desktop) / [설치 및 제거](docs/install-ko.md) / [대학원 Windows 실습](#대학원-windows-실습) / [합성 자료 실습](docs/practice-ko.md) / [macOS 검증 결과](docs/validation/desktop-macos.md) / [시험 기록과 한계](docs/validation/results.md)

## 같은 논문을 인용한 두 문장

[실습 원고](practice/student.md)의 첫 번째와 세 번째 문장은 같은 논문을 인용합니다. 이 논문은 단면 연구에서 A와 B의 연관성을 관찰했고, A를 줄이는 중재는 시험하지 않았습니다.

| 원고의 문장 | PDF 3쪽과 대조한 결과 |
|---|---|
| A와 B는 관련이 있었다. | 연구에서 관찰한 연관성과 일치합니다. |
| A를 줄이면 B가 감소한다. | 인과관계를 주장합니다. 이 논문으로는 중재 효과를 확인할 수 없습니다. |

두 문장의 참고문헌 번호는 같습니다. 근거에 대한 판단은 각각 기록하므로 세 번째 문장을 고쳐도 첫 번째 문장의 검토 이력을 이어갈 수 있습니다.

## 빠른 시작

### ChatGPT Desktop

**ChatGPT Desktop에서 설치하고 실행합니다.** 아래에서 선택하는 Codex는 ChatGPT 앱 안의 작업 모드입니다. 별도 Codex CLI를 설치하거나 PowerShell에 명령을 입력할 필요가 없습니다.

Windows에서는 GitHub에서 플러그인을 가져올 때 쓸 [Git for Windows](https://git-scm.com/install/windows)와 med-ref를 실행할 [Node.js](https://nodejs.org/en/download) 22.23.4 이상을 준비하세요. 이미 사용할 수 있는 프로그램은 다시 설치할 필요가 없습니다. 새로 설치했다면 ChatGPT를 완전히 종료하고 다시 여세요.

1. **Plugins → Add → Add a marketplace**를 선택합니다.
2. 저장소 주소에 `https://github.com/junhewk/med-ref`를 입력하고 등록합니다.
3. 추가한 **med-ref** 마켓플레이스에서 출처와 버전 **0.2.0**을 확인하고 **med-ref**를 설치합니다.
4. 왼쪽 위 **ChatGPT** 메뉴에서 **Codex**로 전환합니다. 새 대화에서 [**Work in → This computer**](https://learn.chatgpt.com/docs/environments/modes)를 먼저 선택하고 **Choose project**에서 원고와 PDF가 들어 있는 실습 폴더를 엽니다.
5. 아래 문장을 입력하세요. 실제 도구 호출 결과에서 버전 `0.2.0`과 선택한 프로젝트의 연결 상태를 확인합니다.

> 이 프로젝트 폴더를 med-ref의 open_project로 열어 줘. 반환된 workspace로 doctor를 실행하고 실제 호출한 도구 이름과 버전, 연결 상태를 알려 줘. 도구가 없으면 여기서 멈춰 줘.

**Work in the cloud isn't available for this project**가 표시되면 새 Codex 대화에서 실행 위치를 **This computer**로 바꾼 뒤 실습 폴더를 선택하세요. 폴더를 여는 것만으로 일반 채팅이 로컬 작업으로 전환되지는 않습니다.

도구가 보이지 않으면 [로컬 작업에서 연결을 확인](docs/install-ko.md#로컬-작업에서-연결-확인하기)하고 [플러그인과 Node.js를 점검](docs/install-ko.md#앱에서-node를-찾지-못할-때)하세요.

GitHub에서 서버와 스킬을 함께 설치하므로 ZIP 다운로드나 별도 빌드가 필요 없습니다. macOS에서도 앱이 [Node.js](https://nodejs.org/en/download) 22.23.4 이상을 실행할 수 있어야 합니다.

업데이트할 때는 [마켓플레이스를 갱신하고 다시 설치](docs/install-ko.md#github에서-설치)하세요. Python의 [개인 경로](docs/install-ko.md#개인-경로를-지정할-때)를 지정했다면 새 사본에 다시 적용하세요.

### Claude Desktop과 Cowork

[설치본 빌드](#설치본-빌드) 절차로 만든 `dist/med-ref-0.2.0.mcpb`를 Claude Desktop의 확장 설정에서 설치합니다. 확장을 켜고 이 컴퓨터에 연결된 새 Cowork 작업에서 `doctor`를 실행합니다.

### 첫 대조

1. 작업 폴더 안에 원고, PDF 폴더, 서지 파일과 출력 폴더를 둡니다. 프로젝트를 열면 그 안의 `.med-ref/`에만 DB와 색인을 만듭니다.
2. 사용할 파일을 프로젝트 기준 상대 경로로 지정합니다. 다음 요청은 [실습 자료](practice/)를 작업 폴더로 연 예시입니다.
3. 결과에서 다시 확인할 위치를 살펴보고 원할 때만 확인표를 여세요. 사람이 승인한 뒤 사본을 만들 수 있습니다.

> 현재 프로젝트를 med-ref로 열고 student.docx를 대조해 줘. PDF는 library 폴더만 쓰고 mock-records.json과 ISO 3950.md를 가져와. 규칙은 jos-example.json을 적용해 줘.

다른 앱에서 이어가려면 같은 실제 폴더를 엽니다. 다른 폴더의 기록은 섞이지 않습니다. [도구별 인자와 사용 예시](docs/install-ko.md#프로젝트에서-mcp-호출하기)를 참고하세요.

## 대학원 Windows 실습

보건의료 분야 대학원 강의 및 세미나에서 초안의 인용 대조, 원문 PDF 추가 색인, 수정본의 변경 추적, 로컬 확인표에서의 원문 검증을 실습합니다. Windows x64용 오프라인 키트에는 med-ref 설치본과 실습 자료가 포함됩니다. 사용할 데스크톱 앱은 미리 설치하고 로그인하세요. ZIP을 로컬 폴더에 풀고 `시작.html`을 열어 ChatGPT Desktop의 Codex 또는 Claude Desktop의 Cowork를 선택합니다. [키트 빌드 방법](#windows-실습-키트-빌드)

`start.html`과 `guide.js`는 앱 설치부터 선택 실습까지 안내합니다. `project/`에는 초안과 수정본 DOCX, RIS 서지, 인용 규칙 JSON, PRISMA 및 STROBE 원문 PDF 세 편이 있습니다. 논문과 배포 구성 요소의 출처는 `sources.md`에 기록했습니다. [실습 키트 소스](classroom/)

## 지원 범위

| 작업 | 지원 내용 |
|---|---|
| 문헌 관리 | 하위 폴더 색인, 파일 이동과 중복 감지, 변경분 재색인, 중단한 작업 재개 |
| 인용 대조 | PMID, DOI, 노트명, 번호식 및 저자연도식 인용, 철회와 정정 및 재출판 관계 |
| 원고 처리 | DOCX와 Markdown 사본 생성, HWPX 부분 수정, DOC에서 DOCX로 변환, HWP 5.0에서 HWPX로 변환 |
| 서지 교환 | RIS, BibTeX, EndNote XML 가져오기와 RIS, BibTeX 내보내기 |
| 투고규정 | 구조화한 저널 규칙과 연구실 기준, [Journal of Oral Science 실습 예제](skills/med-ref/references/journal.md) |

DOC, HWP 및 HWPX에는 [전용 Python 환경](packaging/requirements-hwpx.txt)이 필요합니다. 기존 Word 서지 필드와 추적 변경 등 안전하게 편집할 수 없는 위치는 보류합니다. OCR과 임의의 CSL 파일 실행은 지원하지 않습니다.

macOS의 Claude에서 파일 선택기가 가상환경의 Python을 원래 실행 파일 경로로 바꿀 수 있습니다. 이때는 확장 설정의 **DOC, HWP 및 HWPX용 Python** 입력란에 가상환경의 `bin/python` 절대 경로를 직접 붙여 넣고 저장하세요. 프로젝트를 연 뒤 `doctor`를 호출해 DOC는 0.36.7, HWP와 HWPX는 7.3.1이 표시되는지 확인하세요.

## 데이터와 승인

- 프로젝트의 `.med-ref/`에는 원고와 논문의 추출문, 인용 검토 이력이 들어 있습니다. 버전 관리와 공유 대상에서 제외하고 별도로 백업하세요.
- **외부 서지 조회, 공개 원문 수집, 모델에 근거 발췌 전달은 기본적으로 모두 꺼져 있습니다.** [권한을 바꿀 때](docs/install-ko.md#전송과-백업)는 해당 프로젝트에만 적용됩니다. 발췌 전송이 꺼져 있으면 연구자가 로컬 확인표에서 직접 읽습니다.
- 모델의 제안과 연구자의 결정을 구분합니다. 승인 후 원고, 인용한 PDF나 규칙이 달라지면 내보내기를 중지합니다. 최종 제출 전에는 원문과 문서의 조판을 직접 확인하세요.

## 검증 결과

0.2.0에서는 macOS의 프로젝트 폴더 동작, PDF 자동 연결과 MCP 전송량을 확인했습니다. [0.2.0 검증 기록](docs/validation/project-mcp.md)

이전 버전의 검증 범위는 당시 시험 기록에서 확인할 수 있습니다. [이전 데스크톱 시험](docs/validation/desktop-macos.md) / [합성 회귀 시험 기록](docs/validation/results.md)

## 설치본 빌드

Claude용 확장이나 배포용 ZIP이 필요할 때 실행합니다. 빌드에는 Node.js 22.23.4 이상과 npm이 필요합니다. 패키지를 만들고 검증할 때는 Python 3.10 이상을 권장합니다. Windows에서는 `python3` 대신 `py -3`을 쓸 수 있습니다.

```sh
git clone https://github.com/junhewk/med-ref.git
cd med-ref
npm ci
npm run build
python3 scripts/package.py
python3 scripts/verify_packages.py
```

| `dist/`에 생성되는 파일 | 사용 방법 |
|---|---|
| `med-ref-0.2.0.mcpb` | Claude Desktop의 확장 설정에서 로컬 파일을 선택합니다. |
| `med-ref-0.2.0-marketplace.zip` | ChatGPT에서 개인 경로를 지정할 때 압축을 풀고 `configure.py`로 설정한 뒤 [로컬 마켓플레이스로 등록](docs/install-ko.md)합니다. |
| `med-ref-0.2.0-practice.zip` | 별도 작업 폴더에 풀고 [실습 안내](docs/practice-ko.md)를 따릅니다. |

`dist/`에는 플러그인 단독 사본과 `SHA256SUMS`도 있습니다. 설치본은 서명되지 않았습니다. 검증 명령은 임시 프로젝트에 두 패키지를 연결해 양방향 조회, 재시작과 승인 전 출력 차단을 검사합니다.

### Windows 실습 키트 빌드

위에서 생성한 `dist/med-ref-0.2.0-marketplace.zip`과 `dist/med-ref-0.2.0.mcpb`를 사용합니다. PDF 텍스트 검사에 필요한 `pypdf`를 패키징에 쓸 Python 환경에 설치하고, 공식 Node.js ZIP을 저장소 최상위에 내려받으세요. [Node.js 22.24.0 Windows x64 ZIP](https://nodejs.org/download/release/v22.24.0/node-v22.24.0-win-x64.zip)

```sh
python3 scripts/package_classroom.py node-v22.24.0-win-x64.zip
```

이 명령은 Node.js ZIP과 `node.exe`의 SHA-256을 확인하고 `dist/med-ref-0.2.0-windows-x64.zip`을 생성합니다. ZIP에는 `시작.html`, `준비/`의 ChatGPT 로컬 마켓플레이스와 Node.js 실행 파일 및 라이선스, Claude 설치 파일, `실습/ChatGPT/`와 `실습/Claude/`의 프로젝트가 들어 있습니다. [패키징 스크립트](scripts/package_classroom.py)

## 개발과 시험

저장소 최상위에서 실행합니다. 시연과 색인 벤치마크에는 `npm run build`로 만든 서버가 필요합니다.

| 명령 | 동작 |
|---|---|
| `npm run demo` | 임시 프로젝트에서 합성 자료로 첫 대조를 실행하고 폴더와 대조 ID를 출력합니다. |
| `npm test` | 타입과 문서 보존, 인용 대조, 승인 및 재개 동작을 검사합니다. |
| `python3 scripts/check-index.py` | 합성 PDF 1,000개를 색인하고 재실행 성능과 중단 후 복구를 검사합니다. |
| `python3 scripts/make_practice.py OUTPUT_DIR` | [고정 예제](fixtures/eight-markers-three-issues.json)에서 `OUTPUT_DIR/practice/` 자료를 다시 만듭니다. |

GitHub 마켓플레이스는 [plugins/med-ref](plugins/med-ref/)에 커밋된 파일을 설치합니다. 배포할 때는 소스와 원본 문서를 수정한 뒤 `npm run build`와 `python3 scripts/package.py`를 다시 실행하세요. 이 과정에서 플러그인의 `server/`, `skills/`, `docs/`, `practice/`를 갱신합니다. 변경분을 `git add`로 준비한 뒤 `python3 scripts/verify_packages.py --check-git`을 실행하면 커밋할 파일과 배포 ZIP이 일치하는지 확인할 수 있습니다.

시연용 프로젝트는 외부 문헌 조회를 차단하고 합성 발췌의 모델 전달을 허용합니다. 자동 시험에서 DOC, HWP, HWPX를 모두 검사하려면 `MED_REF_PYTHON`에 전용 환경의 Python 실행 파일의 절대 경로를 지정하세요.

공통 엔진은 [src/core](src/core/), 도구 계약은 [MCP 어댑터](src/adapters/mcp.ts), 근거 검토와 이력 관리는 [src/verification](src/verification/), 문서 처리는 [src/documents](src/documents/)에 있습니다. 플러그인 사용 지침은 [SKILL.md](skills/med-ref/SKILL.md)에 있습니다.

프로젝트 자체의 배포 라이선스는 아직 정하지 않았습니다. 사용한 라이브러리와 글꼴의 라이선스는 [구성 요소와 고지](docs/components.md)를 참고하세요.
