"""Run the shared-index interruption test and the 1000-file benchmark in temporary folders."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
node = shutil.which("node")
second_node = os.environ.get("MED_REF_SECOND_NODE", node)
runtime = Path(os.environ.get("MED_REF_CHECK_RUNTIME", root / "server"))
build = """
import { build } from "esbuild";
await build({ entryPoints: ["scripts/index-check.ts"], platform: "node",
              format: "esm", bundle: true, outfile: process.argv[1] });
"""


def run(stage, folder, mode, executable):
    env = dict(os.environ, MED_REF_HOME=str(stage / (folder.name + "-state")))
    result = subprocess.run(
        [executable, str(stage / "check.mjs"), mode, str(folder), str(runtime)],
        env=env, check=True, stdout=subprocess.PIPE, text=True, timeout=900,
    )
    return json.loads(result.stdout)


def main():
    with tempfile.TemporaryDirectory(prefix="med-ref-check-") as directory:
        stage = Path(directory)
        subprocess.run([
            node, "--input-type=module", "-e", build, str(stage / "check.mjs"),
        ], cwd=root, check=True)
        bench = stage / "문헌 1000 (합성)"
        sample = stage / "재개 시험"
        bench.mkdir()
        sample.mkdir()
        subprocess.run([sys.executable, str(root / "scripts/generate_benchmark.py"), str(bench)], check=True)
        for pdf in sorted(bench.glob("*.pdf"))[:12]:
            shutil.copyfile(pdf, sample / pdf.name)
        before = run(stage, sample, "interrupt", node)
        after = run(stage, sample, "resume", second_node)
        assert before["job_id"] == after["job_id"]
        assert before["library_id"] == after["library_id"]
        print(json.dumps({"same_library_and_job": True, "checkpoint": before["checkpoint"],
                          **after["recovered"]}), flush=True)
        print(json.dumps(run(stage, bench, "benchmark", node)))


if __name__ == "__main__":
    main()
