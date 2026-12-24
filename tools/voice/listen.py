"""VOICE-01: hears every recording back and says how far the words heard are from the words shown, worst first. It finds
the take that says something else; whether a take is any good is for ears. Optional: it needs Python with faster-whisper,
and a model that is already on this machine. Nothing is sent anywhere.

    <python> -I tools/voice/listen.py <folder of a faster-whisper model> [who ...]
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parents[2]
ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split()


def number(n):
    """The model writes 11 where the line says eleven."""
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10 - 2] + (f" {ONES[n % 10]}" if n % 10 else "")
    return str(n)


def words(text):
    text = re.sub(r"\d+", lambda m: number(int(m[0])), text.lower().replace("’", "'").replace("'", ""))
    return re.findall(r"[^\W_]+", text)


def errors(said, heard):
    """The fewest words to add, drop or change to make one the other."""
    row = list(range(len(heard) + 1))
    for i, a in enumerate(said, 1):
        last, row[0] = row[0], i
        for j, b in enumerate(heard, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (a != b))
    return row[-1]


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    rows = json.loads((ROOT / "tools/voice/manifest.json").read_text("utf-8"))
    rows = [r for r in rows if len(sys.argv) == 2 or r["who"] in sys.argv[2:]]
    if not rows:
        sys.exit("Nothing has been recorded yet.")
    model, results = WhisperModel(sys.argv[1], device="cpu", compute_type="int8"), []
    for r in rows:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", ROOT / "web/public" / r["files"][0], "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], stdout=subprocess.PIPE, check=True).stdout
        heard = " ".join(s.text.strip() for s in model.transcribe(np.frombuffer(raw, np.float32), language="en", beam_size=5, condition_on_previous_text=False)[0])
        said = words(r["text"])
        results.append((errors(said, words(heard)) / len(said), r, heard))
    for rate, r, heard in sorted(results, key=lambda x: -x[0]):
        print(f"{rate:4.0%}  {r['who']}/{r['key']}-{r['version']}  {r['text']}" + (f"\n      heard: {heard}" if rate else ""))
    print(f"\n{len(results)} recordings, {sum(x[0] for x in results) / len(results):.0%} of words misheard. Names and dialect words are often misheard when the take is good.")


main()
