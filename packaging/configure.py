"""Set absolute executable paths in a private copy of the extracted marketplace."""
import argparse
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile


def absolute_path(raw):
    candidate = Path(raw).expanduser()
    if not candidate.is_absolute():
        raise argparse.ArgumentTypeError("절대 경로를 입력하세요.")
    if not candidate.is_file() or not os.access(candidate, os.X_OK):
        raise argparse.ArgumentTypeError("실행 파일 경로를 확인하세요.")
    # Preserve a virtual environment's Python symlink.
    return str(candidate)


def main():
    parser = argparse.ArgumentParser(description="Citation Review 로컬 설치 경로 지정")
    parser.add_argument("--node", type=absolute_path, help="Node 실행 파일")
    parser.add_argument("--python", type=absolute_path, help="DOC, HWP 및 HWPX용 Python 실행 파일")
    args = parser.parse_args()
    if not any(vars(args).values()):
        parser.print_help()
        return
    root = Path(__file__).resolve().parent
    plugin = root / "plugins/citation-review"
    configs = [plugin / ".codex-plugin/mcp.json"]
    updates = []
    for config in configs:
        if config.is_symlink() or not config.resolve().is_relative_to(root):
            raise SystemExit("설치 폴더 안의 원본 구성 파일이 필요합니다.")
        data = json.loads(config.read_text(encoding="utf-8"))
        for launch in data["mcpServers"].values():
            if args.node:
                launch["command"] = args.node
            if args.python:
                launch.setdefault("env", {})["CITATION_REVIEW_PYTHON"] = args.python
        updates.append((config, json.dumps(data, indent=2, ensure_ascii=False) + "\n"))
    for config, contents in updates:
        with NamedTemporaryFile("w", dir=config.parent, delete=False, encoding="utf-8") as temp:
            temp.write(contents)
        Path(temp.name).replace(config)
    print("이 설치 사본에 경로를 저장했습니다. 설치 후 설정을 바꾸면 플러그인을 다시 설치하세요.")


if __name__ == "__main__":
    main()
