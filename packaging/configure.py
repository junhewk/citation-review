"""Set absolute executable paths in a private copy of the extracted marketplace."""
import argparse
import json
import os
from uuid import UUID
from pathlib import Path
from tempfile import NamedTemporaryFile


def absolute_path(raw, directory=False):
    candidate = Path(raw).expanduser()
    if not candidate.is_absolute():
        raise argparse.ArgumentTypeError("절대 경로를 입력하세요.")
    if directory:
        if not candidate.is_dir():
            raise argparse.ArgumentTypeError("먼저 데이터 폴더를 만드세요.")
    elif not candidate.is_file() or not os.access(candidate, os.X_OK):
        raise argparse.ArgumentTypeError("실행 파일 경로를 확인하세요.")
    # Preserve a virtual environment's Python symlink.
    return str(candidate)


def main():
    parser = argparse.ArgumentParser(description="med-ref 로컬 설치 경로 지정")
    parser.add_argument("--node", type=absolute_path, help="Node 실행 파일")
    parser.add_argument("--python", type=absolute_path, help="python-hwpx 전용 Python 실행 파일")
    parser.add_argument("--soffice", type=absolute_path, help="LibreOffice 실행 파일")
    parser.add_argument("--data", type=lambda value: absolute_path(value, directory=True),
                        help="두 앱이 함께 쓸 로컬 데이터 폴더")
    parser.add_argument("--library-id", type=UUID, help="기존 보관함의 library_id 확인")
    args = parser.parse_args()
    if not any(vars(args).values()):
        parser.print_help()
        return
    root = Path(__file__).resolve().parent
    plugin = root / "plugins/med-ref"
    configs = [plugin / "mcp.json", plugin / ".codex-plugin/mcp.json"]
    updates = []
    for config in configs:
        if config.is_symlink() or not config.resolve().is_relative_to(root):
            raise SystemExit("설치 폴더 안의 원본 구성 파일이 필요합니다.")
        data = json.loads(config.read_text(encoding="utf-8"))
        launch = data["mcpServers"]["med-ref"]
        if args.node:
            launch["command"] = args.node
        for variable, value in [("MED_REF_PYTHON", args.python),
                                ("MED_REF_SOFFICE", args.soffice),
                                ("MED_REF_HOME", args.data),
                                ("MED_REF_LIBRARY_ID", args.library_id)]:
            if value:
                launch.setdefault("env", {})[variable] = str(value)
        updates.append((config, json.dumps(data, indent=2, ensure_ascii=False) + "\n"))
    for config, contents in updates:
        with NamedTemporaryFile("w", dir=config.parent, delete=False, encoding="utf-8") as temp:
            temp.write(contents)
        Path(temp.name).replace(config)
    print("이 설치 사본에 경로를 저장했습니다. 설치 후 설정을 바꾸면 플러그인을 다시 설치하세요.")


if __name__ == "__main__":
    main()
