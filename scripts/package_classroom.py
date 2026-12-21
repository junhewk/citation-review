"""Prepare the offline Windows lesson. Never install software or write to an app profile."""
import argparse
import hashlib
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from package import DIST, MARKET, ROOT, archive, copy_checked, read_json, write_json
from verify_packages import unpack

CLASSROOM = ROOT / "classroom"
NODE = "node-v22.24.0-win-x64"
NODE_ZIP_SHA = "4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366"
NODE_EXE_SHA = "f691be7921d1e32d13307f3ed4ef16958d2ea36b69586c5a51043cbd220ca825"
LESSON_FILES = (
    "01-draft.docx", "02-revised.docx", "records.ris", "style.json",
    "library/PRISMA-2009.pdf", "library/STROBE-2007.pdf", "later/PRISMA-2020.pdf",
)


def include_runtime(source, plugin):
    runtime = plugin / "runtime"
    runtime.mkdir()
    with source.open("rb") as stream:
        if hashlib.sha256(stream.read()).hexdigest() != NODE_ZIP_SHA:
            raise ValueError(f"Expected the official {NODE}.zip")
        stream.seek(0)
        with ZipFile(stream) as vendor:
            for name in ("LICENSE", "node.exe"):
                (runtime / name).write_bytes(vendor.read(f"{NODE}/{name}"))
    for manifest in (plugin / "mcp.json", plugin / ".codex-plugin/mcp.json"):
        data = read_json(manifest)
        server = data["mcpServers"]["med-ref"]
        if server["command"] != "node" or server.get("env"):
            raise ValueError("Use an unconfigured marketplace package")
        server["command"] = "./runtime/node.exe"
        write_json(manifest, data)


def build(node_zip):
    version = read_json(ROOT / "package.json")["version"]
    base = f"med-ref-{version}"
    output = DIST / f"{base}-windows-x64.zip"
    with TemporaryDirectory(dir=DIST) as directory:
        stage = Path(directory)
        kit = stage / "kit"
        setup = kit / "준비"
        marketplace = stage / "marketplace"
        unpack(DIST / f"{base}-marketplace.zip", marketplace)
        copy_checked(marketplace / MARKET, setup / MARKET)
        plugin = setup / "plugins/med-ref"
        plugin.parent.mkdir()
        (marketplace / "plugins/med-ref").rename(plugin)
        include_runtime(node_zip, plugin)
        copy_checked(DIST / f"{base}.mcpb", setup / "med-ref.mcpb")
        copy_checked(CLASSROOM / "start.html", kit / "시작.html")
        copy_checked(CLASSROOM / "guide.js", setup / "guide.js")
        copy_checked(CLASSROOM / "sources.md", setup / "출처.txt")
        for app in ("ChatGPT", "Claude"):
            project = kit / "실습" / app
            for name in LESSON_FILES:
                copy_checked(CLASSROOM / "project" / name, project / name)
            (project / "out").mkdir()
            (project / "out/안내.txt").write_bytes(
                "연구자가 검토를 마치고 내보내기를 승인하면 이곳에 사본을 저장할 수 있습니다.\r\n".encode("utf-8-sig")
            )
        executable = "준비/plugins/med-ref/runtime/node.exe"
        required = ["시작.html", "준비/guide.js", "준비/med-ref.mcpb", f"준비/{MARKET.as_posix()}",
                    "준비/plugins/med-ref/server/index.mjs", executable]
        archive(kit, stage / output.name, required, binary_hashes={executable: NODE_EXE_SHA})
        (stage / output.name).replace(output)
    print(output)
    print("SHA-256", hashlib.sha256(output.read_bytes()).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("node_zip", type=Path, help=f"Verified Node.js distribution {NODE}.zip")
    build(parser.parse_args().node_zip)
