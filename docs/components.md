# 배포 구성과 출처

제품 이름은 0.3.0부터 Citation Review(인용 검토)다. 아래 문단의 med-ref는 당시 이름이다.

med-ref 0.1.2는 별도 저장소의 로컬 개발판이다. 플러그인의 스킬과 설치 안내를 갱신했으며 두 앱의 설치본에 기존 서버 0.1.1을 그대로 포함한다. 프로젝트 자체에는 0.3.2부터 PolyForm Noncommercial License 1.0.0을 적용한다(`LICENSE`). 이 저장소에서 설치본을 로컬로 빌드할 수 있다. [med-lit 0.5.4](https://github.com/junhewk/med-lit-mcp/tree/v0.5.4)의 구조와 [데스크톱 실행 기록](https://github.com/junhewk/med-lit-mcp/blob/main/docs/validation/typescript-port-20261203.md)을 참고했다. med-lit 소스와 실행 파일은 포함하지 않는다.

## 설치본에 들어 있는 구성 요소

| 구성 | 버전 및 출처 | 라이선스와 고지 위치 |
|---|---|---|
| PDF 텍스트 추출 | [pdfjs-dist 4.10.38](https://www.npmjs.com/package/pdfjs-dist/v/4.10.38) | Apache-2.0, `server/pdfjs/LICENSE` |
| 표준 글꼴과 문자 대응표 | 위 배포본의 Foxit, Liberation, Adobe CMap | `server/pdfjs/standard_fonts/LICENSE_FOXIT`, `LICENSE_LIBERATION`, `server/pdfjs/cmaps/LICENSE` |
| ZIP 처리 | [fflate 0.8.3](https://www.npmjs.com/package/fflate/v/0.8.3) | MIT, `server/licenses/fflate.txt` |
| XML 처리 | [saxes 6.0.0](https://github.com/lddubeau/saxes/blob/v6.0.0/LICENSE), [xmlchars 2.2.0](https://www.npmjs.com/package/xmlchars/v/2.2.0) | ISC와 MIT, `server/licenses/saxes.txt` 및 `xmlchars.txt` |
| 입력 검증 | [Zod 4.6.7](https://www.npmjs.com/package/zod/v/4.6.7) | MIT, `server/licenses/zod.txt` |
| Codex 설정 읽기 | [smol-toml 1.9.1](https://www.npmjs.com/package/smol-toml/v/1.9.1) | BSD-3-Clause, `server/licenses/smol-toml.txt` |

HTTP 전송과 백그라운드 서비스 설치 방식은 [evidence-review](https://github.com/junhewk/med-lit-mcp)의 구현을 참고해 더 작게 다시 작성했다. 두 서비스는 포트, 설정 폴더, 서비스 이름과 접속 토큰을 공유하지 않는다.

PDF.js의 선택적 네이티브 캔버스 모듈은 포함하지 않는다. 이 버전의 표준 글꼴, CMap, 이미지 디코더와 작업자 파일을 서버와 함께 배치한다. PDF 페이지의 텍스트를 가져오며 자체 OCR은 제공하지 않는다. 이미지로만 된 쪽은 모델이 PDF를 직접 읽을 수 있고, 그 인용문은 글자 대조를 거치지 않았다고 기록한다. 실습 문서에서 지정한 시스템 글꼴 자체는 재배포하지 않는다.

## 사용자가 선택하는 외부 실행 환경

- [Node.js](https://nodejs.org/) 22.23.4 이상을 기준으로 한다. Node의 내장 [SQLite](https://www.sqlite.org/)에서 [FTS5](https://www.sqlite.org/fts5.html)와 [WAL](https://www.sqlite.org/wal.html)을 사용한다. 런타임과 해당 구성 요소의 고지는 Node 배포본에서 확인한다.
- [python-hwpx 7.3.1](https://github.com/airmang/python-hwpx/tree/v7.3.1)은 Apache-2.0, [lxml 6.2.1](https://pypi.org/project/lxml/6.2.1/)은 BSD-3-Clause다. Python과 두 패키지는 별도로 설치한다. 설치본에는 이들을 호출하는 작업자 스크립트가 들어 있다.
- DOC를 변환할 때 별도로 설치한 [msdoc2docx 0.36.7](https://pypi.org/project/msdoc2docx/0.36.7/)(MIT)을 사용한다. 변환기는 설치본에 포함하지 않는다.

## 개발과 검증

빌드에는 TypeScript 5.9.3, esbuild 0.28.2, Node 형식 정의 22.20.7을 사용한다. 각 버전과 무결성 값은 `package-lock.json`에 고정한다. 개발 도구 자체는 설치본으로 복사하지 않는다. Claude 확장 검증에는 [MCPB](https://github.com/modelcontextprotocol/mcpb) 명령줄 도구 2.1.2를 사용한다.

패키지 규격은 [OpenAI 플러그인](https://developers.openai.com/plugins/build/plugins), [로컬 MCP](https://developers.openai.com/plugins/deploy/desktop-only), [MCPB 구성](https://github.com/modelcontextprotocol/mcpb/blob/main/MANIFEST.md), [MCP 표준 입출력](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio)을 참고했다. 실제 설치 확인 범위는 [검증 기록](validation/results.md)에 따로 표시했다.
