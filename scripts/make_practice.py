#!/usr/bin/env python3
"""make_practice.py

Generate the "eight-markers-three-issues" practice fixture described in
section 10 of med-ref-development-handoff.md.

Standalone: Python 3 standard library only, no network access, no config
changes.  Usage:

    python3 make_practice.py [OUTPUT_DIR]

The fixture JSON (eight-markers-three-issues.json) is looked up next to this
script, then in ../fixtures/ relative to the script (the working directory
and its ../fixtures/ are accepted as fallbacks).  OUTPUT_DIR (default: the
current working directory) receives a fresh practice/ folder:

    practice/library/{A,B,D,E,E2}.pdf   initial registered PDFs
    practice/later/C.pdf                PDF registered in re-run scenario 2
    practice/student.docx               one-page Korean manuscript, 8 paragraphs
    practice/student.md                 same 8 paragraphs as Markdown
    practice/corrected.docx             corrected copy, same 8 paragraphs
    practice/corrected.md               same corrected paragraphs as Markdown
    practice/teacher.md                 instructor guide (Korean)
    practice/ISO 3950.md                bibliography-only note (Korean)
    practice/expected.ris               expected final RIS export
    practice/jos-example.json           structured journal rules for the exercise
    practice/mock-records.json          offline publication records and corrections

PDF design (per handoff section 10):
  - page 1 is a title page carrying the work's title, author, year, journal
    line, PMID and DOI;
  - page 2 is blank;
  - the work's exact evidence sentence sits on its designated physical page
    (D on physical page 81); all pages before the target page except page 1
    are blank;
  - pure ASCII, Helvetica, single-line evidence text so extraction returns
    the sentence verbatim.

DOCX files are minimal Office Open XML packages built with zipfile: fixed
member order and a fixed ZIP timestamp, so reruns are byte-identical.

No U+00B7 (middle dot) or similar separator punctuation is used anywhere;
commas or Korean words are used instead.
"""

import json
import os
import sys
import zipfile
from xml.dom import minidom

JSON_NAME = "eight-markers-three-issues.json"

# Deterministic mock bibliography metadata (handoff section 10).
AUTHOR = "Kim J"
YEAR = "2025"
JOURNAL = "Mock Journal"
VOLUME = "1"
ARTICLE_PAGES = "1-9"
ISO_YEAR = "2016"
PRACTICE_RULES = {
    "journal": "Journal of Oral Science",
    "issn": "1880-4926",
    "manuscriptType": "article",
    "citation": "brackets",
    "separator": ",",
    "compressRanges": False,
    "order": "document",
    "maxAuthors": 6,
    "abbreviatedJournal": True,
    "doiFinalPeriod": False,
    "expandPageRange": False,
    "nonEnglish": "inline",
    "web": "inline",
    "book": "inline",
    "standard": "list",
    "patent": "list",
    "abstractOnly": "hold",
    "ruleEvidence": [
        {"description": "2026년 6월판 실습 예제, 개발 인수인계서 제5절에 명시된 규칙"}
    ],
}

# Fixed ZIP timestamp for every DOCX member (deterministic reruns).
FIXED_ZIP_TIME = (2025, 1, 1, 0, 0, 0)

# PDF geometry (A4 in points, ASCII Helvetica).
PAGE_W = 595
PAGE_H = 842
MARGIN = 50

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"

CONTENT_TYPES_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
    '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
    '</Types>'
)

ROOT_RELS_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" '
    'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
    'Target="word/document.xml"/>'
    '</Relationships>'
)

DOC_RELS_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" '
    'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" '
    'Target="styles.xml"/>'
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'
    '</Relationships>'
)

STYLES_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    '<w:styles xmlns:w="%s">'
    '<w:docDefaults><w:rPrDefault><w:rPr>'
    '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" '
    'w:eastAsia="Apple SD Gothic Neo" w:cs="Apple SD Gothic Neo"/>'
    '<w:sz w:val="24"/><w:szCs w:val="24"/>'
    '</w:rPr></w:rPrDefault>'
    '<w:pPrDefault><w:pPr><w:spacing w:after="450" w:line="410" w:lineRule="auto"/></w:pPr></w:pPrDefault>'
    '</w:docDefaults>'
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal">'
    '<w:name w:val="Normal"/></w:style>'
    '</w:styles>'
) % W_NS

TEACHER_MD = """# 교사용 정답표

먼저 학생에게 `student.docx`, `library` 폴더, `mock-records.json`, `ISO 3950.md`, `jos-example.json`을 제공한다. 원고의 여덟 위치에서 서로 다른 문헌 여섯 건을 인용했다. 번호는 1, 2, 1, 3, 4, 5, 6, 2 순이다. 첫 검토에서 세 곳이 문제로 드러나야 한다.

이 실습의 원고와 서지는 모두 가상 자료다. 식별자를 실제 서비스에 보내지 않도록 외부 조회를 끄고 시작한다. 숫자는 인쇄한 쪽이 아닌 PDF 파일에서 센 물리 쪽을 가리킨다. 모든 PDF의 첫 쪽에 식별자가 있고 두 번째 쪽은 비어 있다.

## 첫 검토 결과

| 위치 | 번호 | 판본과 근거 | 검토 결과 |
|---|---|---|---|
| c1 | 1 | A, 3쪽 | 단면 연구에서 연관성을 관찰했다. |
| c2 | 2 | B, 4쪽 | 참여자 수 80명이 일치한다. |
| c3 | 1 | A, 3쪽 | **부분 지지(인과 과장).** 중재 효과를 시험하지 않았다. |
| c4 | 3 | ISO 3950 노트 | 표준은 서지만 확인하고 판정하지 않는다. |
| c5 | 4 | C, 서지만 확보 | **원문 없음.** 판정하지 않고 이유를 보고한다. |
| c6 | 5 | D, 81쪽 | 일차 평가변수를 측정한 시점이 8주다. |
| c7 | 6 | E, 3쪽 | **철회된 판본.** 원고의 표시를 바꾸지 않는다. E2의 4쪽과 소속 정정 공지를 확인한다. |
| c8 | 2 | B, 4쪽 | 추적 기간 6개월이 일치한다. |

c1과 c3은 같은 논문을 인용해도 주장이 다르다. c5는 반대 결과가 보고된 사례가 아니다. c7에서 재출판본과 정정 공지는 한 인용 위치의 이력으로 묶는다. 정정 공지 `notice-1`은 저자 소속만 고쳤으므로 추정치에 영향을 주지 않는다. 이때 사본을 만들면 c7만 원고의 `[PMID 99000005]`가 남는다.

## 원고를 고친 뒤 확인할 사항

1. 학생이 원고의 c3을 연관성 표현으로 고치고 다시 검토를 요청한다. c1의 판정은 유지되고 c3만 다시 판정한다.
2. `later/C.pdf`를 `library` 폴더에 복사하고 다시 검토한다. 이 파일만 새로 읽고 c5의 사건 수 12건을 5쪽에서 찾는다.
3. 학생이 E2와 정정 공지의 내용을 확인한 뒤 c7의 추정치를 1.1로 고치고 PMID 99000006으로 바꾼다. 원고 예시는 `corrected.docx`와 `corrected.md`다. 이전 E의 기록도 이력에 남는다.
4. 사본과 RIS를 요청한다. `expected.ris`와 문헌 순서 및 식별자를 비교한다. 여섯 건 중 E만 E2로 바뀌고 번호 배열은 유지된다.
5. 맨 앞에 다른 문헌 한 건을 인용한 문장을 추가한다. 번호는 1, 2, 3, 2, 4, 5, 6, 7, 3으로 바뀐다. 번호만 달라진 주장은 이전 판정을 유지한다.
"""

ISO_MD = """# ISO 3950

실습용 국제 표준 노트다. 모의 발행 연도는 2016년이다. 인용 표시 `[ISO 3950]`은 원고의 네 번째 문장에 해당한다.

이번 실습에서는 서지 형식만 확인한다. 원문을 확인했다는 판정은 내리지 않는다. 실제 원고를 작성할 때는 발행 기관에서 적용할 판본과 발행 연도를 확인한다.
"""

# Characters that must not appear in any generated file (middle-dot-like
# separators).  Commas or Korean words are used instead.
FORBIDDEN_CHARS = "\u00b7\u0387\u2022\u2024\u2027\u2219\u22c5\u25cf\u30fb\u318d\uff65\ufe30\ufe13"


def usage(stream):
    stream.write("usage: python3 make_practice.py [OUTPUT_DIR]\n")


def find_fixture_json():
    here = os.path.dirname(os.path.abspath(__file__))
    cwd = os.getcwd()
    candidates = [
        os.path.join(here, JSON_NAME),
        os.path.join(here, "..", "fixtures", JSON_NAME),
        os.path.join(cwd, JSON_NAME),
        os.path.join(cwd, "..", "fixtures", JSON_NAME),
    ]
    for path in candidates:
        if os.path.isfile(path):
            return os.path.abspath(path)
    sys.stderr.write(
        "error: %s not found next to the script or in ../fixtures/\n" % JSON_NAME)
    sys.exit(2)


def write_bytes(path, data):
    with open(path, "wb") as fh:
        fh.write(data)


def write_text(path, text):
    with open(path, "w", encoding="utf-8", newline="") as fh:
        fh.write(text)


# --------------------------------------------------------------------------
# PDF generation (ASCII, deterministic object order, no timestamps)
# --------------------------------------------------------------------------

def pdf_escape(text):
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def title_page_stream(work_key, work):
    lines = [
        (16, PAGE_H - 82, "Synthetic study " + work_key),
        (11, PAGE_H - 122, AUTHOR),
        (11, PAGE_H - 142, YEAR),
        (11, PAGE_H - 162, "%s, volume %s, pages %s" % (JOURNAL, VOLUME, ARTICLE_PAGES)),
        (11, PAGE_H - 182, "PMID " + work["pmid"]),
        (11, PAGE_H - 202, "DOI " + work["doi"]),
    ]
    parts = ["BT"]
    for size, y, text in lines:
        parts.append("/F1 %d Tf" % size)
        # Tm sets the text matrix absolutely; Td would be relative to the
        # previous line start and would stack lines off the page.
        parts.append("1 0 0 1 %d %d Tm" % (MARGIN, y))
        parts.append("(%s) Tj" % pdf_escape(text))
    parts.append("ET")
    return ("\n".join(parts) + "\n").encode("ascii")


def target_page_stream(text):
    # Single-line evidence text, font size chosen so the sentence fits the
    # page width; extraction then returns the sentence verbatim.
    size = int((PAGE_W - 2 * MARGIN) / (0.55 * len(text)))
    size = max(6, min(12, size))
    return ("BT\n/F1 %d Tf\n%d %d Td\n(%s) Tj\nET\n"
            % (size, MARGIN, PAGE_H // 2, pdf_escape(text))).encode("ascii")


def build_pdf(page_streams):
    """page_streams: list of content-stream bytes; b"" means a blank page.

    Object numbers are assigned densely (1..last) so the xref table has one
    entry per object number with no gaps, and blank pages simply omit their
    /Contents entry instead of leaving a hole in the numbering.
    """
    n = len(page_streams)
    if n < 2:
        raise ValueError("a PDF needs at least a title page and one more page")
    page_nums, content_nums = {}, {}
    next_num = 4
    for i, stream in enumerate(page_streams):
        page_nums[i] = next_num
        next_num += 1
        if stream:
            content_nums[i] = next_num
            next_num += 1
    last = next_num - 1
    objs = {}
    kids = " ".join("%d 0 R" % page_nums[i] for i in range(n))
    objs[1] = b"<< /Type /Catalog /Pages 2 0 R >>"
    objs[2] = ("<< /Type /Pages /Kids [%s] /Count %d >>" % (kids, n)).encode("ascii")
    objs[3] = (b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica "
               b"/Encoding /WinAnsiEncoding >>")
    for i, stream in enumerate(page_streams):
        pnum = page_nums[i]
        if stream:
            objs[pnum] = (
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] "
                "/Resources << /Font << /F1 3 0 R >> >> /Contents %d 0 R >>"
                % (PAGE_W, PAGE_H, content_nums[i])).encode("ascii")
            objs[content_nums[i]] = (b"<< /Length %d >>\nstream\n" % len(stream)
                                     + stream + b"\nendstream")
        else:
            objs[pnum] = (
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] "
                "/Resources << /Font << /F1 3 0 R >> >> >>"
                % (PAGE_W, PAGE_H)).encode("ascii")
    out = bytearray(b"%PDF-1.4\n")
    offsets = {}
    for num in range(1, last + 1):
        offsets[num] = len(out)
        out += ("%d 0 obj\n" % num).encode("ascii") + objs[num] + b"\nendobj\n"
    xref_pos = len(out)
    out += ("xref\n0 %d\n" % (last + 1)).encode("ascii")
    out += b"0000000000 65535 f \n"
    for num in range(1, last + 1):
        out += ("%010d 00000 n \n" % offsets[num]).encode("ascii")
    out += ("trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n"
            % (last + 1, xref_pos)).encode("ascii")
    return bytes(out)


def build_work_pdf(work_key, work):
    target = work["page"]
    if target < 2:
        raise ValueError("work %s needs a target page of at least 2" % work_key)
    streams = [b""] * target
    streams[0] = title_page_stream(work_key, work)
    streams[target - 1] = target_page_stream(work["text"])
    return build_pdf(streams)


# --------------------------------------------------------------------------
# DOCX generation (minimal OOXML, deterministic ZIP)
# --------------------------------------------------------------------------

def xml_escape(text):
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def document_xml(paragraphs):
    body = "".join(
        '<w:p><w:r><w:t xml:space="preserve">%s</w:t></w:r></w:p>'
        % xml_escape(text) for text in paragraphs)
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        '<w:document xmlns:w="%s" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>%s'
        '<w:sectPr><w:headerReference w:type="default" r:id="rId2"/>'
        '<w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/>'
        '<w:pgMar w:top="3100" w:right="1474" w:bottom="2070" w:left="1474" '
        'w:header="1170" w:footer="1030" w:gutter="0"/></w:sectPr>'
        '</w:body></w:document>' % (W_NS, body))


def running_parts(corrected):
    label = "수정 원고" if corrected else "검토 전 원고"
    header = (
        f'<w:hdr xmlns:w="{W_NS}">'
        '<w:p><w:pPr><w:spacing w:after="140"/></w:pPr><w:r><w:rPr>'
        '<w:b/><w:color w:val="096557"/><w:sz w:val="21"/></w:rPr>'
        f'<w:t>Citation Review     문헌 관리 실습     /     {label}</w:t></w:r></w:p>'
        '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="11" '
        'w:color="89B8AD"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/>'
        '<w:color w:val="14374A"/><w:sz w:val="40"/></w:rPr>'
        '<w:t>인용한 문장과 원문 근거 대조</w:t></w:r></w:p></w:hdr>'
    )
    footer = (
        f'<w:ftr xmlns:w="{W_NS}"><w:p><w:pPr><w:pBdr>'
        '<w:top w:val="single" w:sz="5" w:space="8" w:color="B3CCC6"/>'
        '</w:pBdr></w:pPr><w:r><w:rPr><w:sz w:val="19"/><w:color w:val="395667"/>'
        '</w:rPr><w:t>실습용 합성 자료입니다. 식별자를 외부 서비스로 보내지 마세요.</w:t>'
        '</w:r></w:p></w:ftr>'
    )
    return header, footer


def write_docx(path, paragraphs):
    header, footer = running_parts(os.path.basename(path) == "corrected.docx")
    members = [
        ("[Content_Types].xml", CONTENT_TYPES_XML.encode("utf-8")),
        ("_rels/.rels", ROOT_RELS_XML.encode("utf-8")),
        ("word/document.xml", document_xml(paragraphs).encode("utf-8")),
        ("word/_rels/document.xml.rels", DOC_RELS_XML.encode("utf-8")),
        ("word/styles.xml", STYLES_XML.encode("utf-8")),
        ("word/header1.xml", header.encode("utf-8")),
        ("word/footer1.xml", footer.encode("utf-8")),
    ]
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, data in members:
            info = zipfile.ZipInfo(name, date_time=FIXED_ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, data)


# --------------------------------------------------------------------------
# Corrected paragraphs and RIS
# --------------------------------------------------------------------------

def corrected_paragraphs(citations, works):
    """Apply the two corrections; keep every marker aligned with its work."""
    result = []
    for citation in citations:
        cid = citation["id"]
        text = citation["text"]
        if cid == "c3":
            # Association instead of causation, phrased differently from c1.
            text = ("연구에서 A와 B의 연관성이 관찰되었다. [DOI %s]"
                    % works["A"]["doi"])
        elif cid == "c7":
            # Move from the retracted estimate to the republished version.
            e2 = works["E"]["retracted_and_republished_in"]
            text = ("재출판본의 추정치는 1.1이었다. [PMID %s]"
                    % works[e2]["pmid"])
        result.append(text)
    return result


def final_work_key(citation, works):
    key = citation["work"]
    work = works.get(key)
    if work and "retracted_and_republished_in" in work:
        key = work["retracted_and_republished_in"]
    return key


def ris_lines(tag, value):
    return "%s  - %s" % (tag, value)


def mock_records(works):
    """Generate publication metadata without supplying any semantic judgments."""
    records = []
    predecessors = {work["retracted_and_republished_in"]: key
                    for key, work in works.items() if "retracted_and_republished_in" in work}
    for key, work in works.items():
        if work.get("bibliography_only"):
            continue  # The ISO record comes from the separate note.
        bib = {
            "title": "Synthetic study " + key,
            "kind": "article",
            "authors": [AUTHOR],
            "journal": JOURNAL,
            "year": YEAR,
            "volume": VOLUME,
            "pages": ARTICLE_PAGES,
            "language": "eng",
            "identifiers": [{"type": field, "value": work[field]} for field in ("pmid", "doi")],
        }
        events = []
        edition = "published"
        if "retracted_and_republished_in" in work:
            successor = works[work["retracted_and_republished_in"]]
            events.append({"kind": "retracted_and_republished_in",
                           "related": {"type": "pmid", "value": successor["pmid"]}})
        if key in predecessors:
            edition = "republished"
            events.append({"kind": "republished_from",
                           "related": {"type": "pmid", "value": works[predecessors[key]]["pmid"]}})
        if "erratum" in work:
            events.append({"kind": "corrected_by", "related": {"type": "local", "value": work["erratum"]},
                           "detail": "저자 소속만 정정했다. 결과 수치의 변경은 없다."})
        records.append({"bib": bib, "edition": edition, "events": events})
    for work in works.values():
        if "erratum" in work:
            notice = {"title": "Affiliation correction " + work["erratum"], "kind": "other",
                      "identifiers": [{"type": "local", "value": work["erratum"]}], "year": YEAR}
            records.append({"bib": notice, "edition": "notice", "events": [
                {"kind": "corrects", "related": {"type": "pmid", "value": work["pmid"]},
                 "detail": "저자 소속만 정정했다. 결과 수치의 변경은 없다."}
            ]})
    return records


def build_ris(works, citations):
    order = []
    for citation in citations:
        key = final_work_key(citation, works)
        if key not in order:
            order.append(key)
    predecessors = {}
    for key, work in works.items():
        if "retracted_and_republished_in" in work:
            predecessors.setdefault(work["retracted_and_republished_in"], []).append(key)
    blocks = []
    for key in order:
        work = works[key]
        if work.get("bibliography_only"):
            lines = [
                ris_lines("TY", "STD"),
                ris_lines("TI", work.get("note", key)),
                ris_lines("PY", ISO_YEAR),
                ris_lines("N1", "Standard, bibliography only, no full text"),
                "ER  - ",
            ]
        else:
            notes = ["PMID: " + work["pmid"]]
            for old in sorted(predecessors.get(key, [])):
                notes.append("Republished version of Synthetic study %s" % old)
            if "erratum" in work:
                notes.append("Erratum %s" % work["erratum"])
            lines = [
                ris_lines("TY", "JOUR"),
                ris_lines("TI", "Synthetic study " + key),
                ris_lines("AU", AUTHOR),
                ris_lines("PY", YEAR),
                ris_lines("JO", JOURNAL),
                ris_lines("VL", VOLUME),
                ris_lines("SP", "1"),
                ris_lines("EP", "9"),
                ris_lines("DO", work["doi"]),
            ]
            lines += [ris_lines("N1", note) for note in notes]
            lines.append("ER  - ")
        blocks.append("\r\n".join(lines) + "\r\n")
    return "".join(blocks)


# --------------------------------------------------------------------------
# Self-check
# --------------------------------------------------------------------------

def check_stream_positions(data):
    """Every Tj in every content stream must land inside the page box.

    The generator only emits pure translations (Tm or Td from identity), so
    tracking the two offsets is enough to catch off-page text.
    """
    problems = []
    i = 0
    while True:
        i = data.find(b"stream\n", i)
        if i == -1:
            break
        start = i + len(b"stream\n")
        end = data.find(b"\nendstream", start)
        if end == -1:
            return ["unterminated content stream"]
        problems += _check_one_stream(data[start:end])
        # Skip past "endstream" so the next search cannot match the tail of
        # this very keyword.
        i = end + len(b"\nendstream")
    return problems


def _check_one_stream(stream):
    problems = []
    pending = []
    x = y = 0.0
    for tok in stream.split():
        if tok in (b"Tm", b"Td"):
            count = 6 if tok == b"Tm" else 2
            if len(pending) < count:
                problems.append("malformed %s" % tok.decode())
                pending = []
                continue
            vals = [float(v) for v in pending[-count:]]
            pending = []
            if tok == b"Tm":
                x, y = vals[4], vals[5]
            else:
                x += vals[0]
                y += vals[1]
        elif tok == b"Tj":
            if not (0 <= x <= PAGE_W and 0 <= y <= PAGE_H):
                problems.append("text drawn at (%g, %g) outside page" % (x, y))
        elif tok == b"BT":
            pending = []
        else:
            try:
                float(tok)
                pending.append(tok)
            except ValueError:
                pending = []
    return problems


def check_pdf_xref(data):
    """Structural check: startxref points at a complete, correct xref table."""
    idx = data.rfind(b"startxref\n")
    if idx == -1:
        return "startxref missing"
    xref_pos = int(data[idx + len(b"startxref\n"):].split(b"\n")[0])
    if data[xref_pos:xref_pos + 5] != b"xref\n":
        return "xref not at startxref offset"
    head, count_line = data[xref_pos:].split(b"\n", 2)[0:2]
    first, count = count_line.split()
    if int(first) != 0:
        return "xref subsection does not start at object 0"
    count = int(count)
    entries = xref_pos + len(head) + 1 + len(count_line) + 1
    for i in range(count):
        entry = data[entries + 20 * i: entries + 20 * i + 20]
        if len(entry) != 20:
            return "xref entry %d truncated" % i
        keyword = entry[17:18]
        if i == 0:
            if keyword != b"f":
                return "entry 0 must be free"
            continue
        if keyword != b"n":
            return "entry %d not marked in use" % i
        offset = int(entry[:10])
        if not data[offset:].startswith(b"%d 0 obj" % i):
            return "xref entry %d points at wrong offset" % i
    trailer = data[data.rfind(b"trailer\n"):].split(b"\n", 2)[1]
    size = int(trailer.split(b"/Size ")[1].split(b" ")[0])
    if size != count:
        return "trailer /Size %d != xref count %d" % (size, count)
    return None


def self_check(pdf_paths, docx_paths, text_paths):
    problems = []
    for path, key, work in pdf_paths:
        data = open(path, "rb").read()
        if not data.startswith(b"%PDF-1.4") or not data.endswith(b"%%EOF\n"):
            problems.append("%s: bad PDF header or trailer" % path)
        if max(data) > 127:
            problems.append("%s: non-ASCII bytes" % path)
        xref_problem = check_pdf_xref(data)
        if xref_problem:
            problems.append("%s: %s" % (path, xref_problem))
        for pos_problem in check_stream_positions(data):
            problems.append("%s: %s" % (path, pos_problem))
        if b"/Count %d " % max(work["page"], 2) not in data.replace(b"\n", b" "):
            problems.append("%s: page count not found" % path)
        if data.count(work["text"].encode("ascii")) != 1:
            problems.append("%s: evidence text missing or duplicated" % path)
        if b"PMID " + work["pmid"].encode("ascii") not in data:
            problems.append("%s: PMID missing on title page" % path)
        if b"DOI " + work["doi"].encode("ascii") not in data:
            problems.append("%s: DOI missing on title page" % path)
    for path in docx_paths:
        with zipfile.ZipFile(path) as zf:
            if zf.testzip() is not None:
                problems.append("%s: broken ZIP member" % path)
                continue
            doc = zf.read("word/document.xml")
            try:
                minidom.parseString(doc)
            except Exception as exc:
                problems.append("%s: document.xml not well-formed (%s)" % (path, exc))
                continue
            if doc.count(b"<w:p>") != 8:
                problems.append("%s: expected 8 paragraphs" % path)
    for path in text_paths:
        text = open(path, encoding="utf-8").read()
        for ch in FORBIDDEN_CHARS:
            if ch in text:
                problems.append("%s: forbidden character U+%04X" % (path, ord(ch)))
    return problems


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------

def main(argv):
    if len(argv) > 2 or (len(argv) == 2 and argv[1] in ("-h", "--help")):
        usage(sys.stdout if len(argv) == 2 else sys.stderr)
        return 0 if len(argv) == 2 else 2
    out_dir = os.path.abspath(argv[1]) if len(argv) == 2 else os.getcwd()
    fixture_path = find_fixture_json()
    with open(fixture_path, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    works = data["works"]
    citations = data["citations"]
    initial = data["initial_files"]

    os.makedirs(out_dir, exist_ok=True)
    practice = os.path.join(out_dir, "practice")
    library = os.path.join(practice, "library")
    later = os.path.join(practice, "later")
    os.makedirs(library, exist_ok=True)
    os.makedirs(later, exist_ok=True)

    pdf_paths = []
    for key in initial:
        path = os.path.join(library, key + ".pdf")
        write_bytes(path, build_work_pdf(key, works[key]))
        pdf_paths.append((path, key, works[key]))
    for key, work in works.items():
        if key in initial or work.get("bibliography_only"):
            continue
        path = os.path.join(later, key + ".pdf")
        write_bytes(path, build_work_pdf(key, work))
        pdf_paths.append((path, key, work))

    student_paras = [c["text"] for c in citations]
    corrected = corrected_paragraphs(citations, works)
    write_docx(os.path.join(practice, "student.docx"), student_paras)
    write_docx(os.path.join(practice, "corrected.docx"), corrected)
    write_text(os.path.join(practice, "student.md"),
               "\n\n".join(student_paras) + "\n")
    write_text(os.path.join(practice, "corrected.md"),
               "\n\n".join(corrected) + "\n")
    write_text(os.path.join(practice, "teacher.md"), TEACHER_MD)
    write_text(os.path.join(practice, "ISO 3950.md"), ISO_MD)
    write_text(os.path.join(practice, "expected.ris"), build_ris(works, citations))
    write_text(os.path.join(practice, "jos-example.json"),
               json.dumps(PRACTICE_RULES, indent=2, ensure_ascii=False) + "\n")
    write_text(os.path.join(practice, "mock-records.json"),
               json.dumps(mock_records(works), indent=2, ensure_ascii=False) + "\n")

    problems = self_check(
        pdf_paths,
        [os.path.join(practice, "student.docx"),
         os.path.join(practice, "corrected.docx")],
        [os.path.join(practice, name) for name in
         ("student.md", "corrected.md", "teacher.md", "ISO 3950.md", "expected.ris",
          "jos-example.json", "mock-records.json")])
    if problems:
        for problem in problems:
            sys.stderr.write("check failed: %s\n" % problem)
        return 1

    written = [os.path.relpath(path, practice) for path, _, _ in pdf_paths]
    written += ["student.docx", "student.md", "corrected.docx", "corrected.md",
                "teacher.md", "ISO 3950.md", "expected.ris", "jos-example.json", "mock-records.json"]
    print("fixture JSON: %s" % fixture_path)
    print("wrote %d files under %s:" % (len(written), practice))
    for rel in sorted(written):
        print("  %s" % rel)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
