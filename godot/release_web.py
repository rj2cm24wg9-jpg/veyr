"""Create the self-contained WebView2 content handoff from a fresh Web release."""
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

HERE = Path(__file__).resolve().parent
RELEASE = 2026122501
TARGET = HERE / "release"
PREFIX = f"r{RELEASE}/"
NAME = "Hearthfen-WebView2.zip"


def digest(blob):
    return sha256(blob).hexdigest()


def package():
    version = re.search(r'^config/version="([0-9]+\.[0-9]+\.[0-9]+)"$',
                        (HERE / "project.godot").read_text(), re.M)[1]
    source = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=HERE, text=True).strip()
    engine = subprocess.check_output(["godot", "--version"], text=True).strip()
    with ZipFile(HERE / "build/Hearthfen-Web-Voice.zip") as z:
        files = {PREFIX + path: z.read(path) for path in z.namelist()}
    entry = PREFIX + "index.html"
    page = files[entry].decode()
    marker = '<script src="npc.js"></script>'
    config = json.loads(re.search(r"const GODOT_CONFIG = (.*);", page)[1])
    if (page.count(marker) != 1 or 'const GODOT_THREADS_ENABLED = false;' not in page
            or config.get('serviceWorker') or config['ensureCrossOriginIsolationHeaders']
            or config['gdextensionLibs'] or config['executable'] != "index"):
        raise ValueError("Requires a single-threaded Godot Web export and the pinned NPC host")
    for name in ["index.wasm", "index.pck"]:
        if len(files[PREFIX + name]) != config["fileSizes"][name]:
            raise ValueError(name)
    tag = f'<script src="content.js" data-release="{RELEASE}" data-version="{version}"></script>'
    files[entry] = page.replace(marker, tag + "\n" + marker).encode()
    files[PREFIX + "content.js"] = (HERE / "content.js").read_bytes()
    # No script, second input reader or network lookup before the game boot.
    files["index.html"] = (
        '<!doctype html><html lang="en"><meta charset="utf-8">'
        '<meta name="color-scheme" content="dark">'
        f'<meta http-equiv="refresh" content="0;url=./{entry}">'
        f'<title>Hearthfen {version}</title><a href="./{entry}">Open Hearthfen {version}</a></html>\n'
    ).encode()
    info = dict(schema=1, game="hearthfen", version=version, release=RELEASE, source=source,
                engine=engine, entry=entry, threads=False, requiresCrossOriginIsolation=False,
                cache={"index.html": "no-store", "content-manifest.json": "no-store",
                       PREFIX + "*": "public, max-age=31536000, immutable"},
                files={name: dict(bytes=len(data), sha256=digest(data))
                       for name, data in sorted(files.items())})
    files["content-manifest.json"] = (json.dumps(info, indent=2) + "\n").encode()
    TARGET.mkdir(exist_ok=True)
    out = TARGET / NAME
    with ZipFile(out, "w") as z:
        for name, data in sorted(files.items()):
            z.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED, compresslevel=6)
    (TARGET / "content-manifest.json").write_bytes(files["content-manifest.json"])
    (TARGET / "SHA256SUMS").write_text("".join(
        f"{digest(file.read_bytes())}  {file.name}\n" for file in (out, TARGET / "content-manifest.json")))
    print(version, RELEASE, source, out, out.stat().st_size)


if __name__ == "__main__":
    package()
