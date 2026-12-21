#!/usr/bin/env python3
"""Check installed files and stdio servers in a disposable user profile.

This exercises the package entry points. It does not impersonate a GUI acceptance run.
"""
import argparse
from contextlib import ExitStack
import json
import os
from pathlib import Path
from queue import Empty, Queue
import shutil
import subprocess
import tempfile
from threading import Thread
from time import monotonic, sleep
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
        "MED_REF_HOME": directory / "unused-legacy-home",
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
            assert key not in ("MED_REF_HOME", "MED_REF_LIBRARY_ID")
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
        catalog = self.request("tools/list", {})["tools"]
        names = {item["name"] for item in catalog}
        assert names == {"doctor", "open_project", "read", "run"}
        self.actions = {}
        for item in catalog:
            if item["name"] in ("read", "run"):
                for action in item["inputSchema"]["properties"]["action"]["enum"]:
                    self.actions[action] = item["name"]
        assert not {"approve", "setup", "setup_status"}.intersection(self.actions)
        assert {"register_library", "start_audit", "open_review", "record_assessment"} <= self.actions.keys()
        self.workspace = None
        return names

    def call(self, name, *, expect_error=None, **arguments):
        if name in self.actions:
            arguments = dict(workspace=self.workspace, action=name, args=arguments)
            name = self.actions[name]
        elif name == "doctor" and self.workspace:
            arguments["workspace"] = self.workspace
        result = self.request("tools/call", {"name": name, "arguments": arguments})
        assert "structuredContent" not in result
        payload = json.loads(result["content"][0]["text"])
        if name == "open_project" and not result.get("isError"):
            self.workspace = payload["workspace"]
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


def project_fixture(directory, plugin):
    """Use ordinary project-relative paths through MCP, without direct DB access."""
    source = plugin / "practice"
    folder = directory / "실습 (사본)"
    shutil.copytree(source, folder)
    second = folder / "second"
    second.mkdir()
    (folder / "library/B.pdf").rename(second / "B.pdf")
    (folder / "out").mkdir()
    return str(folder.resolve())


def audit_fixture(a, b):
    assert a.call("import_references", path="mock-records.json")["imported"] == 7
    assert b.call("import_references", path="ISO 3950.md")["imported"] == 1
    for i, (writer, reader, folder, pmid) in enumerate([
        (a, b, "library", "99000001"), (b, a, "second", "99000002"),
    ]):
        request = dict(path=folder, request_id="install-" + str(i))
        data = writer.call("register_library", **request)
        assert data == reader.call("register_library", **request)
        reader.call("register_library", **request, recursive=False, expect_error="request_id_reused")
        reader.call("search_literature", query="Synthetic", sources=["local"])
        status = reader.wait(data["job_id"])
        assert not status["summary"]["failed"]
        result = reader.call("resolve_reference", reference={"type": "pmid", "value": pmid})
        assert result["versions"][0]["pdf_count"] == 1
        assert "title" not in result["versions"][0]
    scan = a.call("scan_manuscript", path="student.docx")
    project = scan["project_id"]
    assert scan["markers"] == 8
    b.call("prepare_style", project_id=project, path="jos-example.json")
    task = a.call("start_audit", project_id=project, request_id="audit-1")
    b.wait(task["job_id"])
    audit_id = task["audit_id"]
    report = b.call("review_report", audit_id=audit_id)
    assert report["preview_numbers"] == [1, 2, 1, 3, 4, 5, 6, 2]
    assert report["distinct_cited_works"] == 6
    issues = {position: group.get("issue") for group in report["groups"] for position in group["positions"]}
    assert issues[5] == "full_text_missing"
    assert issues[7] == "retracted_version"
    check = b.call("next_check", audit_id=audit_id, detail=True, cursor=5, limit=1)["checks"][0]
    assert check["last_page"] == 81
    rendered = json.dumps(report, ensure_ascii=False)
    assert not any(item in rendered for item in ["Synthetic study", "참여했다", "student.docx", "week 8"])
    a.call("read_context", citation_id=check["citation_id"], pdf_page=81,
           expect_error="local_review_required")
    b.call("export_manuscript", audit_id=audit_id, path="out",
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
    project = project_fixture(directory, plugin)
    with ExitStack() as stack:
        a = Server(options.node, plugin, env)
        stack.callback(a.close)
        b = Server(options.second_node, extension, env, claude=True)
        stack.callback(b.close)
        names = a.connect()
        assert sorted(names) == sorted(b.connect())
        a.call("open_project", project_dir=project)
        b.call("open_project", project_dir=project)
        assert (Path(project) / ".med-ref/library.sqlite3").is_file()
        assert not any(Path(env["MED_REF_HOME"]).iterdir())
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
        audit_id = audit_fixture(a, b)
        assert not any((directory / "실습 (사본)/out").iterdir())
    with ExitStack() as stack:
        restarted = Server(options.node, plugin, env)
        stack.callback(restarted.close)
        restarted.connect()
        restarted.call("open_project", project_dir=project)
        assert restarted.call("doctor")["library_id"] == first["library_id"]
        assert len(restarted.call("list_indexed_pdfs")["files"]) == 5
        assert restarted.call("review_report", audit_id=audit_id)["citations"] == 8
        request = dict(manuscript="student.md", style="jos-example.json", request_id="short-audit")
        report = restarted.call("audit", **request)
        assert restarted.call("audit", **request) == report
        if report.get("job_id"):
            restarted.wait(report["job_id"])
            report = restarted.call("review_report", audit_id=report["audit_id"])
        assert report["citations"] == 8
        assert sum(len(group["positions"]) for group in report["groups"]) == 8
        assert "checks" not in report and "blob_hash" not in json.dumps(report)
    print(json.dumps({"tools": len(names), "same_project": True, "restart": True,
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
