"""Lets the ready-made Mesa library link with a store app's C++ runtime.

    python xbox-native/engine/mesa.py <folder with the .lib files>

Its objects are compiled with /MT and carry a note that stops the linker when the rest uses /MD, which an app container
needs. Only that note is blanked, at the same length, so nothing in the archive moves. detect.py keeps the /MT runtime
itself out of the link, so there is still one runtime, and anything the /MD one lacks stays a link error.
"""

import pathlib
import re
import sys

NOTE = re.compile(rb'[/-]FAILIFMISMATCH:"?RuntimeLibrary=MT_StaticRelease"?', re.IGNORECASE)


def main(folder):
    libs = sorted(folder.rglob("*.lib"))
    if not libs:
        raise SystemExit(f"no .lib files in {folder}")
    for lib in libs:
        data, notes = NOTE.subn(lambda m: b" " * len(m[0]), lib.read_bytes())
        if notes:
            lib.write_bytes(data)
        print(f"{lib.name}: {notes} /MT notes blanked")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]))
