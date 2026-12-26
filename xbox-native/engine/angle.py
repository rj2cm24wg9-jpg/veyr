"""Builds ANGLE for the engine: OpenGL ES 3.0 on Direct3D 11, for consoles whose Direct3D 12 has no shader model 6.

    python xbox-native/engine/angle.py <work folder> <folder for the .lib files>

ANGLE itself no longer builds for store apps; Microsoft's vcpkg keeps that alive. Its recipe is used at one fixed state, with the
patches of angle/ on top. Static libraries, with the store apps' C++ runtime (/MD) like the engine.
"""

import pathlib
import shutil
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
VCPKG = "https://github.com/microsoft/vcpkg"
COMMIT = "41536654189961b6bf8ff603207f7efc2cf98ca3"
TRIPLET = "x64-uwp-veyr"


def run(*args, cwd=None):
    subprocess.run([str(a) for a in args], cwd=cwd, check=True)


def main(work, out):
    work.mkdir(parents=True, exist_ok=True)
    git = ["git", "-c", "core.autocrlf=false"]
    if not (work / ".git").exists():
        run(*git, "init", "-q", cwd=work)
        run(*git, "remote", "add", "origin", VCPKG, cwd=work)
    run(*git, "fetch", "-q", "--depth", "1", "origin", COMMIT, cwd=work)
    run(*git, "checkout", "-q", "-f", "FETCH_HEAD", cwd=work)

    recipe = work / "ports" / "angle" / "portfile.cmake"
    text = recipe.read_text()
    marker = "    PATCHES\n"
    if text.count(marker) != 1:
        raise SystemExit("vcpkg's recipe for ANGLE has changed")
    names = []
    for patch in sorted((HERE / "angle").glob("*.patch")):
        (recipe.parent / patch.name).write_text(patch.read_text(encoding="utf-8"), encoding="utf-8", newline="\n")  # Git may have made it CRLF.
        names.append(f"        {patch.name}\n")
    # After vcpkg's own.
    end = text.index("\n)", text.index(marker)) + 1
    recipe.write_text(text[:end] + "".join(names) + text[end:], newline="\n")

    triplets = work / "veyr-triplets"
    triplets.mkdir(exist_ok=True)
    (triplets / f"{TRIPLET}.cmake").write_text(
        "set(VCPKG_TARGET_ARCHITECTURE x64)\n"
        "set(VCPKG_CRT_LINKAGE dynamic)\n"
        "set(VCPKG_LIBRARY_LINKAGE static)\n"
        "set(VCPKG_CMAKE_SYSTEM_NAME WindowsStore)\n"
        "set(VCPKG_CMAKE_SYSTEM_VERSION 10.0)\n"
        "set(VCPKG_BUILD_TYPE release)\n"
    )
    run("cmd", "/c", work / "bootstrap-vcpkg.bat", "-disableMetrics", cwd=work)
    run(work / "vcpkg.exe", "install", f"angle:{TRIPLET}", f"--overlay-triplets={triplets}", "--vcpkg-root", work, cwd=work)

    installed = work / "installed" / TRIPLET
    out.mkdir(parents=True, exist_ok=True)
    for lib in sorted((installed / "lib").glob("*.lib")):
        print(lib.name, lib.stat().st_size)
        shutil.copy(lib, out)
    shutil.copy(installed / "share" / "angle" / "copyright", out / "LICENSE-angle.txt")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(sys.argv[2]).resolve())
