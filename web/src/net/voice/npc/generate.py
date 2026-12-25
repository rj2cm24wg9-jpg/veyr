"""Offline by default. Python 3.11+, standard library. Never import into the browser."""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import urllib.request

ROOT = Path(__file__).resolve().parent
MODEL = "eleven_multilingual_v2"
CAP = 33000

def check(ok, message):
    if not ok:
        raise ValueError(message)

def validate(rows):
    clips = {}
    ids = set()
    for r in rows:
        check(all(isinstance(r.get(k), str) and r[k].strip() for k in
                  ("id", "npc", "name", "role", "profile", "questState", "line", "subtitle")), "missing field")
        check(r["subtitle"] == r["line"] and 0 < r["range"] <= 24, "caption or range")
        check(r["profile"] == r["npc"] and r["id"].startswith(r["npc"]+"."+r["questState"]+".")
              and r["id"] not in ids, "identity")
        ids.add(r["id"])
        key = hashlib.sha256((r["profile"]+"\0"+r["line"]).encode()).hexdigest()[:20]
        check(key == r["clip"], "clip mismatch")
        clips.setdefault(key, r)
    check(clips, "empty manifest")
    return list(clips.values())

def estimate(rows):
    # One credit per character only with the standard, non-multiplied Creator rate.
    return sum(len(r["line"]) for r in rows)

def window(day):
    check("2026-12-24" <= day <= "2027-01-24", "outside approved UTC dates")

def approved(rows, cast, budget):
    cost = estimate(rows)
    check(cost == budget and 0 < cost <= CAP, "estimate changed or over cap")
    for profile in {r["profile"] for r in rows}:
        v = cast[profile]
        check(re.fullmatch("[A-Za-z0-9]{20}", v["voice_id"]) and v["commercial"] is True and
              v["beta"] is False and v["rate"] == 1 and v["evidence"].strip(), "unapproved voice")
    return cost

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def api(path, data=None):
    req = urllib.request.Request("https://api.elevenlabs.io/v1/"+path,
        data=json.dumps(data).encode() if data else None,
        headers={"xi-api-key":os.environ["ELEVENLABS_API_KEY"], "Content-Type":"application/json"})
    return urllib.request.build_opener(NoRedirect).open(req, timeout=60)

def balance(remaining):
    window(dt.datetime.now(dt.timezone.utc).date().isoformat())
    with api("user/subscription") as response:
        s = json.load(response)
    check(s["tier"] == "creator" and s["status"] == "active", "active Creator required")
    check(min(131000, s["character_limit"]) - s["character_count"] >= remaining, "insufficient credits")
    return s["character_count"]

def generate(rows, cast, budget, out):
    remaining = approved(rows, cast, budget)
    check("ELEVENLABS_API_KEY" in os.environ, "missing environment key")
    check(not out.resolve().is_relative_to(ROOT.parents[4]), "output must be outside repository")
    start = before = balance(remaining)
    # Exclusive new directory. Never replay an uncertain charge automatically.
    out.mkdir(mode=0o700, exist_ok=False)
    with (out/"receipts.jsonl").open("x") as ledger:
        def log(**fields):
            ledger.write(json.dumps(dict(utc=dt.datetime.now(dt.timezone.utc).isoformat(), **fields))+"\n")
            ledger.flush()
            os.fsync(ledger.fileno())
        for r in rows:
            voice = cast[r["profile"]]["voice_id"]
            check(before == balance(remaining), "concurrent account spend")
            log(clip=r["clip"], model=MODEL, voice=voice, before=before, status="pending")
            with api("text-to-speech/"+voice+"?output_format=mp3_44100_128",
                     {"model_id":MODEL, "text":r["line"]}) as response:
                audio = response.read()
                check(response.headers.get_content_type()=="audio/mpeg" and audio, "invalid audio")
                request = response.headers.get("request-id")
                charged = response.headers.get("character-cost")
            (out/(r["clip"]+".mp3")).write_bytes(audio)
            after = balance(0)
            log(clip=r["clip"], request=request, delta=after-before, reported=charged, total=after-start)
            check(after-before == len(r["line"]) and (charged is None or int(charged)==after-before),
                  "charge unconfirmed or unexpected, reconcile receipts before continuing")
            remaining -= after-before
            before = after
            print("Confirmed cumulative credits", after-start, flush=True)

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--cast", type=Path)
    p.add_argument("--out", type=Path)
    p.add_argument("--approve-estimate", type=int)
    p.add_argument("--generate", action="store_true")
    args = p.parse_args()
    rows = validate(json.loads((ROOT/"manifest.json").read_text()))
    print(len(rows), "clips,", estimate(rows), "estimated credits at 1x,", CAP, "cap", flush=True)
    if args.generate:
        check(args.cast and args.out, "cast and output required")
        generate(rows, json.loads(args.cast.read_text()), args.approve_estimate, args.out)
    else:
        print("Dry run. Actual spend 0. No provider quote.")
