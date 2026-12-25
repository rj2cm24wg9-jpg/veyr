"""Offline by default. Node 24 loads the exact same TS data as the client."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import time
from http.client import HTTPSConnection
from datetime import datetime, timezone

HERE = Path(__file__).resolve().parent
MODEL = "eleven_multilingual_v2"
PLAN = 131000
BATCHES = ("story", "replies", "states", "progress", "ambient", "rumours", "renown")
START, END = (datetime.fromisoformat(day).timestamp() for day in
              ("2026-12-24T00:00:00+00:00", "2027-01-24T00:00:00+00:00"))


def plan():
    source = """import {manifest, voices} from './manifest.ts';
    console.log(JSON.stringify(manifest.map(r => ({...r, voice:voices[r.voiceProfile]}))))"""
    rows = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", source], cwd=HERE,
        env={k: v for k, v in os.environ.items() if k != "ELEVENLABS_API_KEY"}))
    jobs = {}
    owners = {}
    for row in rows:
        voice, line = row["voice"], row["line"]
        if not line.strip() or line != row["subtitle"]:
            raise ValueError("Invalid subtitle")
        key = hashlib.sha256(json.dumps([MODEL, voice, line]).encode()).hexdigest()
        row["file"] = key + ".mp3"
        if row["batch"] not in BATCHES or owners.setdefault(key, row["batch"]) != row["batch"]:
            raise ValueError("Assign identical clips to the same batch before generation")
        jobs[key] = (voice, line, row["file"])
    return rows, list(jobs.values())


def check(account, remaining, now):
    if not START <= now < END or account["tier"] != "creator" or account["status"] != "active":
        raise ValueError("Outside active Creator grant")
    if not now < account["next_character_count_reset_unix"] <= END + 86400:
        raise ValueError("Check billing cycle")
    used, limit = account["character_count"], account["character_limit"]
    if any(type(n) is not int or n < 0 for n in (used, limit, remaining)):
        raise ValueError("Invalid metering")
    if used + remaining > min(limit, PLAN):
        raise ValueError("Included plan credits exceeded")
    return used


def api(path, data=None):
    # Fixed origin, no redirects, retries, credential files or response-body logging.
    conn = HTTPSConnection("api.elevenlabs.io", timeout=60)
    try:
        headers = {"xi-api-key": os.environ["ELEVENLABS_API_KEY"], "Content-Type": "application/json"}
        conn.request("GET" if data is None else "POST", "/v1/" + path,
                     None if data is None else json.dumps(data), headers)
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError(f"ElevenLabs HTTP {response.status}")
        body = response.read()
        if data is None:
            return json.loads(body)
        if response.headers.get_content_type() != "audio/mpeg" or not body:
            raise RuntimeError("Missing MP3")
        return body, response.getheader("request-id")
    finally:
        conn.close()


def generate(rows, jobs, directory, request=api, clock=time.time):
    remaining = sum(len(line) for _, line, _ in jobs)
    subscription = "user/subscription"
    account = request(subscription)
    start = check(account, remaining, clock())
    print("Credits used before:", start, "included remaining:", min(account["character_limit"], PLAN) - start, flush=True)
    directory.mkdir(exist_ok=False)
    before = start
    try:
        with (directory / "receipts.jsonl").open("x") as receipts:
            for voice, line, file in jobs:
                if check(account, remaining, clock()) != before:
                    raise ValueError("Meter changed")
                audio, ref = request("text-to-speech/" + voice + "?output_format=mp3_44100_128",
                                     {"model_id": MODEL, "text": line})
                with (directory / file).open("xb") as out:
                    out.write(audio)
                account = request(subscription)
                # Usage can arrive late. Read-only polling must never replay TTS.
                for delay in (1, 2, 4):
                    if account["character_count"] != before or request is not api:
                        break
                    time.sleep(delay)
                    account = request(subscription)
                after = account["character_count"]
                timestamp = clock()
                print(json.dumps(dict(file=file, voice=voice, requestId=ref, model=MODEL,
                                      tier=account["tier"], before=before, after=after,
                                      sha256=hashlib.sha256(audio).hexdigest(),
                                      generatedUTC=datetime.fromtimestamp(timestamp, timezone.utc).isoformat())),
                      file=receipts, flush=True)
                remaining -= len(line)
                check(account, remaining, timestamp)
                if after - before != len(line):
                    raise ValueError("Meter mismatch or lag, reconcile before any further spend")
                before = after
        (directory / "manifest.json").write_text(json.dumps(rows, indent=2), encoding="utf8")
    finally:
        try:
            final = request(subscription)
            end = final["character_count"]
            print("Included remaining:", min(final["character_limit"], PLAN) - end)
            print("Credits used after:", end, "account delta:", end - start)
        except Exception:
            print("After balance unknown. Check dashboard before proceeding.")
            raise


def batches(rows, jobs):
    by_file = {job[2]: job for job in jobs}
    for batch in BATCHES:
        part = [row for row in rows if row["batch"] == batch]
        files = dict.fromkeys(row["file"] for row in part)
        yield batch, part, [by_file[file] for file in files]


def split_story(rows, jobs):
    """First two daylight hails per villager and the two initial bell lines.
    Move every alias of each selected recording together to avoid repeat charges.
    """
    chosen = set()
    counts = {}
    for row in rows:
        npc = row["npcId"]
        wanted = "default" if npc == "miners_wife" else "hail:day"
        if row["questState"] == wanted and counts.get(npc, 0) < 2:
            counts[npc] = counts.get(npc, 0) + 1
            chosen.add(row["file"])
    if len(counts) != 12 or len(chosen) != 24:
        raise ValueError("Reconcile the Hearthfen cast before generation")
    for name, selected in (("village", True), ("story-rest", False)):
        yield (name, [r for r in rows if (r["file"] in chosen) == selected],
               [j for j in jobs if (j[2] in chosen) == selected])


def occupied(root, parts):
    names = {name for name, _, _ in parts}
    if "story" in names:
        names.update(("village", "story-rest"))
    elif names.intersection(("village", "story-rest")):
        names.add("story")
    return any((root / name).exists() for name in names)


def estimate(jobs):
    return sum(len(line) for _, line, _ in jobs)


def verify(directory, rows, jobs):
    if json.loads((directory / "manifest.json").read_text(encoding="utf8")) != rows:
        raise ValueError("Manifest differs from reviewed plan")
    receipts = [json.loads(line) for line in (directory / "receipts.jsonl").read_text().splitlines()]
    if len(receipts) != len(jobs) or {p.name for p in directory.glob("*.mp3")} != {j[2] for j in jobs}:
        raise ValueError("Unexpected clip or receipt count")
    for receipt, (voice, line, file) in zip(receipts, jobs):
        stamp = datetime.fromisoformat(receipt["generatedUTC"]).timestamp()
        path = directory / file
        if (receipt["model"] != MODEL or receipt["tier"] != "creator" or receipt["voice"] != voice
                or receipt["file"] != file or receipt["after"] - receipt["before"] != len(line)
                or not START <= stamp < END or receipt["after"] > PLAN
                or hashlib.sha256(path.read_bytes()).hexdigest() != receipt["sha256"]):
            raise ValueError("Invalid generation record for " + file)
        info = json.loads(subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "stream=codec_name,sample_rate,duration",
            "-of", "json", str(path)]))
        stream, = info["streams"]
        if stream["codec_name"] != "mp3" or stream["sample_rate"] != "44100" or not float(stream["duration"]) > 0:
            raise ValueError("Invalid audio for " + file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--generate", action="store_true")
    action.add_argument("--verify", action="store_true", help="check paid outputs with ffprobe offline")
    action.add_argument("--balance", action="store_true", help="read Creator credits without generating")
    parser.add_argument("--batch", choices=(*BATCHES, "village", "story-rest"))
    parser.add_argument("--confirmed-commercial-non-beta", action="store_true")
    action.add_argument("--manifest", action="store_true", help="print offline manifest to stdout")
    args = parser.parse_args()
    rows, jobs = plan()
    groups = list(batches(rows, jobs))
    if args.batch in ("village", "story-rest"):
        groups = split_story(*groups[0][1:])
    parts = [(name, part, clips) for name, part, clips in groups
             if args.batch is None or name == args.batch]
    if args.manifest:
        print(json.dumps([row for _, part, _ in parts for row in part], indent=2))
    else:
        for name, part, clips in parts:
            print(f"{name}: {len(part)} rows, {len(clips)} clips, {estimate(clips)} credits")
        print(f"Full estimate: {len(rows)} rows, {len(jobs)} clips, {estimate(jobs)} credits")
    root = HERE / "paid-batch"
    if args.balance:
        if not os.getenv("ELEVENLABS_API_KEY"):
            parser.error("Missing ELEVENLABS_API_KEY")
        account = api("user/subscription")
        used = check(account, 0, time.time())
        print("Used:", used, "included remaining:", min(account["character_limit"], PLAN) - used)
    if args.verify:
        for name, part, clips in parts:
            verify(root / name, part, clips)
            print(name, "verified")
    if args.generate:
        if args.manifest or not args.confirmed_commercial_non_beta or not os.getenv("ELEVENLABS_API_KEY"):
            parser.error("Need commercial non-Beta confirmation and ELEVENLABS_API_KEY, without --manifest")
        root.mkdir(exist_ok=True)
        if occupied(root, parts):
            parser.error("Output already exists. Check receipts and select only an unstarted batch.")
        # Preflight the entire selected run before the first paid call.
        check(api("user/subscription"), sum(estimate(clips) for _, _, clips in parts), time.time())
        for name, part, clips in parts:
            print("Starting", name, flush=True)
            generate(part, clips, root / name)
