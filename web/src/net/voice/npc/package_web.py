"""Build the input to Godot's release_web.py. No network generation or secrets."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

from generate import HERE, plan, batches, verify, split_story

HOST = "833e65b090c9114fdf3226555220800c4e0d2b0d"
STATES = {"HAILS": "hail:day", "bell.initial": "default"}
LIMIT = 2 * 1024 * 1024


def digest(data):
    return {"bytes": len(data), "sha256": sha256(data).hexdigest()}


def catalogue(lines, rows, release, version, approved=None):
    files, entries = {}, {}
    for line in lines:
        key, clip, text = line["id"], line["clip"], line["subtitle"]
        if (not text.strip() or text != line["line"] or key in entries
                or not re.fullmatch(r"[0-9a-f]{20}", clip)
                or not 0 < line["range"] <= 24):
            raise ValueError("Invalid Godot line " + key)
        matches = [r for r in rows if r["npcId"] == line["npc"]
                   and r["questState"] == STATES[line["questState"]]
                   and r["line"] == r["subtitle"] == text]
        if len(matches) != 1:
            raise ValueError("Missing or ambiguous approved text for " + key)
        row = matches[0]
        entry = dict(npc=line["npc"], questState=line["questState"], clip=clip,
                     subtitle=text, voice=row["voiceProfile"], range=line["range"],
                     text=digest(text.encode()), audio=None)
        if approved:
            source = approved / row["file"]
            if source.is_symlink() or not 0 < source.stat().st_size <= LIMIT:
                raise ValueError("Invalid clip " + key)
            data = source.read_bytes()
            path = "npc-voice/" + clip + ".mp3"
            if files.setdefault(path, data) != data:
                raise ValueError("Clip collision " + key)
            entry["audio"] = dict(path=path, **digest(data))
        entries[key] = entry
    if not entries:
        raise ValueError("No village lines")
    return dict(schema=1, game="hearthfen", release=release, version=version,
                fallback="subtitle", lines=entries), files


def host(info):
    # Same pinned dialogue implementation and controller contract as voice_package.py.
    with TemporaryDirectory() as tmp:
        for name in ("npc/shell.ts", "npc/dialogue.ts", "protocol.ts"):
            dst = Path(tmp) / name
            dst.parent.mkdir(exist_ok=True)
            dst.write_bytes(subprocess.check_output(
                ["git", "show", HOST + ":web/src/net/voice/" + name], cwd=HERE))
        (Path(tmp) / "entry.ts").write_text(
            'export {create} from "./npc/shell.ts"; export {route} from "./npc/dialogue.ts";')
        js = subprocess.check_output([HERE.parents[3] / "node_modules/.bin/esbuild",
            "entry.ts", "--bundle", "--minify", "--target=es2022",
            "--format=iife", "--global-name=VeyrNPC"], cwd=tmp, text=True)
    # Keep the fetch binding private to this instance, even with another WebView client.
    runtime = (HERE / "web_cache.js").read_text()
    return (runtime + "\ninstallNPC(" + json.dumps(info, separators=(",", ":"))
            + ", function(fetch){\n" + js + "\nreturn VeyrNPC;});\n").encode()


def update(base, output, release, version, info, overlay):
    """Advance an existing WebView2 release, leaving the WASM, PCK and game code intact."""
    with ZipFile(base) as z:
        meta = json.loads(z.read("content-manifest.json"))
        old = meta["release"]
        prefix, target = f"r{old}/", f"r{release}/"
        if (meta["schema"] != 1 or meta["game"] != "hearthfen" or meta["version"] != version
                or meta["threads"] is not False or meta["requiresCrossOriginIsolation"] is not False
                or meta["entry"] != prefix + "index.html" or not old < release <= 2**53 - 1):
            raise ValueError("Require compatible game and strictly newer release")
        if sorted(z.namelist()) != sorted([*meta["files"], "content-manifest.json"]):
            raise ValueError("Unexpected release contents")
        files = {}
        for path, expected in meta["files"].items():
            if path != "index.html" and not re.fullmatch(prefix + r"(?:index[.a-z0-9-]+|npc\.js|content\.js|proximity\.js|npc-voice/(?:manifest\.json|[a-f0-9]{20}\.mp3))", path):
                raise ValueError("Unexpected path " + path)
            data = z.read(path)
            if digest(data) != expected:
                raise ValueError("Base checksum mismatch " + path)
            if path.startswith(prefix + "npc-voice/") or path == prefix + "npc.js":
                continue
            if path == "index.html":
                if meta["entry"].encode() not in data:
                    raise ValueError("Unexpected launcher")
                data = data.replace(prefix.encode(), target.encode())
            if path == meta["entry"]:
                tag = f'data-release="{old}"'.encode()
                if data.count(tag) != 1 or data.count(b'src="npc.js"') != 1:
                    raise ValueError("Unexpected content bootstrap")
                # Pass through a previously packaged room bridge. Never add one to solo builds.
                room = b'<script src="proximity.js"></script>'
                expected_room = int(prefix + "proximity.js" in meta["files"])
                if data.count(room) != expected_room or (expected_room and data.index(room) > data.index(b'src="npc.js"')):
                    raise ValueError("Mismatched proximity bridge")
                data = data.replace(tag, f'data-release="{release}"'.encode())
            files[path.replace(prefix, target, 1)] = data
    if not all(target + name in files for name in ["index.html", "index.js", "index.wasm", "index.pck", "content.js"]):
        raise ValueError("Incomplete base release")
    files.update({target + name: data for name, data in overlay.items()})
    meta.update(release=release, entry=target + "index.html",
                npc={"manifest": target + "npc-voice/manifest.json", "lines": len(info["lines"]),
                     "clips": sum(name.endswith(".mp3") for name in overlay)},
                files={name: digest(data) for name, data in sorted(files.items())})
    meta["cache"][target + "*"] = meta["cache"].pop(prefix + "*")
    files["content-manifest.json"] = (json.dumps(meta, indent=2) + "\n").encode()
    output.mkdir(parents=True, exist_ok=False)
    archive = output / "Hearthfen-WebView2.zip"
    with ZipFile(archive, "x") as z:
        for name, data in sorted(files.items()):
            z.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED, compresslevel=6)
    sidecar = output / "content-manifest.json"
    sidecar.write_bytes(files[sidecar.name])
    (output / "npc-manifest.json").write_bytes(overlay["npc-voice/manifest.json"])
    (output / "SHA256SUMS").write_text("".join(
        f"{sha256(path.read_bytes()).hexdigest()}  {path.name}\n"
        for path in (archive, sidecar, output / "npc-manifest.json")))
    print(release, meta["npc"], archive.stat().st_size, "compressed bytes")


def package(game, output, approved, base=None, next_release=None):
    version = re.search(r'^config/version="([0-9]+\.[0-9]+\.[0-9]+)"$',
                        (game / "project.godot").read_text(), re.M)[1]
    release = int(re.search(r"^RELEASE = ([0-9]+)$", (game / "release_web.py").read_text(), re.M)[1])
    if base:
        release = next_release
    lines = json.loads((game / "village_lines.json").read_text())
    rows, jobs = plan()
    _, story, clips = next(batches(rows, jobs))
    if approved:
        if approved.name == "village":
            _, story, clips = next(split_story(story, clips))
        verify(approved, story, clips)
    info, files = catalogue(lines, story, release, version, approved)
    files["npc-voice/manifest.json"] = (json.dumps(info, sort_keys=True, separators=(",", ":")) + "\n").encode()
    files["npc.js"] = host(info)
    if base:
        return update(base, output, release, version, info, files)
    build = game / "build"
    marker = '<script src="index.js">'
    page = (build / "index.html").read_text()
    if page.count(marker) != 1 or 'src="npc.js"' in page:
        raise ValueError("Expected a fresh Godot Web export")
    files["index.html"] = page.replace(marker, '<script src="npc.js"></script>\n' + marker).encode()
    for file in build.glob("index.*"):
        if file.suffix in {".js", ".png", ".pck", ".wasm"}:
            files[file.name] = file.read_bytes()
    if not all(files.get("index." + ext) for ext in ("pck", "wasm", "js")):
        raise ValueError("Incomplete Web export")
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as tmp:
        archive = Path(tmp) / "handoff.zip"
        with ZipFile(archive, "w") as z:
            for name, data in sorted(files.items()):
                z.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED, compresslevel=2)
        archive.replace(output)
    print(version, release, len(lines), "lines,", sum(k.endswith(".mp3") for k in files),
          "clips,", len(files["npc-voice/manifest.json"]), "catalogue bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--godot", required=True, type=Path)
    parser.add_argument("--approved-story", type=Path, help="reviewed paid-batch/village or paid-batch/story with receipts")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--base-zip", type=Path, help="verified Godot WebView2 ZIP for an immutable update")
    parser.add_argument("--release", type=int, help="fresh release number for --base-zip")
    args = parser.parse_args()
    if bool(args.base_zip) != (args.release is not None) or (args.base_zip and not args.output):
        parser.error("Update requires --base-zip, --release and a fresh --output directory")
    package(args.godot, args.output or args.godot / "build/Hearthfen-Web-Voice.zip", args.approved_story, args.base_zip, args.release)
