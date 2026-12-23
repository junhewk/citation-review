"""Prepare offline classroom kits for Windows x64 and macOS Apple Silicon."""
import argparse
import hashlib
from pathlib import Path
import tarfile
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from package import DIST, MARKET, ROOT, archive, copy_checked, read_json, write_json
from verify_packages import unpack

CLASSROOM = ROOT / "classroom"
NODE_VERSION = "22.24.0"
# Keys are the published archive digests from the Node.js release SHASUMS256.txt.
NODE_DISTRIBUTIONS = {
    "4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366": {
        "target": "windows-x64",
        "directory": f"node-v{NODE_VERSION}-win-x64",
        "binary": "node.exe",
        "binary_sha256": "f691be7921d1e32d13307f3ed4ef16958d2ea36b69586c5a51043cbd220ca825",
    },
    "3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b": {
        "target": "macos-arm64",
        "directory": f"node-v{NODE_VERSION}-darwin-arm64",
        "binary": "bin/node",
        "binary_sha256": "4f84c06153e97c218e58201e9730761b0b7490aabc7eb176b3c358eca045ea92",
    },
}
LESSON_FILES = (
    "01-draft.docx", "02-revised.docx", "records.ris", "style.json",
    "library/PRISMA-2009.pdf", "library/STROBE-2007.pdf", "later/PRISMA-2020.pdf",
)


def include_runtime(source, plugin, distribution):
    runtime = plugin / "runtime"
    runtime.mkdir()
    vendor_directory = distribution["directory"]
    members = ("LICENSE", distribution["binary"])
    if distribution["target"] == "windows-x64":
        with ZipFile(source) as vendor:
            for member in members:
                (runtime / Path(member).name).write_bytes(vendor.read(f"{vendor_directory}/{member}"))
    else:
        with tarfile.open(fileobj=source, mode="r:gz") as vendor:
            for member in members:
                entry = vendor.getmember(f"{vendor_directory}/{member}")
                if not entry.isfile():
                    raise ValueError(f"Expected a regular file at {entry.name}")
                with vendor.extractfile(entry) as binary:
                    (runtime / Path(member).name).write_bytes(binary.read())
    node = Path(distribution["binary"]).name
    manifest = plugin / ".codex-plugin/mcp.json"
    data = read_json(manifest)
    for server in data["mcpServers"].values():
        if server["command"] != "node" or set(server.get("env", {})) - {"CITATION_REVIEW_DESKTOP_PLUGIN"}:
            raise ValueError("Use an unconfigured marketplace package")
        server["command"] = f"./runtime/{node}"
    write_json(manifest, data)


def build(node_archive):
    version = read_json(ROOT / "package.json")["version"]
    base = f"citation-review-{version}"
    with node_archive.open("rb") as source, TemporaryDirectory(dir=DIST) as directory:
        distribution = NODE_DISTRIBUTIONS.get(hashlib.sha256(source.read()).hexdigest())
        if distribution is None:
            raise ValueError(f"{node_archive}: expected an official Node.js {NODE_VERSION} Windows x64 ZIP or macOS arm64 tarball")
        source.seek(0)
        target = distribution["target"]
        output = DIST / f"{base}-{target}.zip"
        stage = Path(directory)
        kit = stage / "kit"
        setup = kit / "준비"
        marketplace = stage / "marketplace"
        unpack(DIST / f"{base}-marketplace.zip", marketplace)
        copy_checked(marketplace / MARKET, setup / MARKET)
        plugin = setup / "plugins/citation-review"
        plugin.parent.mkdir()
        (marketplace / "plugins/citation-review").rename(plugin)
        include_runtime(source, plugin, distribution)
        copy_checked(DIST / f"{base}.mcpb", setup / "citation-review.mcpb")
        copy_checked(CLASSROOM / "start.html", kit / "시작.html")
        copy_checked(CLASSROOM / "guide.js", setup / "guide.js")
        copy_checked(CLASSROOM / "sources.md", setup / "출처.txt")
        for app in ("ChatGPT", "Claude"):
            project = kit / "실습" / app
            for name in LESSON_FILES:
                copy_checked(CLASSROOM / "project" / name, project / name)
            (project / "out").mkdir()
            (project / "out/안내.txt").write_bytes(
                "번호를 붙인 원고 사본, 참고문헌 파일, 검토 보고서가 이 폴더에 저장됩니다. 원본 원고는 바뀌지 않습니다.\r\n".encode("utf-8-sig")
            )
        executable = f"준비/plugins/citation-review/runtime/{Path(distribution['binary']).name}"
        required = ["시작.html", "준비/guide.js", "준비/citation-review.mcpb", f"준비/{MARKET.as_posix()}",
                    "준비/plugins/citation-review/server/index.mjs", executable]
        archive(kit, stage / output.name, required,
                binary_hashes={executable: distribution["binary_sha256"]},
                executable_paths={executable} if target == "macos-arm64" else None)
        (stage / output.name).replace(output)
    print(output)
    print("SHA-256", hashlib.sha256(output.read_bytes()).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("node_archives", type=Path, nargs="+",
                        help=f"Official Node.js {NODE_VERSION} Windows x64 ZIP or macOS arm64 tarball")
    for node_archive in parser.parse_args().node_archives:
        build(node_archive)
