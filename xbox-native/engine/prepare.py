"""Fetches the official Godot source at the pinned commit and adds our Xbox platform to it.

    python xbox-native/engine/prepare.py <folder>

After changing the engine in <folder>, `git diff > patches/0001-uwp.patch` keeps the change.
"""

import json
import pathlib
import shutil
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent


def git(*args, cwd):
    subprocess.run(["git", "-c", "core.autocrlf=false", *args], cwd=cwd, check=True)


def main(folder):
    pin = json.loads((HERE / "version.json").read_text())
    folder.mkdir(parents=True, exist_ok=True)
    if not (folder / ".git").exists():
        git("init", "-q", cwd=folder)
        git("remote", "add", "origin", pin["repository"], cwd=folder)
    git("fetch", "-q", "--depth", "1", "origin", pin["commit"], cwd=folder)
    git("checkout", "-q", "-f", "FETCH_HEAD", cwd=folder)
    for patch in sorted((HERE / "patches").glob("*.patch")):
        git("apply", "--whitespace=nowarn", str(patch), cwd=folder)
        print("applied", patch.name)
    shutil.copytree(HERE / "platform" / "uwp", folder / "platform" / "uwp", dirs_exist_ok=True)
    shutil.copy(HERE.parent / "shared" / "veyr_host.h", folder / "platform" / "uwp")
    print("ready:", folder)


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]).resolve())
