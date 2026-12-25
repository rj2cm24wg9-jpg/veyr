"""Build an isolated, local-only NPC Web package from an existing Godot export."""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

HERE = Path(__file__).resolve().parent
HOST = "833e65b090c9114fdf3226555220800c4e0d2b0d"
STATES = {"HAILS": "hail:day", "bell.initial": "default"}


def aliases(lines, plan):
    """Match only the already-selected lines. Never infer quest eligibility."""
    result = {}
    for line in lines:
        key = line["clip"] + ".mp3"
        if not re.fullmatch(r"[0-9a-f]{20}\.mp3", key) or line["line"] != line["subtitle"]:
            raise ValueError(line["id"])
        state = STATES[line["questState"]]
        files = {row["file"] for row in plan
                 if row["npcId"] == line["npc"] and row["questState"] == state
                 and row["line"] == row["subtitle"] == line["line"]}
        if len(files) != 1:
            raise ValueError(f'Missing or ambiguous match for {line["id"]}')
        name = files.pop()
        if not re.fullmatch(r"[0-9a-f]{64}\.mp3", name) or result.setdefault(key, name) != name:
            raise ValueError(f'Conflicting or invalid filename for {line["id"]}')
    return result


def bundle(esbuild, clips):
    # Compile just the three pinned source files, without changing either branch.
    with tempfile.TemporaryDirectory() as temp:
        for file in ("npc/shell.ts", "npc/dialogue.ts", "protocol.ts"):
            source = subprocess.check_output(["git", "show", HOST + ":web/src/net/voice/" + file], cwd=HERE)
            dest = Path(temp) / file
            dest.parent.mkdir(exist_ok=True)
            dest.write_bytes(source)
        code = subprocess.check_output([str(esbuild.resolve()), "npc/shell.ts", "--bundle",
            "--format=iife", "--global-name=VeyrNPC", "--target=es2022"], cwd=temp, text=True)
    # Restrict only this module's clip lookup. No monkey-patching of window.fetch.
    return """(() => {
  const staged = new Set(%s);
  const fetch = (path, options) => staged.has(path)
    ? window.fetch(path, options)
    : Promise.resolve(new Response(null, {status: 404}));
%s
  window.VeyrNPC = VeyrNPC;
})();
""" % (json.dumps(["./npc-voice/" + name for name in sorted(clips)]), code)


def package(args):
    lines = json.loads((HERE / "village_lines.json").read_text())
    names = aliases(lines, json.loads(args.plan.read_text())) if args.plan else {}
    if args.approved_clips and not names:
        raise ValueError("An approved clip directory requires a matching plan")
    entry = (args.export / "index.html").read_text()
    marker = '<script src="index.js">'
    if entry.count(marker) != 1 or 'src="npc.js"' in entry:
        raise ValueError("Expected a fresh Godot export")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.output.parent) as temp:
        root = Path(temp)
        for file in args.export.glob("index.*"):
            if file.suffix in {".js", ".png", ".pck", ".wasm"}:
                shutil.copyfile(file, root / file.name)
        for file in ("index.wasm", "index.pck", "index.js"):
            if not (root / file).stat().st_size:
                raise ValueError(file)
        staged = []
        if args.approved_clips:
            for key, name in names.items():
                source = args.approved_clips / name
                if not source.is_file() or source.is_symlink() or not source.stat().st_size:
                    raise ValueError("Expected an approved recording for " + key)
                (root / "npc-voice").mkdir(exist_ok=True)
                shutil.copyfile(source, root / "npc-voice" / key)
                staged.append(key)
        (root / "npc.js").write_text(bundle(args.esbuild, staged))
        (root / "index.html").write_text(entry.replace(marker, '<script src="npc.js"></script>\n' + marker))
        paths = [p for p in root.rglob("*") if p.is_file()]
        archive = root / "release.zip"
        with ZipFile(archive, "w", compression=ZIP_DEFLATED, compresslevel=2) as z:
            for file in paths:
                z.write(file, file.relative_to(root))
        archive.replace(args.output)
    print(f"{len(lines)} lines, {len(names)} verified mappings, {len(staged)} recordings, {args.output}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--export", type=Path, default=HERE / "build/host")
    parser.add_argument("--esbuild", type=Path, default=HERE.parent / "web/node_modules/.bin/esbuild")
    parser.add_argument("--plan", type=Path)
    parser.add_argument("--approved-clips", type=Path)
    parser.add_argument("--output", type=Path, default=HERE / "build/Hearthfen-Web-Voice.zip")
    package(parser.parse_args())
