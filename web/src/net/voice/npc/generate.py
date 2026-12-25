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
CAP, PLAN = 33000, 131000
START, END = (datetime.fromisoformat(day).timestamp() for day in
              ("2026-12-24T00:00:00+00:00", "2027-01-24T00:00:00+00:00"))


def plan():
    source = """import {manifest, voices} from './manifest.ts';
    console.log(JSON.stringify(manifest.map(r => ({...r, voice:voices[r.voiceProfile]}))))"""
    rows = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", source], cwd=HERE,
        env={k: v for k, v in os.environ.items() if k != "ELEVENLABS_API_KEY"}))
    jobs = {}
    for row in rows:
        voice, line = row["voice"], row["line"]
        if not line.strip() or line != row["subtitle"]:
            raise ValueError("Invalid subtitle")
        key = hashlib.sha256(json.dumps([MODEL, voice, line]).encode()).hexdigest()
        row["file"] = key + ".mp3"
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
    if remaining > CAP or used + remaining > min(limit, PLAN):
        raise ValueError("Batch or included plan credits exceeded")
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
    print("Credits used before:", start, flush=True)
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
                after = account["character_count"]
                timestamp = clock()
                print(json.dumps(dict(file=file, voice=voice, requestId=ref, model=MODEL,
                                      tier=account["tier"], before=before, after=after,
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
            end = request(subscription)["character_count"]
            print("Credits used after:", end, "account delta:", end - start)
        except Exception:
            print("After balance unknown. Check dashboard before proceeding.")
            raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--generate", action="store_true")
    parser.add_argument("--confirmed-commercial-non-beta", action="store_true")
    parser.add_argument("--manifest", action="store_true", help="print offline manifest to stdout")
    args = parser.parse_args()
    rows, jobs = plan()
    cost = sum(len(line) for _, line, _ in jobs)
    if args.manifest:
        print(json.dumps(rows, indent=2))
    else:
        print(f"{len(rows)} rows, {len(jobs)} clips, {cost}/{CAP} estimated credits, plan ceiling {PLAN}")
    if cost > CAP:
        parser.error("Batch exceeds cap")
    if args.generate:
        if args.manifest or not args.confirmed_commercial_non_beta or not os.getenv("ELEVENLABS_API_KEY"):
            parser.error("Need commercial non-Beta confirmation and ELEVENLABS_API_KEY, without --manifest")
        generate(rows, jobs, HERE / "paid-batch")
