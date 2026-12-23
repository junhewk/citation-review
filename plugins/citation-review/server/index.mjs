import "./lib/chunk-NA3GDQWL.mjs";

// src/runtime.ts
import { spawn, spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
var MINIMUM = [22, 23, 4];
var parts = (version) => version.trim().replace(/^v/u, "").split(".").map(Number);
var compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
function supported(version) {
  const value = parts(version);
  return value.length === 3 && value.every(Number.isInteger) && compare(value, MINIMUM) >= 0;
}
var list = (folder) => {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
};
var isFile = (path) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};
function nodeCandidates(env = process.env, home = homedir(), platform = process.platform) {
  const windows = platform === "win32";
  const name = windows ? "node.exe" : "node";
  const path = Object.entries(env).find(([key]) => key.toUpperCase() === "PATH")?.[1] ?? "";
  const versions = (folder, rest) => list(folder).filter((version) => /^v?\d+\.\d+\.\d+$/u.test(version)).sort((a, b) => compare(parts(b), parts(a))).map((version) => join(folder, version, ...rest, name));
  const runtime = join(home, ".cache", "codex-runtimes", "codex-primary-runtime", "dependencies", "node");
  const found = [
    ...path.split(delimiter).filter((folder) => isAbsolute(folder)).map((folder) => join(folder, name)),
    ...windows ? [
      ...env.NVM_HOME ? versions(env.NVM_HOME, []) : [],
      ...[env.ProgramFiles, env.LOCALAPPDATA && join(env.LOCALAPPDATA, "Programs")].filter((folder) => !!folder).map((folder) => join(folder, "nodejs", name))
    ] : [
      ...versions(join(env.NVM_DIR || join(home, ".nvm"), "versions", "node"), ["bin"]),
      "/opt/homebrew/bin/node",
      "/usr/local/bin/node",
      "/usr/bin/node"
    ],
    ...platform === "darwin" ? ["/Applications", join(home, "Applications")].map(
      (folder) => join(folder, "ChatGPT.app", "Contents", "Resources", "node")
    ) : [],
    join(runtime, "bin", name),
    join(runtime, name)
  ];
  return [...new Set(found)];
}
var versionOf = (node) => {
  const result = spawnSync(node, ["--version"], { encoding: "utf8", timeout: 5e3, windowsHide: true });
  return result.status === 0 ? result.stdout : "";
};
function findNode(candidates = nodeCandidates()) {
  return candidates.find((node) => isFile(node) && supported(versionOf(node))) ?? null;
}
function relaunch(node) {
  const child = spawn(node, process.argv.slice(1), {
    stdio: "inherit",
    windowsHide: true,
    env: { ...process.env, CITATION_REVIEW_RELAUNCHED: "1" }
  });
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"];
  for (const signal of signals) process.on(signal, () => child.kill(signal));
  child.on("error", (error) => {
    process.stderr.write(JSON.stringify({ code: "node_start_failed", recovery: error.message }) + "\n");
    process.exitCode = 1;
  });
  child.on("exit", (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
    for (const name of signals) process.removeAllListeners(name);
  });
}

// src/index.ts
if (supported(process.versions.node)) {
  const { main } = await import("./lib/main-DHYRJNS3.mjs");
  await main(new URL(".", import.meta.url));
} else {
  const node = process.env.CITATION_REVIEW_RELAUNCHED ? null : findNode();
  if (node) relaunch(node);
  else {
    process.stderr.write(
      JSON.stringify({
        code: "node_version_unsupported",
        recovery: `Node.js ${process.versions.node} is too old and no newer one was found. Install Node.js 22.23.4 or newer.`
      }) + "\n"
    );
    process.exitCode = 1;
  }
}
