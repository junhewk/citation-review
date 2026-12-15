#!/usr/bin/env python3
"""Check installed files and stdio servers in a disposable user profile.

This exercises the package entry points. It does not impersonate a GUI acceptance run.
"""
import argparse
from contextlib import ExitStack, closing
import json
import os
from pathlib import Path
from queue import Empty, Queue
import shutil
import sqlite3
import subprocess
import tempfile
from threading import Thread
from time import monotonic, sleep
from uuid import uuid4
import zipfile

from package import DIST, MARKET, ROOT, inspect_file, read_json


def unpack(archive, destination):
    with zipfile.ZipFile(archive) as bundle:
        names = bundle.namelist()
        if len(names) != len(set(names)):
            raise ValueError("Duplicate paths in release")
        for item in names:
            if not (destination / item).resolve().is_relative_to(destination.resolve()):
                raise ValueError("Unexpected member path")
            inspect_file(item, bundle.read(item))
        bundle.extractall(destination)


def verify_git_marketplace(market, checkout):
    """Export the staged marketplace and compare the checkout with the ZIP."""
    plugin = "plugins/med-ref"

    def git(*args, input_data=None):
        try:
            return subprocess.run(
                ["git", *args], cwd=ROOT, env={**os.environ, "GIT_OPTIONAL_LOCKS": "0"},
                input=input_data, capture_output=True, check=True, timeout=30,
            ).stdout
        except (OSError, subprocess.SubprocessError):
            raise SystemExit(f"Git marketplace check failed. Could not run git {args[0]} in the repository.") from None

    def files(root, paths):
        selected = {}
        for path in paths:
            name = path.relative_to(root).as_posix()
            if path.is_symlink():
                raise SystemExit(f"Git marketplace check failed. Symbolic link at {ascii(name)}.")
            if path.is_file():
                selected[name] = path
        return selected

    expected = files(market, [market / MARKET, market / plugin, *(market / plugin).rglob("*")])
    if MARKET.as_posix() not in expected or len(expected) < 2:
        raise SystemExit("Git marketplace check failed. The ZIP is missing the marketplace manifest or plugin files.")

    checkout.mkdir()
    names = git("ls-files", "-z", "--cached", "--", MARKET.as_posix(), plugin + "/")
    git("checkout-index", "-z", "--stdin", "--prefix=" + checkout.resolve().as_posix() + "/", input_data=names)
    actual = files(checkout, checkout.rglob("*"))
    staged = {os.fsdecode(name) for name in names.split(b"\0") if name}
    non_files = [name for name in staged if not (checkout / name).is_file()]
    mismatched = [name for name in expected.keys() & actual.keys()
                  if expected[name].read_bytes() != actual[name].read_bytes()]

    failures = []
    for label, names in (
        ("Missing from the checkout", expected.keys() - actual.keys()),
        ("Extra in the checkout", actual.keys() - expected.keys()),
        ("Content differs from the ZIP", mismatched), ("Index entries not checked out as files", non_files),
    ):
        if names:
            examples = ", ".join(ascii(name) for name in sorted(names)[:5])
            failures.append(f"{label} ({len(names)}): {examples}")
    if failures:
        raise SystemExit("Git marketplace check failed.\n" + "\n".join(failures))
    return checkout


def profile(directory):
    home = directory / "home"
    isolated = {
        "HOME": home,
        "USERPROFILE": home,
        "CODEX_HOME": home / ".codex",
        "XDG_DATA_HOME": home / ".local/share",
        "XDG_CONFIG_HOME": home / ".config",
        "LOCALAPPDATA": home / "AppData/Local",
        "APPDATA": home / "AppData/Roaming",
        "MED_REF_HOME": directory / "공유 색인 (임시)",
    }
    env = {k: os.environ[k] for k in ("PATH", "TMPDIR", "SYSTEMROOT", "TEMP", "TMP", "LANG") if k in os.environ}
    for name, folder in isolated.items():
        folder.mkdir(parents=True, exist_ok=True)
        env[name] = str(folder)
    return env


def install_marketplace(cli, market, env):
    def manage(*args):
        return subprocess.run(
            [cli, "plugin", *args], env=env, cwd=env["HOME"], check=True,
            text=True, stdout=subprocess.PIPE, timeout=90,
        ).stdout

    manage("marketplace", "add", str(market))
    result = json.loads(manage("add", "med-ref@med-ref", "--json"))
    assert result["pluginId"] == "med-ref@med-ref"
    installed = Path(result["installedPath"]).resolve()
    assert installed.is_relative_to(Path(env["CODEX_HOME"]).resolve())
    return installed


class Server:
    def __init__(self, node, bundle, env, claude=False):
        if claude:
            config = read_json(bundle / "manifest.json")["server"]["mcp_config"]
            path_variable = "${__dirname}"
        else:
            config = read_json(bundle / "mcp.json")["mcpServers"]["med-ref"]
            path_variable = "${PLUGIN_ROOT}"
        assert config["command"] == "node"
        args = [v.replace(path_variable, str(bundle)) for v in config["args"]]
        settings = dict(env)
        for key, value in config.get("env", {}).items():
            if key == "MED_REF_HOME":
                continue
            settings[key] = value
        self.process = subprocess.Popen(
            [node, *args], cwd=bundle, env=settings, stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, encoding="utf-8",
        )
        self.messages = Queue()
        self.errors = []
        self.reader = Thread(target=self._read, daemon=True)
        self.reader.start()
        self.sequence = 0

    def _read(self):
        try:
            for line in self.process.stdout:
                self.messages.put(json.loads(line))
        except Exception as error:
            self.errors.append(type(error).__name__)
        finally:
            self.messages.put(None)

    def close(self):
        self.process.stdin.close()
        try:
            self.process.wait(timeout=8)
        except subprocess.TimeoutExpired:
            self.process.kill()
            self.process.wait()
            raise
        finally:
            self.reader.join(timeout=2)
            diagnostics = self.process.stderr.read()
            self.process.stdout.close()
            self.process.stderr.close()
        assert not self.errors, "Non-protocol output on stdout"
        assert self.process.returncode == 0, "Unexpected stdio exit"
        assert "공유 색인" not in diagnostics, "Private directory in diagnostics"

    def request(self, method, params, notify=False):
        self.sequence += 1
        message = {"jsonrpc": "2.0", "method": method, "params": params}
        if not notify:
            message["id"] = self.sequence
        self.process.stdin.write(json.dumps(message) + "\n")
        self.process.stdin.flush()
        if notify:
            return
        while True:
            try:
                reply = self.messages.get(timeout=45)
            except Empty as error:
                raise TimeoutError(method) from error
            if reply is None:
                raise RuntimeError("Unexpected end of stdio during " + method)
            assert reply["jsonrpc"] == "2.0"
            if "id" not in reply and "method" in reply:
                continue
            assert reply.get("id") == self.sequence and "result" in reply, method
            return reply["result"]

    def connect(self):
        hello = self.request("initialize", {
            "protocolVersion": "2025-11-25", "capabilities": {},
            "clientInfo": {"name": "med-ref-release-test", "version": "1.0.0"},
        })
        assert "tools" in hello["capabilities"]
        self.request("notifications/initialized", {}, notify=True)
        names = {item["name"] for item in self.request("tools/list", {})["tools"]}
        required = {"doctor", "register_library", "scan_manuscript", "start_audit",
                    "record_assessment", "open_review", "export_manuscript"}
        assert not required - names, sorted(required - names)
        assert "approve" not in names
        return names

    def call(self, name, *, expect_error=None, **arguments):
        result = self.request("tools/call", {"name": name, "arguments": arguments})
        payload = result.get("structuredContent") or json.loads(result["content"][0]["text"])
        if expect_error:
            assert result.get("isError") and payload.get("code") == expect_error, name
        elif result.get("isError"):
            raise RuntimeError("Failed tool " + name + " (" + payload.get("code", "unknown") + ")")
        return payload

    def wait(self, job_id):
        deadline = monotonic() + 60
        while monotonic() < deadline:
            status = self.call("job_status", job_id=job_id)
            if status["state"] == "complete":
                return status
            assert status["state"] in ("queued", "running"), status.get("error")
            sleep(0.1)
        raise TimeoutError("job_status")


def setup_fixture(directory, plugin, env, node):
    """Seed test-only path choices in this disposable profile. Never seed an approval."""
    subprocess.run([node, str(plugin / "server/index.mjs"), "init"], env=env, cwd=plugin,
                   check=True, capture_output=True, timeout=20)
    db = Path(env["MED_REF_HOME"]) / "library.sqlite3"
    assert db.is_file() and db.resolve().is_relative_to(directory.resolve())
    source = plugin / "practice"
    folder = directory / "실습 (사본)"
    shutil.copytree(source, folder)
    second = folder / "second"
    second.mkdir()
    (folder / "library/B.pdf").rename(second / "B.pdf")
    (folder / "out").mkdir()
    fixtures = [
        ("library", "library"), ("library", "second"), ("references", "mock-records.json"),
        ("manuscript", "student.docx"), ("note", "ISO 3950.md"), ("style", "jos-example.json"),
        ("output", "out"),
    ]
    grants = {}
    with closing(sqlite3.connect(db)) as connection, connection:
        for i, (role, name) in enumerate(fixtures):
            selected = (folder / name).resolve(strict=True)
            assert selected.is_relative_to(folder.resolve())
            grants[name] = str(uuid4())
            connection.execute("INSERT INTO grants(id,role,path,active,created) VALUES (?,?,?,1,?)",
                               (grants[name], role, str(selected), i))
    return grants


def audit_fixture(a, b, grants):
    assert a.call("import_references", grant_id=grants["mock-records.json"])["imported"] == 7
    assert b.call("import_references", grant_id=grants["ISO 3950.md"])["imported"] == 1
    for i, (writer, reader, folder, pmid) in enumerate([
        (a, b, "library", "99000001"), (b, a, "second", "99000002"),
    ]):
        request = dict(grant_id=grants[folder], request_id="install-" + str(i))
        data = writer.call("register_library", **request)
        assert data == reader.call("register_library", **request)
        reader.call("register_library", **request, recursive=False, expect_error="request_id_reused")
        reader.call("search_literature", query="Synthetic", sources=["local"])
        status = reader.wait(data["job_id"])
        assert not status["summary"]["failed"]
        result = reader.call("resolve_reference", reference={"type": "pmid", "value": pmid})
        assert result["versions"][0]["pdf_count"] == 1
        assert "title" not in result["versions"][0]
    scan = a.call("scan_manuscript", grant_id=grants["student.docx"])
    project = scan["project_id"]
    assert scan["markers"] == 8
    b.call("prepare_style", project_id=project, grant_id=grants["jos-example.json"])
    task = a.call("start_audit", project_id=project, request_id="audit-1")
    b.wait(task["job_id"])
    audit_id = task["audit_id"]
    report = b.call("review_report", audit_id=audit_id)
    assert report["preview_numbers"] == [1, 2, 1, 3, 4, 5, 6, 2]
    assert report["distinct_cited_works"] == 6
    assert report["checks"][4]["issue"] == "full_text_missing"
    assert report["checks"][6]["issue"] == "retracted_version"
    assert report["checks"][5]["last_page"] == 81
    rendered = json.dumps(report, ensure_ascii=False)
    assert not any(item in rendered for item in ["Synthetic study", "참여했다", "student.docx", "week 8"])
    a.call("read_context", citation_id=report["checks"][5]["citation_id"], pdf_page=81,
           expect_error="local_review_required")
    b.call("export_manuscript", audit_id=audit_id, output_id=grants["out"],
           expect_error="human_approval_required")
    assert not a.call("get_review_status", audit_id=audit_id)["approved"]
    return audit_id


def verify(directory, options):
    prefix = "med-ref-" + read_json(ROOT / "package.json")["version"]
    market, extension = directory / "market", directory / "extension"
    unpack(DIST / (prefix + "-marketplace.zip"), market)
    if options.check_git:
        market = verify_git_marketplace(market, directory / "git-market")
    unpack(DIST / (prefix + ".mcpb"), extension)
    env = profile(directory)
    plugin = install_marketplace(options.codex, market, env) if options.codex else market / "plugins/med-ref"
    assert (plugin / "skills/med-ref/SKILL.md").is_file()
    assert (plugin / "server/index.mjs").read_bytes() == (extension / "server/index.mjs").read_bytes()
    with ExitStack() as stack:
        fresh = Server(options.node, plugin, env)
        stack.callback(fresh.close)
        fresh.connect()
        assert fresh.call("doctor")["initialized"] is False
    assert not (Path(env["MED_REF_HOME"]) / "library.sqlite3").exists()
    pinned = {**env, "MED_REF_LIBRARY_ID": "00000000000000000000000000000001"}
    for node, bundle in ((options.node, plugin), (options.second_node, extension)):
        attempt = subprocess.run(
            [node, str(bundle / "server/index.mjs"), "init"], env=pinned, cwd=bundle,
            capture_output=True, text=True, timeout=20,
        )
        assert attempt.returncode != 0 and '"code":"database_missing"' in attempt.stderr
        assert not any(Path(env["MED_REF_HOME"]).iterdir()), "Pinned ID created a different database"
    grants = setup_fixture(directory, plugin, env, options.node)
    with ExitStack() as stack:
        a = Server(options.node, plugin, env)
        stack.callback(a.close)
        b = Server(options.second_node, extension, env, claude=True)
        stack.callback(b.close)
        names = a.connect()
        assert sorted(names) == sorted(b.connect())
        first, second = a.call("doctor"), b.call("doctor")
        assert first["library_id"] and first["library_id"] == second["library_id"]
        assert first["fts5"] and second["fts5"]
        for runtime in (first, second):
            formats = runtime["formats"]
            assert formats["docx"]["available"] and formats["md"]["available"]
            assert not formats["doc"]["available"]
            assert formats["doc"]["code"] == "doc_converter_unconfigured"
            for extension_name in ("hwp", "hwpx"):
                assert not formats[extension_name]["available"]
                assert formats[extension_name]["code"] == "python_worker_unconfigured"
        assert env["MED_REF_HOME"] not in json.dumps([first, second], ensure_ascii=False)
        assert first["policy"] == second["policy"] and not any(first["policy"].values())
        audit_id = audit_fixture(a, b, grants)
        assert not any((directory / "실습 (사본)/out").iterdir())
    with ExitStack() as stack:
        restarted = Server(options.node, plugin, env)
        stack.callback(restarted.close)
        restarted.connect()
        assert restarted.call("doctor")["library_id"] == first["library_id"]
        assert len(restarted.call("list_indexed_pdfs")["files"]) == 5
        assert restarted.call("review_report", audit_id=audit_id)["citations"] == 8
    print(json.dumps({"tools": len(names), "shared_library": True, "restart": True,
                      "bidirectional": True, "local_only": True, "approval_required": True,
                      "installed_via_cli": bool(options.codex), "desktop_gui": "untested",
                      **({"git_index_matches_marketplace": True} if options.check_git else {})}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--node", default=shutil.which("node"))
    parser.add_argument("--second-node", default=shutil.which("node"))
    parser.add_argument("--codex", help="Optional path to a local Codex plugin manager")
    parser.add_argument("--check-git", action="store_true", help="Verify the marketplace from a staged Git checkout")
    with tempfile.TemporaryDirectory(prefix="med-ref-release-") as root:
        verify(Path(root), parser.parse_args())
