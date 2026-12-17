# med-ref

**ChatGPT Desktop의 Codex 로컬 작업과 Claude Cowork에서 원고의 인용을 내 컴퓨터에 저장한 논문 PDF와 대조하는 플러그인입니다.** 문장마다 어떤 판본의 몇 쪽에서 근거를 찾았는지 기록합니다. 원고를 고치면 다시 확인할 위치를 표시하고, 연구자가 승인하면 원본을 보존한 채 투고용 사본과 참고문헌 파일을 만듭니다.

[ChatGPT Desktop 설치](#chatgpt-desktop) / [설치 및 제거](docs/install-ko.md) / [예제 원고로 실습](docs/practice-ko.md) / [macOS 검증 결과](docs/validation/desktop-macos.md) / [시험 기록과 한계](docs/validation/results.md)

## 같은 논문을 인용한 두 문장

[실습 원고](practice/student.md)의 첫 번째와 세 번째 문장은 같은 논문을 인용합니다. 이 논문은 단면 연구에서 A와 B의 연관성을 관찰했고, A를 줄이는 중재는 시험하지 않았습니다.

| 원고의 문장 | PDF 3쪽과 대조한 결과 |
|---|---|
| A와 B는 관련이 있었다. | 연구에서 관찰한 연관성과 일치합니다. |
| A를 줄이면 B가 감소한다. | 인과관계를 주장합니다. 이 논문으로는 중재 효과를 확인할 수 없습니다. |

두 문장의 참고문헌 번호는 같습니다. 근거에 대한 판단은 각각 기록하므로 세 번째 문장을 고쳐도 첫 번째 문장의 검토 이력을 이어갈 수 있습니다.

## 빠른 시작

### ChatGPT Desktop

**med-ref는 내 컴퓨터에서 실행하는 로컬 작업에서만 사용할 수 있습니다.** 일반 ChatGPT 채팅과 클라우드 작업에서는 도구가 연결되지 않습니다. **File → Open Folder**로 연 폴더 프로젝트 안에서 일반 채팅을 하거나 `@med-ref`를 불러와도 마찬가지입니다.

1. **Plugins → Add → Add a marketplace**를 선택합니다.
2. 저장소 주소에 `https://github.com/junhewk/med-ref`를 입력하고 등록합니다.
3. 추가한 **med-ref** 마켓플레이스에서 **med-ref**를 설치합니다.
4. 왼쪽 위 **ChatGPT** 메뉴에서 **Codex**로 전환합니다. 새 대화의 실행 위치를 [**Work in → This computer**](https://learn.chatgpt.com/docs/environments/modes)로 설정하고 **Choose project**에서 작업 폴더에 연결된 프로젝트를 선택합니다.
5. “med-ref의 `doctor`를 실행하고 실제로 호출한 도구 이름과 결과를 알려 줘”라고 요청합니다. `mcp__med_ref__doctor`와 같은 도구 이름과 실행 결과가 나오면 연결된 것입니다. 처음 설치했다면 `setup_required`가 정상입니다.

일반 ChatGPT 채팅에서 답변에 호출한 `doctor` 도구 이름이 없으면 이 대화는 클라우드에서 실행 중입니다. [로컬 작업을 새로 열거나 작업 폴더에서 `codex exec`로 확인](docs/install-ko.md#로컬-작업에서-연결-확인하기)하세요. 로컬에서도 도구가 없으면 [플러그인과 Node.js를 점검](docs/install-ko.md#앱에서-node를-찾지-못할-때)하세요.

GitHub에서 서버와 스킬을 함께 설치하므로 ZIP 다운로드나 별도 빌드가 필요 없습니다. ChatGPT가 실행하는 환경에서 [Node.js](https://nodejs.org/) 22.23.4 이상을 사용할 수 있어야 합니다.

GitHub에서 설치한 경우 새 스킬을 받거나 `server/index.mjs` 오류를 해결하려면 [마켓플레이스를 갱신하고 다시 설치](docs/install-ko.md#github에서-설치)하세요. Python, LibreOffice 또는 보관함의 [개인 경로](docs/install-ko.md#개인-경로를-지정할-때)는 0.1.2 사본에 다시 지정하세요. 이전에 `configure.py --node`를 썼다면 이 옵션을 빼고 [Node.js 폴더를 실행 경로에 추가](docs/install-ko.md#앱에서-node를-찾지-못할-때)하세요.

### Claude Desktop과 Cowork

[설치본 빌드](#설치본-빌드) 절차로 만든 `dist/med-ref-0.1.2.mcpb`를 Claude Desktop의 확장 설정에서 설치합니다. 확장을 켜고 이 컴퓨터에 연결된 새 Cowork 작업에서 `doctor`를 실행합니다.

### 첫 대조

두 앱 모두 설치본 0.1.2에 기존 서버를 그대로 포함하므로 `doctor`에는 서버 버전 0.1.1이 표시됩니다.

1. `doctor`가 `setup_required`를 반환하면 “med-ref의 `setup`을 실행해 줘”라고 요청합니다. 처음에는 한 앱에서만 보관함을 만듭니다.
2. 두 앱을 함께 쓰려면 각각 `doctor`를 실행해 `library_id`가 같은지 확인합니다. 한쪽에서 작업한 프로젝트와 검토 이력을 다른 쪽에서 이어갈 수 있습니다.
3. 로컬 설정 화면에서 PDF 폴더, 서지 파일, 원고와 출력 폴더를 용도별로 지정합니다. 실습할 때는 [합성 자료](practice/)의 `library`만 PDF 폴더로 등록하세요. `later/C.pdf`는 두 번째 대조에서 추가합니다.
4. 아래와 같이 요청하고 로컬 확인표에서 근거와 판본을 검토합니다. 최종 승인 후에만 사본을 내보낼 수 있습니다.

> 선택한 서지 파일과 노트를 가져오고 PDF 폴더를 색인해 줘. 원고에서 같은 논문을 여러 번 인용했다면 문장마다 따로 확인해 줘. 원문이 없거나 판본이 바뀐 위치를 먼저 보여 주고 로컬 확인표를 열어 줘.

## 지원 범위

| 작업 | 지원 내용 |
|---|---|
| 문헌 관리 | 하위 폴더 색인, 파일 이동과 중복 감지, 변경분 재색인, 중단한 작업 재개 |
| 인용 대조 | PMID, DOI, 노트명, 번호식 및 저자연도식 인용, 철회와 정정 및 재출판 관계 |
| 원고 처리 | DOCX와 Markdown 사본 생성, HWPX 부분 수정, DOC에서 DOCX로 변환, HWP 5.0에서 HWPX로 변환 |
| 서지 교환 | RIS, BibTeX, EndNote XML 가져오기와 RIS, BibTeX 내보내기 |
| 투고규정 | 구조화한 저널 규칙과 연구실 기준, [Journal of Oral Science 실습 예제](skills/med-ref/references/journal.md) |

DOC에는 LibreOffice가, HWP와 HWPX에는 [전용 Python 환경](packaging/requirements-hwpx.txt)이 필요합니다. 기존 Word 서지 필드와 추적 변경 등 안전하게 편집할 수 없는 위치는 보류합니다. OCR과 임의의 CSL 파일 실행은 지원하지 않습니다.

## 데이터와 승인

- PDF 색인과 검토 이력은 로컬 SQLite 보관함에 저장됩니다. 원고와 논문의 추출문이 포함되므로 접근 권한과 백업 위치를 관리하세요.
- **외부 서지 조회, 공개 원문 수집, 모델에 근거 발췌 전달은 기본적으로 모두 꺼져 있습니다.** 설정은 같은 보관함을 쓰는 두 앱과 모든 프로젝트에 적용됩니다. 전송을 끄면 연구자가 로컬 화면에서 원문을 직접 검토합니다.
- 모델의 제안과 연구자의 결정을 구분합니다. 승인 후 원고, 인용한 PDF나 규칙이 달라지면 내보내기를 중지합니다. 최종 제출 전에는 원문과 문서의 조판을 직접 확인하세요.

## 검증 결과

macOS에서 두 앱이 같은 보관함을 사용해 합성 PDF 6개, 100쪽을 색인했습니다. 여덟 인용에서 인과 표현 과장, 원문 부재, 철회된 판본을 확인했습니다. 수정본을 다시 대조하자 다섯 위치의 검토 이력이 유지됐고, 새로 추가한 PDF 한 개만 추출했습니다.

[자동 시험 26건](docs/validation/tests.json)이 모두 통과했습니다. 실제 앱에서는 미승인 출력 차단까지 확인했습니다. 연구자 승인 후 실제 앱에서의 출력, Word와 한컴에서의 재개봉, Windows 환경은 아직 검증하지 않았습니다.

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
| `med-ref-0.1.2.mcpb` | Claude Desktop의 확장 설정에서 로컬 파일을 선택합니다. |
| `med-ref-0.1.2-marketplace.zip` | ChatGPT에서 개인 경로를 지정할 때 압축을 풀고 `configure.py`로 설정한 뒤 [로컬 마켓플레이스로 등록](docs/install-ko.md)합니다. |
| `med-ref-0.1.2-practice.zip` | 별도 작업 폴더에 풀고 [실습 안내](docs/practice-ko.md)를 따릅니다. |

`dist/`에는 플러그인 단독 사본과 `SHA256SUMS`도 있습니다. 설치본은 서명되지 않았습니다. 검증 명령은 임시 폴더에서 두 패키지의 서버를 실행하고 같은 보관함에서 읽고 쓸 수 있는지 검사합니다.

## 개발과 시험

저장소 최상위에서 빌드한 뒤 실행합니다.

| 명령 | 동작 |
|---|---|
| `npm run demo` | 임시 보관함에서 합성 자료로 첫 대조를 실행하고 프로젝트와 대조 ID를 출력합니다. |
| `npm test` | 타입과 문서 보존, 인용 대조, 승인 및 재개 동작을 검사합니다. |
| `python3 scripts/check-index.py` | 합성 PDF 1,000개를 색인하고 재실행 성능과 중단 후 복구를 검사합니다. |
| `python3 scripts/make_practice.py OUTPUT_DIR` | [고정 예제](fixtures/eight-markers-three-issues.json)에서 `OUTPUT_DIR/practice/` 자료를 다시 만듭니다. |

GitHub 마켓플레이스는 [plugins/med-ref](plugins/med-ref/)에 커밋된 파일을 설치합니다. 배포할 때는 소스와 원본 문서를 수정한 뒤 `npm run build`와 `python3 scripts/package.py`를 다시 실행하세요. 이 과정에서 플러그인의 `server/`, `skills/`, `docs/`, `practice/`를 갱신합니다. 변경분을 `git add`로 준비한 뒤 `python3 scripts/verify_packages.py --check-git`을 실행하면 커밋할 파일과 배포 ZIP이 일치하는지 확인할 수 있습니다.

시연 전에는 셸의 `MED_REF_LIBRARY_ID` 고정값을 해제하세요. 시연용 보관함은 외부 문헌 조회를 차단하고 합성 발췌의 모델 전달을 허용합니다. 자동 시험에서 DOC, HWP, HWPX를 모두 검사하려면 `MED_REF_SOFFICE`와 `MED_REF_PYTHON`에 실행 파일의 절대 경로를 지정하세요.

공통 엔진은 [src/core](src/core/), 도구 계약은 [MCP 어댑터](src/adapters/mcp.ts), 근거 검토와 이력 관리는 [src/verification](src/verification/), 문서 처리는 [src/documents](src/documents/)에 있습니다. 플러그인 사용 지침은 [SKILL.md](skills/med-ref/SKILL.md)에 있습니다.

프로젝트 자체의 배포 라이선스는 아직 정하지 않았습니다. 사용한 라이브러리와 글꼴의 라이선스는 [구성 요소와 고지](docs/components.md)를 참고하세요.
