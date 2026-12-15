"""Local UTF-8 JSON bridge for the pinned python-hwpx document adapter."""
import json
from importlib.metadata import version
from pathlib import Path
import sys
import zipfile

PIN = "7.3.1"


class WorkerFault(Exception):
    pass


def places(doc):
    return list(doc.text.iter_paragraphs())


def stamp(place, index):
    paragraph = place.paragraph
    text = paragraph.text
    controls = { "tbl", "pic", "equation", "fieldBegin", "fieldEnd", "hyperlink",
                "bookmark", "container", "ole", "chart", "shape"}
    protected = []
    text_seen = False
    for node in paragraph.element.iter():
        name = node.tag.rsplit("}", 1)[-1] if isinstance(node.tag, str) else ""
        if name == "t" and node.text:
            text_seen = True
        # A section's initial column layout precedes the editable runs. No
        # citation can cross this leading control. Preserve the layout itself.
        if (name == "ctrl" and not text_seen and len(node) == 1
                and isinstance(node[0].tag, str) and node[0].tag.endswith("}colPr")):
            continue
        if name == "ctrl" or name in controls:
            protected = [{"start": 0, "end": len(text.encode("utf-16-le")) // 2, "reason": "hwpx_control"}]
            break
    kinds = {"footnote": "footnote", "endnote": "endnote", "table": "table", "caption": "caption"}
    return {"part": place.section.part_name if place.section else "section", "location": str(index),
            "kind": kinds.get(place.where, "body"), "text": text, "protected": protected}


def utf16_offset(text, offset):
    return len(text.encode("utf-16-le")[:offset * 2].decode("utf-16-le"))


def conversion_counts(report, name):
    data = getattr(report, name, None)
    if hasattr(data, "items"):
        return [f"hwp_{name}:{key}:{count}" for key, count in sorted(data.items()) if count]
    if isinstance(data, (int, float)) and data:
        return [f"hwp_{name}:{data}"]
    return []


def verify_parts(original, output, changed):
    with zipfile.ZipFile(original) as base, zipfile.ZipFile(output) as copy:
        if base.namelist() != copy.namelist():
            raise WorkerFault("hwpx_preservation_failed")
        for name in base.namelist():
            if name not in changed and base.read(name) != copy.read(name):
                raise WorkerFault("hwpx_preservation_failed")


def execute(payload):
    if version("python-hwpx") != PIN:
        raise WorkerFault("hwpx_version_mismatch")
    from hwpx import HwpxDocument

    operation = payload["operation"]
    if operation == "probe":
        return {"version": PIN}
    source = Path(payload["source"])
    try:
        doc = HwpxDocument.open(source)
    except Exception as error:
        message = str(error).lower()
        if any(term in message for term in ("encrypt", "password", "protect", "distribution")):
            raise WorkerFault("protected_hwp_input") from None
        raise WorkerFault("hwpx_open_failed") from None
    warnings = []
    if operation == "convert":
        report = doc.conversion_report
        if report is None:
            raise WorkerFault("invalid_hwp5_input")
        warnings = conversion_counts(report, "unconverted") + conversion_counts(report, "dropped")
        warnings.extend(conversion_counts(report, "damaged"))
        warnings.insert(0, "hwp_conversion_visual_comparison_required")
        target = Path(payload["target"])
        doc.save(target)
        doc = HwpxDocument.open(target)
    items = places(doc)
    if operation != "apply":
        return {"paragraphs": [stamp(place, index) for index, place in enumerate(items)],
                "warnings": warnings, "version": PIN}
    expected = [place.paragraph.text for place in items]
    changed = set()
    for edit in payload["edits"]:
        index = edit["paragraph"]
        place = items[index]
        paragraph = place.paragraph
        text = expected[index]
        start = utf16_offset(text, edit["start"])
        end = utf16_offset(text, edit["end"])
        if text[start:end] != edit["original"]:
            raise WorkerFault("invalid_edit_plan")
        try:
            paragraph.replace_range(start, end, edit["text"])
        except Exception:
            raise WorkerFault("hwpx_protected_range") from None
        expected[index] = text[:start] + edit["text"] + text[end:]
        changed.add(place.section.part_name)
    bibliography = payload["bibliography"]
    existing = payload["bibliographyParagraphs"]
    for index, place_index in enumerate(existing[1:]):
        place = items[place_index]
        if place.where != "body" or stamp(place, place_index)["protected"]:
            raise WorkerFault("protected_bibliography")
        paragraph = place.paragraph
        value = bibliography[index] if index < len(bibliography) else ""
        if paragraph.text:
            paragraph.replace_range(0, len(paragraph.text), value)
        elif value:
            paragraph.insert_text(0, value)
        expected[place_index] = value
        changed.add(place.section.part_name)
    extra = bibliography[max(0, len(existing) - 1):]
    if extra:
        if existing:
            position = existing[-1] + 1
            anchor = items[existing[-1]].paragraph
            if items[existing[-1]].where != "body":
                raise WorkerFault("protected_bibliography")
            for value in extra:
                anchor = anchor.insert_after(value)
            changed.add(items[existing[-1]].section.part_name)
        else:
            position = len(expected)
            extra = ["References", *extra]
            for value in extra:
                paragraph = doc.add_paragraph(value, section=len(doc.sections) - 1)
                changed.add(paragraph.section.part_name)
        expected[position:position] = extra
    target = Path(payload["target"])
    try:
        saved = doc.save(target, mode="patch", fallback="error").to_dict()
    except Exception:
        raise WorkerFault("hwpx_patch_unavailable") from None
    if saved["actualMode"] != "patch" or saved["fallbackUsed"] or not saved["ok"]:
        raise WorkerFault("hwpx_patch_unavailable")
    if {part["path"] for part in saved["changedParts"]} - changed:
        raise WorkerFault("hwpx_preservation_failed")
    verify_parts(source, target, changed)
    reopened = places(HwpxDocument.open(target))
    if [place.paragraph.text for place in reopened] != expected:
        raise WorkerFault("hwpx_validation_failed")
    return {"validation": {"paragraphs": len(reopened), "changed_parts": len(changed),
                           "package": saved["verification"]["package"], "reopened": True}}


def main():
    try:
        payload = json.loads(sys.stdin.buffer.read(32 * 1024 * 1024))
        result = execute(payload)
    except WorkerFault as error:
        result = {"error": str(error)}
    except Exception:
        result = {"error": "hwpx_worker_failed"}
    sys.stdout.buffer.write(json.dumps(result, ensure_ascii=False).encode("utf-8"))


if __name__ == "__main__":
    main()
