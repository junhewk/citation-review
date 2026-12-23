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
import re
import secrets
import shutil
import subprocess
import tempfile
from threading import Thread
from time import monotonic, sleep
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener
import zipfile

from package import DIST, MARKET, ROOT, inspect_file, read_json

TOOLS = {"review", "evidence", "record", "export", "manage"}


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
    plugin = "plugins/citation-review"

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
    # The plugin entries must never install the background service from a release check.
    env["CITATION_REVIEW_HEADLESS"] = "1"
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
    result = json.loads(manage("add", "citation-review@citation-review", "--json"))
    assert result["pluginId"] == "citation-review@citation-review"
    installed = Path(result["installedPath"]).resolve()
    assert installed.is_relative_to(Path(env["CODEX_HOME"]).resolve())
    return installed


class Server:
    def __init__(self, node, bundle, env, claude=False, entry="citation-review"):
        if claude:
            config = read_json(bundle / "manifest.json")["server"]["mcp_config"]
            args = [v.replace("${__dirname}", str(bundle)) for v in config["args"]]
        else:
            config = read_json(bundle / ".codex-plugin/mcp.json")["mcpServers"][entry]
            # Codex resolves these from the plugin folder, which is the process folder here too.
            assert config["cwd"] == "."
            args = config["args"]
        assert config["command"] == "node"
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

    def handshake(self):
        hello = self.request("initialize", {
            "protocolVersion": "2025-11-25", "capabilities": {},
            "clientInfo": {"name": "citation-review-release-test", "version": "1.0.0"},
        })
        assert "tools" in hello["capabilities"]
        self.request("notifications/initialized", {}, notify=True)
        return self.request("tools/list", {})["tools"]

    def connect(self):
        names = {item["name"] for item in self.handshake()}
        assert names == TOOLS, sorted(names)
        return names

    def call(self, name, *, expect_error=None, **arguments):
        result = self.request("tools/call", {"name": name, "arguments": arguments})
        assert "structuredContent" not in result
        payload = json.loads(result["content"][0]["text"])
        if expect_error:
            assert result.get("isError") and payload.get("code") == expect_error, (name, payload.get("code"))
        elif result.get("isError"):
            raise RuntimeError("Failed tool " + name + " (" + payload.get("code", "unknown") + ")")
        return payload

    def settle(self, name, **arguments):
        """Repeat a call while the server reports that indexing or checking is still running."""
        deadline = monotonic() + 60
        while True:
            reply = self.call(name, **arguments)
            if "state" not in reply:
                return reply
            assert monotonic() < deadline, name
            sleep(0.2)


def project_fixture(directory, plugin):
    """Use ordinary project-relative paths through MCP, without direct DB access."""
    source = plugin / "practice"
    folder = directory / "실습 (사본)"
    shutil.copytree(source, folder)
    second = folder / "second"
    second.mkdir()
    (folder / "library/B.pdf").rename(second / "B.pdf")
    return str(folder.resolve())


def review_items(server, **request):
    reply = server.settle("review", **request)
    items, start = list(reply.get("items", [])), reply.get("next")
    while start:
        page = server.settle("review", **request, **{"from": start})
        items += page.get("items", [])
        start = page.get("next")
    return reply, items


def audit_fixture(a, b, project, request):
    """One review of the practice manuscript, shared by two packaged servers."""
    assert a.call("manage", action="add", project_dir=project, path="mock-records.json")["imported"] == 7
    assert b.call("manage", action="add", project_dir=project, path="ISO 3950.md")["imported"] == 1
    for server, folder in ((a, "library"), (b, "second")):
        assert server.settle("manage", action="add", project_dir=project, path=folder)["added"] == "library"
    manuscript = Path(project) / request["manuscript"]
    original = manuscript.read_bytes()

    first, items = review_items(b, **request)
    assert first["total"] == 8
    assert [entry[:2] for entry in first["unresolved"]] == [[5, "full_text_missing"]]
    assert sorted(item["c"] for item in items) == [1, 2, 3, 6, 7, 8]
    assert {item["c"]: item.get("note") for item in items}[7] == "retracted_version"
    run = first["run"]
    page = b.call("evidence", run=run, items=[{"c": 6, "page": 81}])["results"][0]["p"]
    assert page and page[0][1] == 81
    found = b.call("evidence", run=run, items=[{"c": 3, "q": ["intervention tested"]}])["results"][0]["p"]
    assert found
    chosen = {item["c"]: item["p"][0][0] for item in items if item.get("p")}
    chosen.update({3: found[0][0], 6: page[0][0]})
    judgments = [
        {"c": c, "verdict": "partial" if c == 3 else "supports", "reason": "release check",
         "passages": [passage], **({"issues": ["causal_overstatement"]} if c == 3 else {})}
        for c, passage in sorted(chosen.items())
    ]
    saved = b.call("record", run=run, rev=first["rev"], items=judgments)
    assert saved["saved"] == 6 and saved["open"] == 0

    # The other app continues the same review from the shared folder.
    status = a.call("manage", action="status", project_dir=project)
    assert status["run"] == run and status["judged"] == 6 and status["lookups"] == "off"
    again, remaining = review_items(a, **request)
    assert again["run"] == run and again["open"] == 0 and not remaining
    a.call("record", run=run, rev=first["rev"], expect_error="stale_revision",
           items=[{"c": 1, "verdict": "uncertain", "reason": "stale"}])

    exported = a.call("export", run=run, rev=saved["rev"], folder="out")
    assert exported["references"] == 5 and exported["unresolved"] == [[7, "retracted_version"]]
    assert manuscript.read_bytes() == original
    outputs = [Path(project) / name for name in [*exported["files"], exported["report"]]]
    assert all(path.is_file() and path.parent.name == "out" for path in outputs)
    copy = next(path for path in outputs if path.suffix == ".docx")
    with zipfile.ZipFile(copy) as document:
        assert "99000005" in document.read("word/document.xml").decode()
    assert b.call("export", run=run, rev=saved["rev"], folder="out")["files"] == exported["files"]
    return run


def listening_port(process):
    found = Queue()

    def read():
        for line in process.stderr:
            match = re.search(rb"listening on 127\.0\.0\.1:(\d+)", line)
            if match:
                found.put(int(match.group(1)))
        found.put(None)

    Thread(target=read, daemon=True).start()
    port = found.get(timeout=30)
    assert port, "HTTP server did not start"
    return port


def verify_http(node, plugin, env, directory, project):
    """The same packaged server answers the background service's clients over HTTP."""
    settings = directory / "service"
    settings.mkdir()
    token = secrets.token_hex(32)
    (settings / "http.token").write_text(token + "\n", encoding="utf-8")
    opener = build_opener(ProxyHandler({}))
    headers = {"Content-Type": "application/json", "Authorization": "Bearer " + token}

    def post(method, params=None, notify=False):
        body = {"jsonrpc": "2.0", "method": method, "params": params or {}}
        if not notify:
            body["id"] = 1
        with opener.open(Request(url, json.dumps(body).encode(), headers), timeout=30) as reply:
            session = reply.headers.get("Mcp-Session-Id")
            if session:
                headers["Mcp-Session-Id"] = session
            raw = reply.read()
        return json.loads(raw)["result"] if raw else None

    process = subprocess.Popen(
        [node, str(plugin / "server/index.mjs"), "serve", "--config-dir", str(settings), "--port", "0"],
        cwd=env["HOME"], env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        # Any free port, read back from the server, so two checks never share one.
        url = f"http://127.0.0.1:{listening_port(process)}/mcp"
        try:
            opener.open(url, timeout=5)
            raise AssertionError("Unauthorized request succeeded")
        except HTTPError as error:
            assert error.code == 401
        hello = post("initialize", {"protocolVersion": "2025-11-25", "capabilities": {},
                                    "clientInfo": {"name": "citation-review-release-test", "version": "1.0.0"}})
        assert hello["serverInfo"]["name"] == "citation-review"
        post("notifications/initialized", notify=True)
        assert {t["name"] for t in post("tools/list")["tools"]} == TOOLS

        def tool(name, arguments):
            reply = post("tools/call", {"name": name, "arguments": arguments})
            assert not reply.get("isError"), name
            return json.loads(reply["content"][0]["text"])

        assert tool("manage", {"action": "doctor", "project_dir": project})["lookups"] is False
        assert tool("manage", {"action": "status", "project_dir": project})["total"] == 8
    finally:
        process.terminate()
        process.wait(timeout=20)
        process.stdout.close()
    if os.name != "nt":
        assert process.returncode == 0, "Unexpected HTTP server exit"


def verify(directory, options):
    version = read_json(ROOT / "package.json")["version"]
    prefix = "citation-review-" + version
    market, extension = directory / "market", directory / "extension"
    unpack(DIST / (prefix + "-marketplace.zip"), market)
    if options.check_git:
        market = verify_git_marketplace(market, directory / "git-market")
    unpack(DIST / (prefix + ".mcpb"), extension)
    env = profile(directory)
    plugin = install_marketplace(options.codex, market, env) if options.codex else market / "plugins/citation-review"
    assert (plugin / "skills/citation-review/SKILL.md").is_file()
    assert (plugin / "server/index.mjs").read_bytes() == (extension / "server/index.mjs").read_bytes()
    with ExitStack() as stack:
        fresh = Server(options.node, plugin, env)
        stack.callback(fresh.close)
        fresh.connect()
        assert fresh.call("manage", action="doctor")["version"] == version
    with ExitStack() as stack:
        update = Server(options.node, plugin, env, entry="citation-review-update")
        stack.callback(update.close)
        assert update.handshake() == []
    assert not (Path(env["HOME"]) / ".config/citation-review").exists()
    assert not (Path(env["XDG_CONFIG_HOME"]) / "citation-review").exists()
    assert not (Path(env["MED_REF_HOME"]) / "library.sqlite3").exists()
    project = project_fixture(directory, plugin)
    request = dict(project_dir=project, manuscript="student.docx", style="jos-example.json")
    with ExitStack() as stack:
        a = Server(options.node, plugin, env)
        stack.callback(a.close)
        b = Server(options.second_node, extension, env, claude=True)
        stack.callback(b.close)
        names = a.connect()
        assert sorted(names) == sorted(b.connect())
        first, second = (server.call("manage", action="doctor", project_dir=project) for server in (a, b))
        assert (Path(project) / ".citation-review/library.sqlite3").is_file()
        assert not any(Path(env["MED_REF_HOME"]).iterdir())
        assert first["library_id"] and first["library_id"] == second["library_id"]
        assert first["fts5"] and second["fts5"] and first["schema_version"] == 2
        for runtime in (first, second):
            formats = runtime["formats"]
            assert formats["docx"]["available"] and formats["md"]["available"]
            assert not formats["doc"]["available"]
            assert formats["doc"]["code"] == "doc_converter_unconfigured"
            for extension_name in ("hwp", "hwpx"):
                assert not formats[extension_name]["available"]
                assert formats[extension_name]["code"] == "python_worker_unconfigured"
            assert runtime["lookups"] is True
        assert env["MED_REF_HOME"] not in json.dumps([first, second], ensure_ascii=False)
        # The practice identifiers are invented, so turn lookups off before anything could send them.
        assert a.call("manage", action="lookups", value="off", project_dir=project)["lookups"] == "off"
        run = audit_fixture(a, b, project, request)
    with ExitStack() as stack:
        restarted = Server(options.node, plugin, env)
        stack.callback(restarted.close)
        restarted.connect()
        read = dict(run=run, items=[{"c": 6, "page": 81}])
        restarted.call("evidence", expect_error="run_unknown", **read)
        status = restarted.call("manage", action="status", project_dir=project)
        assert status["run"] == run and status["total"] == 8 and status["judged"] == 6
        assert sorted(path for path, _ in status["libraries"]) == ["library", "second"]
        restarted.call("evidence", **read)
        history = restarted.call("manage", action="history", project_dir=project)["audits"]
        assert history[0]["state"] == "exported"
        report, _ = review_items(restarted, project_dir=project, manuscript="student.md",
                                 style="jos-example.json")
        assert report["total"] == 8
        assert "blob_hash" not in json.dumps(report)
    verify_http(options.node, plugin, env, directory, project)
    print(json.dumps({"tools": len(names), "same_project": True, "restart": True, "http": True,
                      "bidirectional": True, "original_unchanged": True, "lookups_off_for_fixture": True,
                      "installed_via_cli": bool(options.codex), "desktop_gui": "untested",
                      **({"git_index_matches_marketplace": True} if options.check_git else {})}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--node", default=shutil.which("node"))
    parser.add_argument("--second-node", default=shutil.which("node"))
    parser.add_argument("--codex", help="Optional path to a local Codex plugin manager")
    parser.add_argument("--check-git", action="store_true", help="Verify the marketplace from a staged Git checkout")
    with tempfile.TemporaryDirectory(prefix="citation-review-release-") as root:
        verify(Path(root), parser.parse_args())
