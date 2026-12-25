"""Fetches the official Godot source at the pinned commit and adds our Xbox platform to it.

    python xbox-native/engine/prepare.py <folder>

After changing the engine in <folder>, `git diff > patches/0001-uwp.patch` keeps the change.
"""

import json
import pathlib
import re
import shutil
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent


def git(*args, cwd):
    subprocess.run(["git", "-c", "core.autocrlf=false", *args], cwd=cwd, check=True)


TAKES_SHADER = re.compile(
    r"^(?P<type>[\w:<> *]+?)[ ]?\bRenderingDeviceDriverD3D12::(?P<name>(?!_shader_missing)\w+)"
    r"\((?P<before>[^;{}]*?)\bShaderID (?P<shader>p_\w+)[^;{}]*\)(?: const)? \{\n",
    re.MULTILINE,
)


def guard(source):
    """A shader that could not be made is 0, and the driver reads through it. Every function given one now leaves first."""
    names = []

    def add(m):
        names.append(m["name"])
        back = "return;" if m["type"] == "void" else f"return {m['type']}();"
        return f'{m[0]}\tif (_shader_missing({m["shader"]}, "{m["name"]}")) {{\n\t\t{back}\n\t}}\n'

    source = TAKES_SHADER.sub(add, source)
    missing = {"render_pipeline_create", "compute_pipeline_create"} - set(names)
    if missing:
        raise SystemExit(f"the engine changed: no place for the shader guard in {sorted(missing)}")
    return source, names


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
    driver = folder / "drivers" / "d3d12" / "rendering_device_driver_d3d12.cpp"
    source, names = guard(driver.read_bytes().decode())
    driver.write_bytes(source.encode())
    print("guarded against a missing shader:", ", ".join(names))
    shutil.copytree(HERE / "platform" / "uwp", folder / "platform" / "uwp", dirs_exist_ok=True)
    shutil.copy(HERE.parent / "shared" / "veyr_host.h", folder / "platform" / "uwp")
    print("ready:", folder)


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]).resolve())
