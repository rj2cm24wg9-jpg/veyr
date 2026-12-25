"""Give a take its word timings when ElevenLabs sent none (it leaves them out of passages longer than about 800 characters).

    python3 tools/npc-voice/align.py <takes.json> <model folder>      fills in every missing "words", in place

Fits the text we already know to the sound (CTC forced alignment), so it cannot skip or mishear a line. The model folder
holds model.onnx and vocab.json of wav2vec2-base-960h (Apache-2.0, huggingface.co/Xenova/wav2vec2-base-960h).
Needs ffmpeg, numpy and onnxruntime. Runs on this machine only and costs nothing.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

RATE, STEP = 16000, 0.02
NUMBERS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen".split()


def letters(word):
    word = re.sub(r"\d+", lambda m: NUMBERS[int(m[0])], word).replace("’", "'")
    return re.sub(r"[^A-Z']", "", word.upper())


def sound(url):
    raw = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", url, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32)


def fit(logp, tokens):
    """the frame span of every token on the likeliest path that says all of them in order"""
    states = np.zeros(2 * len(tokens) + 1, int)
    states[1::2] = tokens
    n, frames = len(states), len(logp)
    can_skip = np.zeros(n, bool)
    can_skip[3::2] = states[3::2] != states[1:-2:2]
    score = np.full(n, -np.inf)
    score[:2] = logp[0, states[:2]]
    back = np.zeros((frames, n), np.int8)
    for t in range(1, frames):
        one = np.concatenate([[-np.inf], score[:-1]])
        two = np.where(can_skip, np.concatenate([[-np.inf] * 2, score[:-2]]), -np.inf)
        choice = np.stack([score, one, two])
        back[t] = choice.argmax(0)
        score = choice.max(0) + logp[t, states]
    s = n - 1 if score[-1] > score[-2] else n - 2
    span = {}
    for t in range(frames - 1, -1, -1):
        if s % 2:
            span[s // 2] = (t, span.get(s // 2, (t, t))[1])
        s -= int(back[t, s])
    return [span[i] for i in range(len(tokens))]


def align(take, model, vocab):
    pcm = sound(take["url"])
    logits = model.run(None, {"input_values": ((pcm - pcm.mean()) / (pcm.std() + 1e-7))[None]})[0][0]
    logp = logits - np.logaddexp.reduce(logits, axis=1, keepdims=True)
    words = take["prompt"].split()
    tokens, owner = [], []
    for i, word in enumerate(words):
        for c in letters(word) + "|":
            tokens.append(vocab[c])
            owner.append(i if c != "|" else -1)
    at = [None] * len(words)
    for i, (a, b) in zip(owner, fit(logp, tokens)):
        if i >= 0:
            at[i] = (at[i][0] if at[i] else a * STEP, (b + 1) * STEP)
    for i, x in enumerate(at):  # a lone dash has no sound
        at[i] = x or (at[i - 1][1], at[i - 1][1])

    # the letters are found at their peaks, so between two lines widen to where the sound really stops and starts
    hop = RATE // 100
    n = len(pcm) // hop
    level = np.sqrt((pcm[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)
    still = level < max(0.0012, np.percentile(level, 90) * 0.05)
    i, shortest = 0, 9.0
    for line in [s for s in take["prompt"].split("\n\n") if s.strip()][:-1]:
        i += len(line.split())
        lo, hi = round(at[i - 1][1] * 100), min(n, round(at[i][0] * 100) + 4)
        edges = np.flatnonzero(np.diff(np.concatenate([[0], still[lo:hi].astype(int), [0]])))
        runs = list(zip(edges[::2], edges[1::2]))
        if runs:
            a, b = max(runs, key=lambda r: r[1] - r[0])
        else:  # a breath fills the gap: take its quietest moment
            a = b = int(np.argmin(level[lo:hi])) if hi > lo else 0
        a, b = (lo + a) / 100, (lo + b) / 100
        shortest = min(shortest, b - a)
        at[i - 1], at[i] = (min(at[i - 1][0], a), a), (b, max(at[i][1], b))
    print(f"{take['id']}: shortest pause between lines {shortest:.2f}s", flush=True)
    return [{"text": w, "type": "word", "start": round(float(s), 3), "end": round(float(e), 3)} for w, (s, e) in zip(words, at)]


def main(path, folder):
    import onnxruntime as ort

    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    model = ort.InferenceSession(str(Path(folder) / "model.onnx"), options)
    vocab = json.loads((Path(folder) / "vocab.json").read_text())
    takes = json.loads(Path(path).read_text())
    for take in takes:
        if not take.get("words"):
            take["words"] = align(take, model, vocab)
            Path(path).write_text(json.dumps(takes))


if __name__ == "__main__":
    main(*sys.argv[1:])
