#!/usr/bin/env python3
"""Build desktop packages from the compiled server and the versioned plugin manifests."""
import hashlib
import io
import json
from pathlib import Path
import re
import shutil
import tempfile
import zipfile
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
PLUGIN = ROOT / "plugins/citation-review"
MARKET = Path(".agents/plugins/marketplace.json")
DIST = ROOT / "dist"
FORBIDDEN = frozenset(map(chr, (
    0x00B7, 0x0387, 0x2022, 0x2024, 0x2027, 0x2219, 0x22C5, 0x25CF, 0x30FB, 0x318D, 0xFF65,
)))
PRACTICE = (
    "library/A.pdf", "library/B.pdf", "library/D.pdf", "library/E.pdf",
    "library/E2.pdf", "later/C.pdf", "student.docx", "student.md",
    "corrected.docx", "corrected.md", "expected.ris", "ISO 3950.md", "teacher.md", "jos-example.json",
    "mock-records.json",
)
DOCS = ("install-ko.md", "practice-ko.md", "validation/project-mcp.md", "validation/results.md", "validation/benchmark.json",
        "validation/tests.json", "validation/desktop-macos.md", "validation/desktop-macos.json",
        "components.md")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes((json.dumps(value, indent=2, ensure_ascii=False) + "\n").encode())


def check_text(label, text):
    found = FORBIDDEN.intersection(text)
    if found:
        codes = ", ".join(f"U+{ord(c):04X}" for c in sorted(found))
        raise ValueError(f"{label} contains prohibited separators {codes}")


def inspect_file(name, raw):
    check_text("Member name", name)
    if name.endswith((".docx", ".hwpx", ".mcpb")):
        with zipfile.ZipFile(io.BytesIO(raw)) as package:
            for part in package.namelist():
                inspect_file(name + "/" + part, package.read(part))
        return
    if name.lower().endswith(".pdf") and (not raw.isascii() or b"/Filter" in raw):
        # Our fixtures use ASCII text streams. Binary PDFs need a real text extractor.
        try:
            from pypdf import PdfReader
        except ImportError as exc:
            raise RuntimeError("Install pypdf to check the text in compressed PDFs") from exc
        for index, page in enumerate(PdfReader(io.BytesIO(raw)).pages, 1):
            check_text(f"{name}, page {index}", page.extract_text())
        return
    if name.lower().endswith((".bcmap", ".pfb", ".ttf", ".otf", ".wasm", ".png",
                              ".jpg", ".jpeg", ".gif", ".emf", ".wmf", ".webp")):
        return
    text = raw.decode("utf-8")
    check_text(name, text)
    if name.endswith((".xml", ".svg", ".rels")):
        root = ElementTree.fromstring(raw)
        check_text(name, "".join(root.itertext()))
        for node in root.iter():
            check_text(name, "".join(node.attrib.values()))
    if name.endswith(".json"):
        check_text(name, json.dumps(json.loads(text), ensure_ascii=False))
    if name.endswith("SKILL.md"):
        header = text.split("---\n")
        if len(header) < 3 or header[0] or not header[1].startswith("name: citation-review\ndescription: "):
            raise ValueError(f"Invalid skill metadata in {name}")


def copy_checked(source, target):
    if source.is_symlink() or not source.is_file():
        raise ValueError(f"Expected a regular file at {source}")
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


def copy_tree(source, target):
    for path in sorted(source.rglob("*")):
        if path.is_symlink():
            raise ValueError(f"Symbolic link in package tree: {path}")
        if path.is_dir() or path.name == ".DS_Store":
            continue
        if path.suffix in (".sqlite", ".map", ".db", ".pyc") or path.name == ".env":
            raise ValueError(f"Unexpected build input: {path}")
        copy_checked(path, target / path.relative_to(source))


def archive(folder, output, required, *, binary_hashes=None, executable_paths=None):
    with zipfile.ZipFile(output, "w") as bundle:
        for path in sorted(folder.rglob("*")):
            if not path.is_file():
                continue
            name = path.relative_to(folder).as_posix()
            info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 3
            info.external_attr = (0o100755 if executable_paths and name in executable_paths else 0o100644) << 16
            bundle.writestr(info, path.read_bytes())
    with zipfile.ZipFile(output) as bundle:
        missing = set(required) - set(bundle.namelist())
        if missing:
            raise ValueError(f"Missing from {output.name}: {sorted(missing)}")
        for name in bundle.namelist():
            raw = bundle.read(name)
            if binary_hashes and name in binary_hashes:
                check_text("Member name", name)
                if hashlib.sha256(raw).hexdigest() != binary_hashes[name]:
                    raise ValueError(f"Unexpected binary in {name}")
            else:
                inspect_file(name, raw)


def manifests():
    version = read_json(ROOT / "package.json")["version"]
    plugin = read_json(PLUGIN / ".codex-plugin/plugin.json")
    mcp = read_json(PLUGIN / ".codex-plugin/mcp.json")
    claude = read_json(ROOT / "packaging/manifest.json")
    market = read_json(ROOT / MARKET)["plugins"][0]
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Use a semantic release version")
    if any(data["name"] != "citation-review" or data["version"] != version for data in (plugin, claude)):
        raise ValueError("Server and plugin versions differ")
    if market["source"]["path"] != "./plugins/citation-review" or market["name"] != plugin["name"]:
        raise ValueError("Incorrect marketplace source")
    ui = plugin["interface"]
    if len(ui["shortDescription"]) > 30 or ui["category"] != market["category"]:
        raise ValueError("Invalid marketplace metadata")
    # Codex reads a root plugin.json instead of .codex-plugin/ when both exist. The root format
    # has no env_vars or startup timeout, so it cannot run the ChatGPT setup.
    if (PLUGIN / "plugin.json").exists() or (PLUGIN / "mcp.json").exists():
        raise ValueError("Keep the plugin manifests only in .codex-plugin/")
    entry = "server/index.mjs"
    servers = mcp["mcpServers"]
    if (any(server["cwd"] != "." for server in servers.values())
            or servers["citation-review"]["args"] != [entry]
            or servers["citation-review-update"]["args"] != [entry, "service-update"]):
        raise ValueError("Check ChatGPT entry point")
    if claude["server"]["mcp_config"]["args"] != ["${__dirname}/server/index.mjs"]:
        raise ValueError("Check Claude entry point")
    return version


def main():
    version = manifests()
    if not (ROOT / "server/index.mjs").is_file() or not (ROOT / "server/index.mjs").stat().st_size:
        raise RuntimeError("Run npm run build before packaging")
    DIST.mkdir(exist_ok=True)
    prefix = "citation-review-" + version
    runtime = ["server/index.mjs", "server/workers/pdf.mjs", "server/workers/hwpx.py", "server/workers/doc.py",
               "server/pdfjs/legacy/build/pdf.worker.mjs", "server/pdfjs/legacy/build/pdf.mjs",
               "server/licenses/saxes.txt", "docs/install-ko.md", "practice/student.docx",
               "practice/library/D.pdf", "practice/expected.ris"]
    runtime.append("LICENSE")
    main_files = runtime + [".codex-plugin/plugin.json", ".codex-plugin/mcp.json",
                           "assets/citation-review.svg", "skills/citation-review/SKILL.md"]
    with tempfile.TemporaryDirectory(dir=DIST) as temp:
        stage = Path(temp)
        marketplace = stage / "marketplace"
        plugin = marketplace / "plugins/citation-review"
        extension = stage / "claude"
        copy_checked(ROOT / MARKET, marketplace / MARKET)
        shutil.copyfile(ROOT / "LICENSE", PLUGIN / "LICENSE")
        copy_checked(ROOT / "LICENSE", marketplace / "LICENSE")
        for name in ("LICENSE", ".codex-plugin/plugin.json", ".codex-plugin/mcp.json", "assets/citation-review.svg"):
            copy_checked(PLUGIN / name, plugin / name)
        copy_tree(ROOT / "skills/citation-review", plugin / "skills/citation-review")
        copy_tree(ROOT / "server", plugin / "server")
        for name in PRACTICE:
            copy_checked(ROOT / "practice" / name, plugin / "practice" / name)
        for name in DOCS:
            copy_checked(ROOT / "docs" / name, plugin / "docs" / name)
        guide = (ROOT / "docs/install-ko.md").read_text(encoding="utf-8")
        guide = re.sub(r"\]\((?!https?://|#)", "](plugins/citation-review/docs/", guide)
        (marketplace / "README.md").write_bytes(guide.encode())
        copy_checked(ROOT / "packaging/configure.py", marketplace / "configure.py")
        copy_checked(ROOT / "packaging/requirements-hwpx.txt", marketplace / "requirements-hwpx.txt")
        copy_checked(ROOT / "packaging/requirements-hwpx.txt", plugin / "docs/requirements-hwpx.txt")
        copy_checked(ROOT / "packaging/manifest.json", extension / "manifest.json")
        copy_checked(ROOT / "LICENSE", extension / "LICENSE")
        for subtree in ("server", "docs", "practice"):
            copy_tree(plugin / subtree, extension / subtree)

        packages = [
            (marketplace, prefix + "-marketplace.zip",
             [MARKET.as_posix()] + ["plugins/citation-review/" + name for name in main_files]),
            (plugin, prefix + "-plugin.zip", main_files),
            (extension, prefix + ".mcpb", runtime + ["manifest.json"]),
            (stage / "practice", prefix + "-practice.zip", PRACTICE + ("practice-ko.md",)),
        ]
        copy_tree(plugin / "practice", stage / "practice")
        copy_checked(ROOT / "docs/practice-ko.md", stage / "practice/practice-ko.md")
        checksums = []
        for directory, name, required in packages:
            archive(directory, stage / name, required)
            digest = hashlib.sha256((stage / name).read_bytes()).hexdigest()
            checksums.append(f"{digest}  {name}\n")

        # Refresh only the generated payload in the repository marketplace.
        for subtree in ("skills", "server", "practice", "docs"):
            previous = PLUGIN / subtree
            if previous.is_symlink():
                raise ValueError(f"Refusing to replace link: {previous}")
            if previous.exists():
                previous.rename(stage / ("old-" + subtree))
            (plugin / subtree).rename(previous)
        for _, name, _ in packages:
            (stage / name).replace(DIST / name)
            print(DIST / name)
        (DIST / "SHA256SUMS").write_bytes("".join(checksums).encode())


if __name__ == "__main__":
    main()
