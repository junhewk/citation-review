"""Convert an isolated binary Word document for the local DOCX scanner."""
from importlib.metadata import PackageNotFoundError, version
import json
from pathlib import Path
import sys

PIN = "0.36.7"


def converter():
    # Two unrelated distributions use the same module name. Never launch Word.
    try:
        version("doc2docx")
    except PackageNotFoundError:
        pass
    else:
        return None
    if version("msdoc2docx") != PIN:
        return None
    import doc2docx
    if getattr(doc2docx, "__version__", None) != PIN:
        return None
    return doc2docx.convert


def execute(payload):
    try:
        convert = converter()
    except ImportError:
        convert = None
    if convert is None:
        return {"error": "doc_converter_unconfigured"}
    if payload["operation"] == "probe":
        return {"version": PIN}
    if payload["operation"] != "convert":
        return {"error": "doc_conversion_failed"}

    result = convert(Path(payload["source"]), Path(payload["target"]))
    # Flattening leaves ordinary text that the DOCX scanner could edit as a citation.
    diagnostics = result.report.diagnostics
    if any("FIELD" in item.code for item in diagnostics):
        return {"error": "doc_fields_not_preserved"}
    if any(item.severity != "info" for item in diagnostics):
        return {"error": "doc_conversion_failed"}
    notices = sorted({item.code for item in diagnostics if item.code != "CONVERSION_COMPLETE"})
    return {"version": PIN, "warnings": notices}


if __name__ == "__main__":
    try:
        reply = execute(json.loads(sys.stdin.buffer.read()))
    except Exception:
        reply = {"error": "doc_conversion_failed"}
    sys.stdout.buffer.write(json.dumps(reply).encode("utf-8"))
