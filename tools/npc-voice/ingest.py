"""Cut finished ElevenLabs takes into one recording per line and encode them for the game.

    python3 tools/npc-voice/ingest.py <takes.json> [...]    add the takes to web/public/audio/voice
    python3 tools/npc-voice/ingest.py --check               every planned line has both files, and nothing else is there

A take is one generation that reads several lines with a blank line between them. Its record needs: id, voice_id,
model_id, prompt, words (ElevenLabs' own word timings), credits, created_at_unix_ms, duration_secs and url. The links
expire within a day and are never written to the repository; Docs/audio/npc-voice-receipts.json keeps the rest.
Needs node 22+, ffmpeg and ffprobe. Standard library only. It never talks to ElevenLabs' paid API.
"""
import concurrent.futures as cf
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "web/public/audio/voice"
RECEIPTS = ROOT / "Docs/audio/npc-voice-receipts.json"
MODEL = "eleven_multilingual_v2"
LOUDNESS = -17.0  # LUFS, measured over the whole take so a voice keeps its own quiet and loud lines


def plan():
    """voice id + words -> file name, from the same data the game reads"""
    src = """import {manifest} from './web/src/net/voice/npc/manifest.ts'; import {voices} from './web/src/net/voice/npc/cast.ts';
    console.log(JSON.stringify(manifest.map(r => [voices[r.voice], r.line, r.key])))"""
    rows = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", src], cwd=ROOT, stderr=subprocess.DEVNULL))
    return {(v, line): key for v, line, key in rows}


def run(*args):
    return subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-y", *map(str, args)], check=True, capture_output=True, text=True).stderr


def spans(take):
    """(line, start, end) for every line of the take, cut in the pause between its last word and the next line's first"""
    lines = [s for s in take["prompt"].split("\n\n") if s.strip()]
    words = [w for w in take["words"] if w["type"] == "word"]
    if [w["text"] for w in words] != " ".join(lines).split():
        raise ValueError(f"{take['id']}: the word timings do not match its text")
    at, cuts = 0, []
    for line in lines:
        n = len(line.split())
        cuts.append([line, words[at]["start"], words[at + n - 1]["end"]])
        at += n
    out = []
    for i, (line, start, end) in enumerate(cuts):
        before = cuts[i - 1][2] if i else 0.0
        after = cuts[i + 1][1] if i + 1 < len(cuts) else take["duration_secs"]
        if i and start < before:
            raise ValueError(f"{take['id']}: runs into {line!r}")
        if i and start - before < 0.04:
            print(f"tight cut, listen to it: {line!r} and the line before, voice {take['voice_id']}")
        out.append((line, max(0.0, start - min(0.12, (start - before) / 2)), end + min(0.2, max(0.0, after - end) / 2)))
    return out


def ingest(take, keys):
    if take["model_id"] != MODEL:
        raise ValueError("unexpected model " + take["model_id"])
    parts = [(keys.get((take["voice_id"], line)), line, a, b) for line, a, b in spans(take)]
    if unknown := [p[1] for p in parts if not p[0]]:
        raise ValueError(f"{take['id']}: not in the plan for this voice: {unknown}")
    with tempfile.TemporaryDirectory() as tmp:
        mp3 = Path(tmp) / "take.mp3"
        with urllib.request.urlopen(take["url"], timeout=120) as r:
            mp3.write_bytes(r.read())
        loud = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", run("-i", mp3, "-af", "ebur128", "-f", "null", "-"))[-1])
        gain = max(-12.0, min(12.0, LOUDNESS - loud))
        for key, _, a, b in parts:
            tone = (f"atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,highpass=f=65,volume={gain:.2f}dB,"
                    f"alimiter=limit=0.84:level=false,afade=t=in:d=0.008,areverse,afade=t=in:d=0.03,areverse")
            run("-i", mp3, "-af", tone, "-ac", 1, "-ar", 48000, "-map_metadata", -1, "-c:a", "libopus", "-b:a", "24k",
                "-application", "voip", "-fflags", "+bitexact", "-flags:a", "+bitexact", OUT / f"{key}.opus",
                "-af", tone, "-ac", 1, "-ar", 24000, "-map_metadata", -1, "-c:a", "aac", "-b:a", "32k", "-movflags", "+faststart",
                "-fflags", "+bitexact", "-flags:a", "+bitexact", OUT / f"{key}.m4a")
        sha = hashlib.sha256(mp3.read_bytes()).hexdigest()
    return {"id": take["id"], "voice_id": take["voice_id"], "model": MODEL, "created_unix_ms": take["created_at_unix_ms"],
            "credits": round(take["credits"], 3), "characters": len(take["prompt"]), "seconds": take["duration_secs"],
            "sha256": sha, "clips": [p[0] for p in parts]}


def check(keys):
    want = {f"{k}.{ext}" for k in keys.values() for ext in ("opus", "m4a")}
    have = {p.name for p in OUT.iterdir()} if OUT.is_dir() else set()
    print(f"{len(want & have)} of {len(want)} files, {len(have - want)} not in the plan")
    return have == want


def main(argv):
    keys = plan()
    if argv == ["--check"]:
        return 0 if check(keys) else 1
    OUT.mkdir(parents=True, exist_ok=True)
    done = {r["id"]: r for r in json.loads(RECEIPTS.read_text())} if RECEIPTS.exists() else {}
    takes = [t for p in argv for t in json.loads(Path(p).read_text()) if t["id"] not in done]
    with cf.ThreadPoolExecutor(4) as pool:
        for job in cf.as_completed([pool.submit(ingest, t, keys) for t in takes]):
            r = job.result()
            done[r["id"]] = r
            RECEIPTS.write_text(json.dumps(sorted(done.values(), key=lambda r: (r["created_unix_ms"], r["id"])), indent=1) + "\n")
    print(f"{len(takes)} takes added; {len(done)} in all, {sum(r['credits'] for r in done.values()):.0f} credits")
    check(keys)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
