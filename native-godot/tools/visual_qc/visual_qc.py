#!/usr/bin/env python3
"""Automated visual QC for Veyrmarch (Godot, Xbox first).

Capture repeatable pictures/recordings of the real game with the existing shot
scenes, describe them in a manifest, and compare two runs picture by picture.

Offline software rendering (xvfb + lavapipe) gives pictures and draw/triangle
COUNTS only. Its timings are never performance; real-time frame rate is judged
on a named console/GPU, separately.

Stdlib only, so it runs anywhere python3 does (CI included). PNG support is
8/16-bit grey, grey+alpha, RGB, RGBA, palette, non-interlaced: what Godot's
save_png and --write-movie produce.

  visual_qc.py list
  visual_qc.py capture --out DIR [--suite world,fight] [--category combat]
                       [--preset performance|balanced|quality] [--shots-json F]
  visual_qc.py record  --out DIR --scene res://tests/fight/shots/fight_shots.tscn
                       [--frames 600] [--fps 30] [--sample-every 30] [-- args...]
  visual_qc.py manifest DIR          # (re)build manifest.json + contact sheet
  visual_qc.py compare OLD NEW [--out DIR] [--max-changed-pct 2.0]
                       [--fail-on-added] [--fail-on-removed] [--fail-on-black]
  visual_qc.py findings COMPARE_JSON [--out findings.json]
"""
import argparse
import hashlib
from datetime import datetime, timezone
import html
import json
import os
import re
import struct
import subprocess
import sys
import tempfile
import time
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
NATIVE = HERE.parents[1]          # native-godot/
ROOT = NATIVE.parent              # repo root
CATALOG = HERE / "catalog.json"
BLACK_LUM = 8                     # luminance below this counts as black
CHANGE_DELTA = 16                 # per-channel delta that counts as changed


# ---------------------------------------------------------------- PNG codec
def read_png(path):
    """Return (width, height, rgb_bytes). Raises ValueError on unsupported PNGs."""
    data = Path(path).read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path}: not a PNG")
    pos, idat, plte, trns = 8, b"", None, None
    width = height = depth = ctype = interlace = None
    while pos < len(data):
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        kind, chunk = data[pos + 4:pos + 8], data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if kind == b"IHDR":
            width, height, depth, ctype, _c, _f, interlace = struct.unpack(">IIBBBBB", chunk)
        elif kind == b"PLTE":
            plte = chunk
        elif kind == b"tRNS":
            trns = chunk
        elif kind == b"IDAT":
            idat += chunk
        elif kind == b"IEND":
            break
    if interlace:
        raise ValueError(f"{path}: interlaced PNG not supported")
    if depth not in (8, 16):
        raise ValueError(f"{path}: bit depth {depth} not supported")
    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}.get(ctype)
    if channels is None:
        raise ValueError(f"{path}: colour type {ctype} not supported")
    raw = zlib.decompress(idat)
    step = channels * (depth // 8)
    stride = width * step
    out = bytearray(height * stride)
    prev = bytearray(stride)
    p = 0
    for y in range(height):
        filt = raw[p]; p += 1
        line = bytearray(raw[p:p + stride]); p += stride
        if filt == 1:
            for i in range(step, stride):
                line[i] = (line[i] + line[i - step]) & 0xFF
        elif filt == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif filt == 3:
            for i in range(stride):
                left = line[i - step] if i >= step else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif filt == 4:
            for i in range(stride):
                a = line[i - step] if i >= step else 0
                b = prev[i]
                c = prev[i - step] if i >= step else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pred = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pred) & 0xFF
        elif filt != 0:
            raise ValueError(f"{path}: bad PNG filter {filt}")
        out[y * stride:(y + 1) * stride] = line
        prev = line
    if depth == 16:  # keep the high byte of each sample
        out = bytearray(out[0::2])
        step = channels
    rgb = bytearray(width * height * 3)
    if ctype == 2:
        rgb[:] = out
    elif ctype == 6:
        for i in range(width * height):
            rgb[i * 3:i * 3 + 3] = out[i * 4:i * 4 + 3]
    elif ctype == 0:
        for i in range(width * height):
            rgb[i * 3:i * 3 + 3] = bytes((out[i],)) * 3
    elif ctype == 4:
        for i in range(width * height):
            rgb[i * 3:i * 3 + 3] = bytes((out[i * 2],)) * 3
    elif ctype == 3:
        if plte is None:
            raise ValueError(f"{path}: palette PNG without PLTE")
        for i in range(width * height):
            j = out[i] * 3
            rgb[i * 3:i * 3 + 3] = plte[j:j + 3]
    return width, height, bytes(rgb)


def write_png(path, width, height, rgb):
    def chunk(kind, payload):
        c = struct.pack(">I", len(payload)) + kind + payload
        return c + struct.pack(">I", zlib.crc32(kind + payload) & 0xFFFFFFFF)
    stride = width * 3
    raw = b"".join(b"\x00" + rgb[y * stride:(y + 1) * stride] for y in range(height))
    Path(path).write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 6))
        + chunk(b"IEND", b""))


# ------------------------------------------------------------------ analysis
def image_stats(path):
    width, height, rgb = read_png(path)
    n = width * height
    sr = sg = sb = black = white = 0
    lum_sum = lum_sq = 0
    for i in range(0, len(rgb), 3):
        r, g, b = rgb[i], rgb[i + 1], rgb[i + 2]
        sr += r; sg += g; sb += b
        lum = (r * 299 + g * 587 + b * 114) // 1000
        lum_sum += lum; lum_sq += lum * lum
        if lum < BLACK_LUM:
            black += 1
        elif lum > 247:
            white += 1
    mean_lum = lum_sum / n
    lum_std = max(0.0, lum_sq / n - mean_lum * mean_lum) ** 0.5
    return {
        "width": width, "height": height,
        "bytes": Path(path).stat().st_size,
        "sha256": hashlib.sha256(Path(path).read_bytes()).hexdigest(),
        "mean_rgb": [round(sr / n, 1), round(sg / n, 1), round(sb / n, 1)],
        "black_pct": round(100.0 * black / n, 2),
        "white_pct": round(100.0 * white / n, 2),
        # low stddev = near-uniform frame (grey void while a shot scene
        # disables 3D waiting, loading screen, black frame)
        "lum_std": round(lum_std, 2),
    }


def diff_images(old_path, new_path, heatmap_path=None, stride=1, masks=()):
    """Pixel difference between two PNGs. Returns a JSON-able dict.

    Byte-identical files short-circuit on sha256 (no decode). stride>1 samples
    every stride-th pixel in both axes for a fast estimate; the result says
    so, and a heatmap is only written for a full (stride=1) diff. masks are
    (x, y, w, h) rectangles skipped entirely — for overlays that legitimately
    differ every run (the shots' speed readout), never for hiding a change.
    """
    if hashlib.sha256(Path(old_path).read_bytes()).digest() == \
            hashlib.sha256(Path(new_path).read_bytes()).digest():
        return {"status": "identical", "mean_abs_delta": 0.0,
                "changed_pct": 0.0, "max_delta": 0, "identical_bytes": True}
    ow, oh, orgb = read_png(old_path)
    nw, nh, nrgb = read_png(new_path)
    if (ow, oh) != (nw, nh):
        return {"status": "resized", "old_size": [ow, oh], "new_size": [nw, nh]}
    stride = max(1, stride)
    total = changed = peak = sampled = 0
    heat = bytearray(ow * oh * 3) if (heatmap_path and stride == 1) else None
    for y in range(0, oh, stride):
        row = y * ow
        for x in range(0, ow, stride):
            if any(mx <= x < mx + mw and my <= y < my + mh
                   for mx, my, mw, mh in masks):
                continue
            i = row + x
            j = i * 3
            d = max(abs(orgb[j] - nrgb[j]), abs(orgb[j + 1] - nrgb[j + 1]),
                    abs(orgb[j + 2] - nrgb[j + 2]))
            total += d
            sampled += 1
            if d > peak:
                peak = d
            if d > CHANGE_DELTA:
                changed += 1
            if heat is not None:
                v = min(255, d * 4)
                heat[j:j + 3] = bytes((v, v // 3, 0))
    if heat is not None:
        write_png(heatmap_path, ow, oh, bytes(heat))
    if sampled == 0:
        return {"status": "identical", "mean_abs_delta": 0.0,
                "changed_pct": 0.0, "max_delta": 0, "all_masked": True}
    result = {
        "status": "identical" if peak == 0 else "changed",
        "mean_abs_delta": round(total / sampled, 3),
        "changed_pct": round(100.0 * changed / sampled, 3),
        "max_delta": peak,
    }
    if stride > 1:
        result["sampled_stride"] = stride
    if masks:
        result["masked_rects"] = [list(m) for m in masks]
    return result


def png_files(folder):
    folder = Path(folder)
    return sorted(p.relative_to(folder).as_posix()
                  for p in folder.rglob("*.png") if p.is_file())


def git_info():
    def run(*args):
        try:
            return subprocess.run(["git", "-C", str(ROOT), *args],
                                  capture_output=True, text=True, timeout=20).stdout.strip()
        except Exception:
            return ""
    return {"commit": run("rev-parse", "HEAD"), "branch": run("branch", "--show-current"),
            "dirty": bool(run("status", "--porcelain"))}


def build_manifest(folder, extra=None):
    folder = Path(folder)
    images = {}
    for rel in png_files(folder):
        if rel.startswith(("diff/", "frames/")):
            continue  # recording frames are counted, sampled frames are pictured
        try:
            images[rel] = image_stats(folder / rel)
        except ValueError as exc:
            images[rel] = {"error": str(exc)}
    manifest = {
        "tool": "visual_qc", "version": 1,
        "created_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "git": git_info(),
        "note": "offline software render: pictures and counts only, timings are not performance",
        "images": images,
    }
    if extra:
        manifest.update(extra)
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n")
    write_contact_sheet(folder, manifest)
    return manifest


def write_contact_sheet(folder, manifest):
    folder = Path(folder)
    cards = []
    for rel, st in sorted(manifest["images"].items()):
        meta = "error" if "error" in st else (
            f"{st['width']}x{st['height']} · black {st['black_pct']}% · "
            f"mean {st['mean_rgb']}")
        flag = ' class="bad"' if st.get("black_pct", 0) > 98 else ""
        cards.append(f'<figure{flag}><img loading="lazy" src="{html.escape(rel)}">'
                     f"<figcaption>{html.escape(rel)}<br>{html.escape(meta)}</figcaption></figure>")
    git = manifest.get("git", {})
    page = ("<!doctype html><meta charset=utf-8><title>Visual QC contact sheet</title>"
            "<style>body{font:14px system-ui;background:#17130f;color:#e8ddc9}"
            ".grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:12px}"
            "figure{margin:0}img{width:100%;display:block;background:#000}"
            ".bad{outline:3px solid #c0392b}figcaption{padding:4px 2px;color:#b8a888}</style>"
            f"<h1>Visual QC — {html.escape(str(git.get('branch','')))} "
            f"{html.escape(str(git.get('commit',''))[:12])}</h1>"
            f"<p>{html.escape(manifest.get('created_utc',''))} · {len(cards)} pictures · "
            "offline render, counts only, not performance</p>"
            f"<div class=grid>{''.join(cards)}</div>")
    (folder / "contact-sheet.html").write_text(page)


# ------------------------------------------------------------------- capture
def load_catalog():
    return json.loads(CATALOG.read_text())


def godot_binary(explicit=None):
    if explicit:
        return explicit
    if os.environ.get("GODOT"):
        return os.environ["GODOT"]
    out = subprocess.run([str(NATIVE / "tools" / "engine.sh")],
                         capture_output=True, text=True, check=True)
    return out.stdout.strip()


def run_godot(godot, scene, user_args, timeout, fixed_fps=None, resolution=None,
              movie=None, quit_after=None):
    cmd = []
    if not os.environ.get("DISPLAY"):
        cmd += ["xvfb-run", "-a"]
    cmd += [godot, "--path", str(NATIVE)]
    if fixed_fps:
        cmd += ["--fixed-fps", str(fixed_fps)]
    if resolution:
        cmd += ["--resolution", resolution]
    if movie:
        cmd += ["--write-movie", str(movie), "--disable-vsync"]
    if quit_after:
        cmd += ["--quit-after", str(quit_after)]
    cmd += [scene, "--", *user_args]
    env = dict(os.environ)
    with tempfile.TemporaryDirectory(prefix="visual-qc-user-") as data:
        env["XDG_DATA_HOME"] = data
        started = time.time()
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True,
                                  timeout=timeout, env=env)
            return {"cmd": cmd, "exit": proc.returncode,
                    "seconds": round(time.time() - started, 1),
                    "log": proc.stdout + proc.stderr}
        except subprocess.TimeoutExpired as exc:
            log = (exc.stdout or b"").decode(errors="replace") if isinstance(exc.stdout, bytes) else (exc.stdout or "")
            return {"cmd": cmd, "exit": "timeout",
                    "seconds": round(time.time() - started, 1), "log": log}


# Exact engine lines an offline xvfb/software-render run always prints while
# still producing correct pictures (proven 27 Dec 2026: Vulkan surface missing
# under xvfb, so it falls back to OpenGL 3 on llvmpipe; no audio device).
# They are recorded as warnings, never silently dropped. SCRIPT ERROR and
# Parse Error always fail, as does any other ERROR line.
BENIGN_OFFLINE = (
    "ERROR: Required Vulkan instance extension VK_KHR_surface not found.",
    'ERROR: Condition "err != OK" is true. Returning: err',
    'ERROR: Condition "status < 0" is true. Returning: ERR_CANT_OPEN',
)
# exit-time resource leaks on a scene that quit itself (count varies);
# recorded as warnings so a growing leak is still visible in manifests
BENIGN_SUFFIXES = (" resources still in use at exit (run with --verbose for details).",)


def classify_log(log):
    errors, warnings = [], []
    for line in log.splitlines():
        if "SCRIPT ERROR" in line or "Parse Error" in line:
            errors.append(line)
        elif line.startswith("ERROR"):
            benign = line.strip() in BENIGN_OFFLINE or line.strip().endswith(BENIGN_SUFFIXES)
            (warnings if benign else errors).append(line)
        elif line.startswith("WARNING"):
            warnings.append(line)
    return errors, warnings


def parse_renderer(log):
    """Which renderer actually drew the pictures (never assume Forward+)."""
    m = re.search(r"OpenGL API .*|Vulkan API .*", log)
    device = re.search(r"(llvmpipe[^\n;]*|lavapipe[^\n;]*)", log)
    return {"api": m.group(0).strip() if m else "unknown",
            "device": device.group(1).strip() if device else "unknown",
            "fell_back_to_opengl": "switching to OpenGL" in log}


DRAW_LINE = re.compile(r"(\S+), (\w+): seen (\d+) draw calls (\d+) triangles, "
                       r"shadows (\d+) draw calls (\d+) triangles, HUD (\d+) draw calls, nodes (\d+)")


def parse_counts(log):
    counts = {}
    for m in DRAW_LINE.finditer(log):
        counts[m.group(1)] = {
            "preset": m.group(2), "draw_calls": int(m.group(3)),
            "triangles": int(m.group(4)), "shadow_draw_calls": int(m.group(5)),
            "shadow_triangles": int(m.group(6)), "hud_draw_calls": int(m.group(7)),
            "nodes": int(m.group(8))}
    return counts


def cmd_capture(args):
    catalog = load_catalog()
    suites = catalog["suites"]
    if args.suite:
        wanted = set(args.suite.split(","))
        suites = [s for s in suites if s["name"] in wanted]
        missing = wanted - {s["name"] for s in suites}
        if missing:
            print(f"unknown suite(s): {', '.join(sorted(missing))}", file=sys.stderr)
            return 2
    if args.category:
        suites = [s for s in suites if s["category"] == args.category]
    out = Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    godot = godot_binary(args.godot)
    version = subprocess.run([godot, "--version"], capture_output=True, text=True).stdout.strip()
    results, failures = {}, 0
    if args.resume and (out / "manifest.json").exists():
        try:
            results = json.loads((out / "manifest.json").read_text()).get("suites", {})
        except (ValueError, OSError):
            results = {}
    for suite in suites:
        done = results.get(suite["name"], {})
        if args.resume and done.get("exit") == 0 and done.get("pictures") \
                and not done.get("errors"):
            print(f"resume: {suite['name']} already captured "
                  f"({done['pictures']} pictures), skipping")
            continue
        if suite.get("needs_file") and not args.shots_json:
            print(f"skip {suite['name']}: needs --shots-json")
            results[suite["name"]] = {"skipped": "needs --shots-json"}
            continue
        folder = out / suite["name"]
        folder.mkdir(exist_ok=True)
        shots_json = args.shots_json or (
            str(HERE / suite["default_shots"]) if suite.get("default_shots") else "")
        user_args = [str(folder)] + [
            a.replace("{preset}", args.preset).replace(
                "{shots_json}", str(Path(shots_json).resolve()) if shots_json else "")
            for a in suite["args"]]
        print(f"capture {suite['name']} ({suite['category']}) ...", flush=True)
        res = run_godot(godot, suite["scene"], user_args, suite["timeout"],
                        fixed_fps=suite.get("fixed_fps"),
                        resolution=suite.get("resolution"))
        (out / f"{suite['name']}.log").write_text(res["log"])
        shots = png_files(folder)
        errors, warnings = classify_log(res["log"])
        ok = res["exit"] == 0 and shots and not errors
        failures += 0 if ok else 1
        results[suite["name"]] = {
            "category": suite["category"], "scene": suite["scene"],
            "exit": res["exit"], "seconds_offline": res["seconds"],
            "pictures": len(shots), "errors": errors[:10],
            "warnings": warnings[:10], "renderer": parse_renderer(res["log"]),
            "counts": parse_counts(res["log"])}
        print(f"  {'ok' if ok else 'FAILED'}: {len(shots)} pictures, exit {res['exit']}"
              f"{', ' + errors[0] if errors else ''}")
        # manifest after every suite, so a killed run can --resume
        build_manifest(out, {"engine": version, "preset": args.preset,
                             "suites": results})
    manifest = build_manifest(out, {"engine": version, "preset": args.preset,
                                    "suites": results})
    black = [r for r, s in manifest["images"].items() if s.get("black_pct", 0) > 98]
    print(f"{len(manifest['images'])} pictures, manifest + contact sheet in {out}")
    if black:
        print(f"WARNING near-black: {', '.join(black)}")
    return 1 if failures else 0


def cmd_record(args):
    if args.target:
        targets = {t["name"]: t for t in load_catalog().get("recordings", [])}
        if args.target not in targets:
            print(f"unknown recording target: {args.target} "
                  f"(have: {', '.join(sorted(targets))})", file=sys.stderr)
            return 2
        t = targets[args.target]
        args.scene = args.scene or t["scene"]
        args.frames = t.get("frames", args.frames)
        args.fps = t.get("fps", args.fps)
        args.sample_every = t.get("sample_every", args.sample_every)
        args.timeout = t.get("timeout", args.timeout)
        args.scene_args = list(t.get("scene_args", [])) + list(args.scene_args or [])
        print(f"record target {args.target} ({t['category']}): {t.get('note', '')}")
    if not args.scene:
        print("record needs --scene or --target", file=sys.stderr)
        return 2
    out = Path(args.out).resolve()
    frames = out / "frames"
    frames.mkdir(parents=True, exist_ok=True)
    godot = godot_binary(args.godot)
    version = subprocess.run([godot, "--version"], capture_output=True, text=True).stdout.strip()
    # Godot numbers PNG movie frames from the given name: frame00000000.png ...
    movie = frames / "frame.png"
    user_args = [str(out)] + list(args.scene_args or [])
    res = run_godot(godot, args.scene, user_args, args.timeout,
                    fixed_fps=args.fps, resolution=args.resolution,
                    movie=movie, quit_after=args.frames)
    (out / "record.log").write_text(res["log"])
    shot = sorted(frames.glob("*.png"))
    sampled = out / "sampled"
    sampled.mkdir(exist_ok=True)
    picks = shot[::max(1, args.sample_every)]
    if shot and shot[-1] not in picks:
        picks.append(shot[-1])
    for i, frame in enumerate(picks):
        (sampled / f"{i:03d}_{frame.name}").write_bytes(frame.read_bytes())
    uniform = [f.name for f in picks
               if image_stats(f).get("lum_std", 99) < 12]
    manifest = build_manifest(out, {
        "engine": version, "recording": {
            "target": args.target, "scene": args.scene, "fps": args.fps,
            "frames_written": len(shot),
            "uniform_sampled_frames": uniform,
            "uniform_sampled_pct": round(100.0 * len(uniform) / len(picks), 1)
            if picks else None,
            "sampled_every": args.sample_every, "exit": res["exit"],
            "renderer": parse_renderer(res["log"]),
            "errors": classify_log(res["log"])[0][:10],
            "seconds_offline": res["seconds"]}})
    print(f"{len(shot)} frames, {len(picks)} sampled, exit {res['exit']}, "
          f"{len(manifest['images'])} pictures in manifest: {out}")
    return 0 if res["exit"] == 0 and shot else 1


# ------------------------------------------------------------------- compare
def cmd_compare(args):
    args.masks = []
    for spec in args.mask or []:
        try:
            rect = tuple(int(v) for v in spec.split(","))
            assert len(rect) == 4
        except (ValueError, AssertionError):
            print(f"bad --mask {spec!r}: want x,y,w,h", file=sys.stderr)
            return 2
        args.masks.append(rect)
    old, new = Path(args.old).resolve(), Path(args.new).resolve()
    out = Path(args.out).resolve() if args.out else new / "compare"
    (out / "diff").mkdir(parents=True, exist_ok=True)
    old_files, new_files = set(png_files(old)), set(png_files(new))
    # a run's own compare output is not part of the run
    old_files = {f for f in old_files if not f.startswith(("compare/", "diff/"))}
    new_files = {f for f in new_files if not f.startswith(("compare/", "diff/"))}
    rows, summary = {}, {"identical": 0, "changed": 0, "resized": 0,
                         "added": sorted(new_files - old_files),
                         "removed": sorted(old_files - new_files)}
    for rel in sorted(old_files & new_files):
        heat = out / "diff" / rel
        heat.parent.mkdir(parents=True, exist_ok=True)
        row = diff_images(old / rel, new / rel, heat, stride=args.stride,
                          masks=args.masks)
        if row["status"] == "identical":
            heat.unlink(missing_ok=True)
        rows[rel] = row
        summary[row["status"]] += 1
    # near-black from the run's own manifest where it has one (no re-decode)
    manifest_images = {}
    manifest_path = new / "manifest.json"
    if manifest_path.exists():
        try:
            manifest_images = json.loads(manifest_path.read_text()).get("images", {})
        except (ValueError, OSError):
            manifest_images = {}
    black = []
    for rel in sorted(new_files):
        known = manifest_images.get(rel, {})
        if "black_pct" in known:
            if known["black_pct"] > 98:
                black.append(rel)
            continue
        try:
            if image_stats(new / rel)["black_pct"] > 98:
                black.append(rel)
        except ValueError:
            pass
    report = {"old": str(old), "new": str(new), "summary": summary,
              "near_black_new": black, "pictures": rows,
              "gate": {"max_changed_pct": args.max_changed_pct,
                       "stride": args.stride, "masks": args.masks},
              "created_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    (out / "compare.json").write_text(json.dumps(report, indent=1) + "\n")
    write_compare_html(out, old, new, report)
    over = {r: v["changed_pct"] for r, v in rows.items()
            if v.get("changed_pct", 0) > args.max_changed_pct}
    print(f"identical {summary['identical']}, changed {summary['changed']}, "
          f"resized {summary['resized']}, added {len(summary['added'])}, "
          f"removed {len(summary['removed'])}, near-black {len(black)}")
    for rel, pct in sorted(over.items(), key=lambda kv: -kv[1]):
        print(f"  over {args.max_changed_pct}%: {rel} {pct}% pixels changed")
    print(f"report: {out / 'compare.html'}")
    failed = bool(over) or summary["resized"] > 0
    failed |= bool(summary["added"]) and args.fail_on_added
    failed |= bool(summary["removed"]) and args.fail_on_removed
    failed |= bool(black) and args.fail_on_black
    return 1 if failed else 0


def write_compare_html(out, old, new, report):
    def rel_link(base, rel):
        return html.escape(os.path.relpath(base / rel, out))
    cards = []
    order = sorted(report["pictures"].items(),
                   key=lambda kv: -kv[1].get("changed_pct", 0))
    for rel, row in order:
        if row["status"] == "identical":
            continue
        heat = f'<img loading="lazy" src="{rel_link(out, "diff/" + rel)}">' \
            if row["status"] == "changed" else ""
        cards.append(
            f"<section><h2>{html.escape(rel)} — {html.escape(json.dumps(row))}</h2>"
            f'<div class=row><figure><img loading="lazy" src="{rel_link(old, rel)}">'
            f"<figcaption>before</figcaption></figure>"
            f'<figure><img loading="lazy" src="{rel_link(new, rel)}">'
            f"<figcaption>after</figcaption></figure>"
            f"<figure>{heat}<figcaption>difference x4</figcaption></figure></div></section>")
    s = report["summary"]
    page = ("<!doctype html><meta charset=utf-8><title>Visual QC compare</title>"
            "<style>body{font:14px system-ui;background:#17130f;color:#e8ddc9}"
            ".row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}"
            "figure{margin:0}img{width:100%;display:block;background:#000}"
            "figcaption{color:#b8a888;padding:3px}</style>"
            f"<h1>Before / after / difference</h1><p>identical {s['identical']} · "
            f"changed {s['changed']} · resized {s['resized']} · "
            f"added {len(s['added'])} · removed {len(s['removed'])} · "
            f"near-black {len(report['near_black_new'])}</p>"
            + "".join(cards))
    (out / "compare.html").write_text(page)


def cmd_findings(args):
    report = json.loads(Path(args.compare_json).read_text())
    findings = []
    for rel, row in sorted(report["pictures"].items()):
        if row["status"] == "identical":
            continue
        findings.append({
            "picture": rel, "change": row, "verdict": "unreviewed",
            "category": "", "severity": "", "what_is_wrong": "",
            "correction": "", "owner_lane": "", "verify_with": rel,
            "status": "open"})
    for rel in report["summary"]["removed"]:
        findings.append({"picture": rel, "change": {"status": "removed"},
                         "verdict": "unreviewed", "category": "", "severity": "",
                         "what_is_wrong": "", "correction": "", "owner_lane": "",
                         "verify_with": rel, "status": "open"})
    out = Path(args.out or "findings.json")
    provenance = {
        "compare_json": str(Path(args.compare_json).resolve()),
        "old_run": report.get("old", ""), "new_run": report.get("new", ""),
        "gate": report.get("gate", {}),
        "compared_utc": report.get("created_utc", ""),
        "recorded_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "method": "capture -> compare -> vision inspection -> finding -> "
                  "owner correction -> re-capture compare (verify_with picture)",
    }
    out.write_text(json.dumps({"provenance": provenance, "findings": findings},
                              indent=1) + "\n")
    print(f"{len(findings)} finding(s) to review -> {out}")
    return 0


# ------------------------------------------------------------------ baseline
def baseline_index(run_folder, name, gate_pct):
    """A small committable index of a run: identity + per-picture hashes.

    Pictures themselves never enter the repo (BASELINES.md); this index is
    what a later run is checked against when the pictures are elsewhere.
    """
    folder = Path(run_folder)
    manifest_path = folder / "manifest.json"
    if not manifest_path.exists():
        build_manifest(folder)
    manifest = json.loads(manifest_path.read_text())
    suites = {}
    for suite, info in manifest.get("suites", {}).items():
        suites[suite] = {"exit": info.get("exit"), "pictures": info.get("pictures"),
                         "errors": info.get("errors", []),
                         "renderer": info.get("renderer", {}),
                         "counts": info.get("counts", {})}
    return {
        "tool": "visual_qc", "index_version": 1, "name": name,
        "created_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "git": manifest.get("git", {}), "engine": manifest.get("engine", ""),
        "preset": manifest.get("preset", ""), "gate_pct": gate_pct,
        "suites": suites,
        "images": {rel: {k: v[k] for k in
                         ("width", "height", "sha256", "mean_rgb", "black_pct",
                          "lum_std")
                         if k in v}
                   for rel, v in manifest.get("images", {}).items()},
    }


def cmd_baseline(args):
    index = baseline_index(args.run, args.name, args.gate_pct)
    out = Path(args.out or f"baselines/{args.name}.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists() and not args.force:
        print(f"{out} exists; baselines are never overwritten "
              f"(new name, or --force if it was never used)", file=sys.stderr)
        return 2
    out.write_text(json.dumps(index, indent=1) + "\n")
    print(f"baseline index {args.name}: {len(index['images'])} pictures, "
          f"commit {index['git'].get('commit', '')[:12]}, gate {args.gate_pct}% -> {out}")
    return 0


def check_index(index, run_folder):
    """Hash-level check of a run against a baseline index (no pixel diff)."""
    folder = Path(run_folder)
    manifest_path = folder / "manifest.json"
    if not manifest_path.exists():
        build_manifest(folder)
    manifest = json.loads(manifest_path.read_text())
    images = manifest.get("images", {})
    rows = {}
    for rel, want in sorted(index["images"].items()):
        got = images.get(rel)
        if got is None:
            rows[rel] = "missing"
        elif got.get("sha256") == want.get("sha256"):
            rows[rel] = "identical"
        elif (got.get("width"), got.get("height")) != (want.get("width"), want.get("height")):
            rows[rel] = "resized"
        else:
            rows[rel] = "changed"
    added = sorted(set(images) - set(index["images"]))
    return {"baseline": index["name"], "pictures": rows, "added": added,
            "preset_match": manifest.get("preset", "") == index.get("preset", "")}


def cmd_check_index(args):
    index = json.loads(Path(args.index).read_text())
    result = check_index(index, args.run)
    counts = {}
    for status in result["pictures"].values():
        counts[status] = counts.get(status, 0) + 1
    print(f"baseline {result['baseline']}: " +
          ", ".join(f"{k} {v}" for k, v in sorted(counts.items())) +
          f", added {len(result['added'])}, preset match {result['preset_match']}")
    for rel, status in result["pictures"].items():
        if status != "identical":
            print(f"  {status}: {rel}")
    print("hash check only; run compare against the baseline pictures for pixel detail")
    return 1 if counts.get("missing") or counts.get("resized") else 0


def count_rows(old_folder, new_folder):
    """Draw/triangle counts per picture from two runs' manifests.

    Counts only: offline software-render seconds are never performance.
    """
    def counts(folder):
        manifest = json.loads((Path(folder) / "manifest.json").read_text())
        rows = {}
        for suite, info in manifest.get("suites", {}).items():
            for shot, c in info.get("counts", {}).items():
                rows[f"{suite}/{shot}"] = c
        return manifest.get("preset", ""), rows
    old_preset, old = counts(old_folder)
    new_preset, new = counts(new_folder)
    rows = []
    for key in sorted(set(old) | set(new)):
        o, n = old.get(key, {}), new.get(key, {})
        rows.append({"picture": key,
                     "old_draw_calls": o.get("draw_calls"),
                     "new_draw_calls": n.get("draw_calls"),
                     "old_triangles": o.get("triangles"),
                     "new_triangles": n.get("triangles")})
    return {"old_preset": old_preset, "new_preset": new_preset, "rows": rows}


def validate_recordings(index, runs_dir):
    """Check a recordings index against the run folders it claims.

    Returns (problems, flags): problems fail validation (missing manifest,
    nonzero exit, frame/sample mismatch, errors); flags are honest caveats
    that must stay visible (uniform/waiting frames, blocked recordings).
    """
    problems, flags = [], []
    runs = Path(runs_dir)
    for name, entry in index.get("recordings", {}).items():
        if entry.get("status") == "blocked":
            flags.append(f"{name}: BLOCKED - {entry.get('reason', 'no reason recorded')}")
            continue
        folder = runs / f"record-{name}"
        manifest_path = folder / "manifest.json"
        if not manifest_path.exists():
            problems.append(f"{name}: no manifest at {manifest_path}")
            continue
        rec = json.loads(manifest_path.read_text()).get("recording", {})
        if rec.get("exit") != 0:
            problems.append(f"{name}: exit {rec.get('exit')!r}, expected 0")
        if rec.get("errors"):
            problems.append(f"{name}: errors {rec['errors']}")
        frames = len(list((folder / "frames").glob("*.png"))) \
            if (folder / "frames").exists() else 0
        if frames != rec.get("frames_written"):
            problems.append(f"{name}: {frames} frame files, manifest says "
                            f"{rec.get('frames_written')}")
        if entry.get("frames_written") != rec.get("frames_written"):
            problems.append(f"{name}: index says {entry.get('frames_written')} frames, "
                            f"manifest says {rec.get('frames_written')}")
        sampled = sorted((folder / "sampled").glob("*.png")) \
            if (folder / "sampled").exists() else []
        if not sampled:
            problems.append(f"{name}: no sampled frames")
        uniform = rec.get("uniform_sampled_pct")
        if uniform is None:
            flags.append(f"{name}: uniform/waiting share not measured "
                         f"(recorded before lum_std); sampled frames may "
                         f"include grey waiting frames")
        elif uniform > 0:
            flags.append(f"{name}: uniform/waiting sampled frames {uniform}% "
                         f"(grey void while the shot scene waits, not gameplay)")
    return problems, flags


def cmd_validate_recordings(args):
    index = json.loads(Path(args.index).read_text())
    problems, flags = validate_recordings(index, args.runs)
    for f in flags:
        print(f"FLAG {f}")
    for p in problems:
        print(f"PROBLEM {p}")
    n = len(index.get("recordings", {}))
    print(f"{n} recordings checked: {len(problems)} problems, {len(flags)} flags")
    return 1 if problems else 0


def validate_index(index, run_dir=None):
    """Check a baseline index for internal honesty, and against its run.

    Problems fail: suite picture counts disagreeing with the image list,
    missing/changed picture files. Flags stay visible: failed suites
    (recorded, never hidden), near-black or near-uniform pictures, and
    indexes made before lum_std existed.
    """
    problems, flags = [], []
    images = index.get("images", {})
    for suite, info in index.get("suites", {}).items():
        listed = [k for k in images if k.startswith(suite + "/")]
        if info.get("exit") is None:
            flags.append(f"{suite}: exit not recorded (index predates "
                         f"per-suite exit); pictures {info.get('pictures')}")
        elif info.get("exit") != 0:
            flags.append(f"{suite}: FAILED exit {info.get('exit')!r} "
                         f"errors {info.get('errors', [])} (recorded, not hidden)")
            continue
        if info.get("pictures") is None:
            flags.append(f"{suite}: picture count not recorded "
                         f"(index lists {len(listed)})")
        elif info.get("pictures") != len(listed):
            problems.append(f"{suite}: suite says {info.get('pictures')} pictures, "
                            f"index lists {len(listed)}")
        if info.get("errors"):
            problems.append(f"{suite}: exit 0 but errors {info['errors']}")
    no_lum = 0
    for name, stats in images.items():
        if stats.get("black_pct", 0) > 98:
            flags.append(f"{name}: near-black {stats['black_pct']}%")
        if "lum_std" not in stats:
            no_lum += 1
        elif stats["lum_std"] < 12:
            flags.append(f"{name}: near-uniform lum_std {stats['lum_std']} "
                         f"(possible waiting/loading frame)")
    if no_lum:
        flags.append(f"{no_lum} pictures predate lum_std: uniform/waiting "
                     f"frames not measured in this index")
    if run_dir:
        run = Path(run_dir)
        for name, stats in images.items():
            path = run / name
            if not path.exists():
                problems.append(f"{name}: missing from run {run}")
            elif hashlib.sha256(path.read_bytes()).hexdigest() != stats.get("sha256"):
                problems.append(f"{name}: sha256 differs from index")
    return problems, flags


def cmd_validate_index(args):
    index = json.loads(Path(args.index).read_text())
    problems, flags = validate_index(index, args.run)
    for f in flags:
        print(f"FLAG {f}")
    for p in problems:
        print(f"PROBLEM {p}")
    ok = sum(1 for s in index.get("suites", {}).values() if s.get("exit") == 0)
    print(f"{index.get('name')}: {ok}/{len(index.get('suites', {}))} suites ok, "
          f"{len(index.get('images', {}))} pictures, "
          f"{len(problems)} problems, {len(flags)} flags")
    return 1 if problems else 0


def health_report(baselines_dir, runs_dir=None):
    """One honest summary over every committed index.

    Problems (index disagrees with reality) and flags (failed suites,
    blocked recordings, uniform/black frames, unmeasured caveats) stay
    distinct; nothing is averaged away.
    """
    sections = []
    for path in sorted(Path(baselines_dir).glob("*.json")):
        if path.name.startswith("health"):
            continue  # our own export, not an index
        data = json.loads(path.read_text())
        if "recordings" in data:
            if runs_dir:
                problems, flags = validate_recordings(data, runs_dir)
            else:
                problems, flags = [], ["run folders not checked (no --runs)"]
                for name, e in data["recordings"].items():
                    if e.get("status") == "blocked":
                        flags.append(f"{name}: BLOCKED - {e.get('reason', '')}")
                    elif e.get("uniform_sampled_pct"):
                        flags.append(f"{name}: uniform/waiting "
                                     f"{e['uniform_sampled_pct']}%")
            sections.append({"file": path.name, "kind": "recordings",
                             "count": len(data["recordings"]),
                             "problems": problems, "flags": flags})
        elif "images" in data:
            run = None
            if runs_dir and "all" in path.name:
                candidate = Path(runs_dir) / "all-balanced"
                run = candidate if candidate.exists() else None
            problems, flags = validate_index(data, run)
            ok = sum(1 for s in data.get("suites", {}).values()
                     if s.get("exit") == 0)
            sections.append({"file": path.name, "kind": "stills",
                             "count": len(data["images"]),
                             "suites_ok": f"{ok}/{len(data.get('suites', {}))}",
                             "run_checked": bool(run),
                             "problems": problems, "flags": flags})
    problems = sum(len(s["problems"]) for s in sections)
    flags = sum(len(s["flags"]) for s in sections)
    return {"schema": "veyrmarch-visual-qc-health/1",
            "generated_utc": datetime.now(timezone.utc).strftime(
                "%Y-%m-%dT%H:%M:%SZ"),
            "verdict": "problems" if problems else
                       "flags-only" if flags else "clean",
            "sections": sections, "problems": problems, "flags": flags}


def validate_health(report):
    """Schema check for consumers (Lane 9 feed, Lane 3 dashboard).

    Counts must match the sections, verdict must match counts, and
    problems/flags must be separate lists of strings in every section:
    a failed suite or blocked recording can never be averaged into a
    single score or dropped.
    """
    errors = []
    if report.get("schema") != "veyrmarch-visual-qc-health/1":
        errors.append(f"schema {report.get('schema')!r}")
    sections = report.get("sections")
    if not isinstance(sections, list) or not sections:
        return errors + ["sections missing or empty"]
    for s in sections:
        for key in ("file", "kind", "count", "problems", "flags"):
            if key not in s:
                errors.append(f"{s.get('file')}: missing {key}")
        for key in ("problems", "flags"):
            if not isinstance(s.get(key), list) or \
                    not all(isinstance(x, str) for x in s[key]):
                errors.append(f"{s.get('file')}: {key} not a list of strings")
    if report.get("problems") != sum(len(s.get("problems", [])) for s in sections):
        errors.append("problems total does not match sections")
    if report.get("flags") != sum(len(s.get("flags", [])) for s in sections):
        errors.append("flags total does not match sections")
    expected = "problems" if report.get("problems") else \
        "flags-only" if report.get("flags") else "clean"
    if report.get("verdict") != expected:
        errors.append(f"verdict {report.get('verdict')!r}, expected {expected!r}")
    return errors


def cmd_health(args):
    report = health_report(args.baselines, args.runs)
    errors = validate_health(report)
    if errors:
        for e in errors:
            print(f"SCHEMA ERROR {e}", file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(report, indent=1))
        if args.out:
            Path(args.out).write_text(json.dumps(report, indent=1) + "\n")
        return 1 if report["problems"] else 0
    for s in report["sections"]:
        extra = f" suites {s['suites_ok']}" if s["kind"] == "stills" else ""
        print(f"{s['file']} ({s['kind']}, {s['count']}{extra}): "
              f"{len(s['problems'])} problems, {len(s['flags'])} flags")
        for f in s["flags"]:
            print(f"  FLAG {f}")
        for p in s["problems"]:
            print(f"  PROBLEM {p}")
    print(f"health: {report['problems']} problems, {report['flags']} flags "
          f"across {len(report['sections'])} indexes")
    if args.out:
        Path(args.out).write_text(json.dumps(report, indent=1) + "\n")
    return 1 if report["problems"] else 0


def health_diff(old, new):
    """Trend between two health exports, by exact flag/problem text.

    Schema mismatch is refused (ValueError), never guessed. Problems and
    flags diff separately; persistent items are named, not summarised.
    """
    for label, report in (("old", old), ("new", new)):
        errors = validate_health(report)
        if errors:
            raise ValueError(f"{label} export invalid: {errors}")
    if old["schema"] != new["schema"]:
        raise ValueError(f"schema mismatch {old['schema']!r} vs "
                         f"{new['schema']!r}: refused, not guessed")

    def items(report, key):
        return {f"{s['file']}: {x}" for s in report["sections"]
                for x in s[key]}

    out = {"schema": "veyrmarch-visual-qc-health-diff/1",
           "old_generated_utc": old.get("generated_utc"),
           "new_generated_utc": new.get("generated_utc"),
           "verdict": {"old": old["verdict"], "new": new["verdict"]}}
    for key in ("problems", "flags"):
        before, after = items(old, key), items(new, key)
        out[key] = {"new": sorted(after - before),
                    "resolved": sorted(before - after),
                    "persistent": sorted(before & after)}
    return out


def cmd_health_diff(args):
    old = json.loads(Path(args.old).read_text())
    new = json.loads(Path(args.new).read_text())
    try:
        diff = health_diff(old, new)
    except ValueError as exc:
        print(f"REFUSED {exc}", file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(diff, indent=1))
    else:
        print(f"verdict {diff['verdict']['old']} -> {diff['verdict']['new']} "
              f"({diff['old_generated_utc']} -> {diff['new_generated_utc']})")
        for key in ("problems", "flags"):
            d = diff[key]
            print(f"{key}: {len(d['new'])} new, {len(d['resolved'])} resolved, "
                  f"{len(d['persistent'])} persistent")
            for label in ("new", "resolved", "persistent"):
                for item in d[label]:
                    print(f"  {label.upper()} {item}")
    return 1 if diff["problems"]["new"] else 0


HISTORY_SCHEMA = "veyrmarch-visual-qc-health-history/1"


def history_append(history, report):
    """Append one validated export; duplicate/out-of-order refused."""
    errors = validate_health(report)
    if errors:
        raise ValueError(f"export invalid: {errors}")
    if history.get("schema") not in (None, HISTORY_SCHEMA):
        raise ValueError(f"history schema {history.get('schema')!r}: refused")
    entries = history.setdefault("entries", [])
    stamps = [e["generated_utc"] for e in entries]
    if report["generated_utc"] in stamps:
        raise ValueError(f"duplicate timestamp {report['generated_utc']}: refused")
    if stamps and report["generated_utc"] < stamps[-1]:
        raise ValueError(f"out-of-order {report['generated_utc']} after "
                         f"{stamps[-1]}: refused, not guessed")
    history["schema"] = HISTORY_SCHEMA
    entries.append(report)
    return history


def history_trend(history):
    """Per-step diffs across every entry, plus whole-span persistent."""
    if history.get("schema") != HISTORY_SCHEMA:
        raise ValueError(f"history schema {history.get('schema')!r}: refused")
    entries = history.get("entries", [])
    if len(entries) < 2:
        raise ValueError("trend needs at least 2 entries")
    steps = [health_diff(a, b) for a, b in zip(entries, entries[1:])]
    span = health_diff(entries[0], entries[-1])
    return {"schema": "veyrmarch-visual-qc-health-trend/1",
            "points": len(entries),
            "from": entries[0]["generated_utc"],
            "to": entries[-1]["generated_utc"],
            "steps": steps,
            "span_persistent": {k: span[k]["persistent"]
                                for k in ("problems", "flags")}}


def cmd_health_history(args):
    path = Path(args.history)
    history = json.loads(path.read_text()) if path.exists() else {}
    try:
        if args.action == "append":
            report = json.loads(Path(args.export).read_text())
            history_append(history, report)
            path.write_text(json.dumps(history, indent=1) + "\n")
            print(f"appended {report['generated_utc']} verdict "
                  f"{report['verdict']} ({len(history['entries'])} entries)")
            return 0
        if args.action == "check":
            now = _parse_utc(args.now) if args.now else datetime.now(timezone.utc)
            result = history_check(history, now, args.max_age_hours,
                                   args.max_gap_hours)
            if args.json:
                print(json.dumps(result, indent=1))
            else:
                print(f"history {result['points']} points, latest "
                      f"{result['latest']} age {result['age_hours']}h, gaps "
                      f"{result['gaps_hours']}h, verdict "
                      f"{result['latest_verdict']} "
                      f"({result['latest_problems']} problems, "
                      f"{result['latest_flags']} flags)")
                for f in result["flags"]:
                    print(f"  FLAG {f}")
                if not result["flags"]:
                    print("  fresh: within stated thresholds")
            return 1 if result["flags"] else 0
        trend = history_trend(history)
    except ValueError as exc:
        print(f"REFUSED {exc}", file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(trend, indent=1))
    else:
        print(f"trend {trend['points']} points {trend['from']} -> {trend['to']}")
        for step in trend["steps"]:
            print(f"  {step['old_generated_utc']} -> {step['new_generated_utc']}: "
                  f"verdict {step['verdict']['old']}->{step['verdict']['new']}, "
                  f"problems +{len(step['problems']['new'])}"
                  f"/-{len(step['problems']['resolved'])}"
                  f"/={len(step['problems']['persistent'])}, "
                  f"flags +{len(step['flags']['new'])}"
                  f"/-{len(step['flags']['resolved'])}"
                  f"/={len(step['flags']['persistent'])}")
            for key in ("problems", "flags"):
                for label in ("new", "resolved"):
                    for item in step[key][label]:
                        print(f"    {label.upper()} {key[:-1]} {item}")
        print(f"persistent across span: "
              f"{len(trend['span_persistent']['problems'])} problems, "
              f"{len(trend['span_persistent']['flags'])} flags")
        for key in ("problems", "flags"):
            for item in trend["span_persistent"][key]:
                print(f"  PERSISTENT {key[:-1]} {item}")
    return 1 if any(s["problems"]["new"] for s in trend["steps"]) else 0


def _parse_utc(stamp):
    try:
        return datetime.strptime(stamp, "%Y-%m-%dT%H:%M:%SZ").replace(
            tzinfo=timezone.utc)
    except (TypeError, ValueError):
        raise ValueError(f"malformed timestamp {stamp!r}: refused")


def history_check(history, now, max_age_hours, max_gap_hours):
    """Staleness/gap flags; malformed ledger refused, never guessed."""
    if history.get("schema") != HISTORY_SCHEMA:
        raise ValueError(f"history schema {history.get('schema')!r}: refused")
    entries = history.get("entries")
    if not isinstance(entries, list) or not entries:
        raise ValueError("history entries missing or empty: refused")
    stamps = []
    for e in entries:
        errors = validate_health(e)
        if errors:
            raise ValueError(f"ledger entry invalid: {errors}")
        stamps.append(_parse_utc(e.get("generated_utc")))
    if stamps != sorted(stamps) or len(set(stamps)) != len(stamps):
        raise ValueError("ledger timestamps duplicate/out-of-order: refused")
    flags = []
    age_h = (now - stamps[-1]).total_seconds() / 3600
    if age_h < 0:
        flags.append(f"latest point {entries[-1]['generated_utc']} is in "
                     f"the future ({-age_h:.2f}h): clock skew, not freshness")
    elif age_h > max_age_hours:
        flags.append(f"STALE latest point {entries[-1]['generated_utc']} is "
                     f"{age_h:.2f}h old (threshold {max_age_hours}h); "
                     f"verdict {entries[-1]['verdict']} may no longer hold")
    gaps = []
    for a, b in zip(entries, entries[1:]):
        gap_h = (_parse_utc(b["generated_utc"]) -
                 _parse_utc(a["generated_utc"])).total_seconds() / 3600
        gaps.append(round(gap_h, 3))
        if gap_h > max_gap_hours:
            flags.append(f"GAP {a['generated_utc']} -> {b['generated_utc']} "
                         f"is {gap_h:.2f}h (threshold {max_gap_hours}h); "
                         f"changes inside it are unattributed")
    latest = entries[-1]
    return {"schema": "veyrmarch-visual-qc-health-check/1",
            "points": len(entries), "latest": latest["generated_utc"],
            "age_hours": round(age_h, 3), "gaps_hours": gaps,
            "max_age_hours": max_age_hours, "max_gap_hours": max_gap_hours,
            "latest_verdict": latest["verdict"],
            "latest_problems": latest["problems"],
            "latest_flags": latest["flags"], "flags": flags}


def freeze_check(index, run_dir, history, now, max_age_hours=24.0,
                 max_gap_hours=24.0, pictures_approved=False,
                 pictures_destination=None):
    """Read-only freeze gate from BASELINES.md. Never freezes anything.

    Approvals are explicit inputs, never assumed: without
    pictures_approved and a named destination the verdict is NOT-READY.
    """
    reasons, flags = [], []
    git = index.get("git") or {}
    if not git.get("commit"):
        reasons.append("index names no commit")
    if git.get("dirty") is not False:
        reasons.append(f"capture tree not clean (dirty={git.get('dirty')!r})")
    problems, index_flags = validate_index(index, run_dir)
    reasons += [f"validator problem: {p}" for p in problems]
    flags += index_flags
    try:
        check = history_check(history, now, max_age_hours, max_gap_hours)
        flags += check["flags"]
        if check["flags"]:
            reasons.append("health ledger stale/gapped at stated thresholds")
        if check["latest_problems"]:
            reasons.append(f"latest health export has "
                           f"{check['latest_problems']} problems")
    except ValueError as exc:
        reasons.append(f"health ledger refused: {exc}")
        check = None
    if not pictures_approved:
        reasons.append("pictures destination approval not given "
                       "(explicit input required, never assumed)")
    if not pictures_destination:
        reasons.append("pictures destination not named (Drive/CI/workspace)")
    return {"schema": "veyrmarch-visual-qc-freeze-check/1",
            "generated_utc": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "index": index.get("name"), "commit": git.get("commit"),
            "verdict": "READY" if not reasons else "NOT-READY",
            "reasons": sorted(reasons), "flags": sorted(flags),
            "inputs": {"run_dir": str(run_dir) if run_dir else None,
                       "max_age_hours": max_age_hours,
                       "max_gap_hours": max_gap_hours,
                       "pictures_destination": pictures_destination,
                       "pictures_approved": bool(pictures_approved)},
            "pictures_destination": pictures_destination,
            "pictures_approved": bool(pictures_approved),
            "read_only": True,
            "health": check}


def validate_freeze_packet(packet):
    """Evidence packet schema: verdict must match reasons, ordering
    deterministic, approvals recorded exactly as supplied."""
    errors = []
    if packet.get("schema") != "veyrmarch-visual-qc-freeze-check/1":
        errors.append(f"schema {packet.get('schema')!r}")
    for key in ("reasons", "flags"):
        value = packet.get(key)
        if not isinstance(value, list) or \
                not all(isinstance(x, str) for x in value):
            errors.append(f"{key} not a list of strings")
        elif value != sorted(value):
            errors.append(f"{key} not deterministically sorted")
    expected = "READY" if not packet.get("reasons") else "NOT-READY"
    if packet.get("verdict") != expected:
        errors.append(f"verdict {packet.get('verdict')!r}, expected {expected!r}")
    inputs = packet.get("inputs") or {}
    if inputs.get("pictures_approved") is not packet.get("pictures_approved"):
        errors.append("approval input does not match packet approval")
    if packet.get("read_only") is not True:
        errors.append("read_only must be true")
    return errors


def cmd_freeze_check(args):
    index = json.loads(Path(args.index).read_text())
    history = json.loads(Path(args.history).read_text()) \
        if Path(args.history).exists() else {}
    now = _parse_utc(args.now) if args.now else datetime.now(timezone.utc)
    result = freeze_check(index, args.run, history, now,
                          args.max_age_hours, args.max_gap_hours,
                          args.pictures_approved, args.pictures_destination)
    errors = validate_freeze_packet(result)
    if errors:
        for e in errors:
            print(f"SCHEMA ERROR {e}", file=sys.stderr)
        return 2
    if args.out:
        Path(args.out).write_text(json.dumps(result, indent=1,
                                             sort_keys=True) + "\n")
    if args.json:
        print(json.dumps(result, indent=1, sort_keys=True))
    else:
        print(f"freeze-check {result['index']} @ {result['commit']}: "
              f"{result['verdict']}")
        for r in result["reasons"]:
            print(f"  NOT-READY {r}")
        for f in result["flags"]:
            print(f"  FLAG {f}")
        print("read-only: nothing was frozen, uploaded or committed")
    return 0 if result["verdict"] == "READY" else 1


def freeze_diff(old, new):
    """Packet-to-packet trend; malformed packets rejected, not repaired."""
    for label, packet in (("old", old), ("new", new)):
        errors = validate_freeze_packet(packet)
        if errors:
            raise ValueError(f"{label} packet rejected: {errors}")
    out = {"schema": "veyrmarch-visual-qc-freeze-diff/1",
           "index": {"old": old.get("index"), "new": new.get("index")},
           "commit": {"old": old.get("commit"), "new": new.get("commit")},
           "generated_utc": {"old": old.get("generated_utc"),
                             "new": new.get("generated_utc")},
           "verdict": {"old": old["verdict"], "new": new["verdict"]},
           "read_only": True}
    for key in ("reasons", "flags"):
        before, after = set(old[key]), set(new[key])
        out[key] = {"added": sorted(after - before),
                    "resolved": sorted(before - after),
                    "persistent": sorted(before & after)}
    return out


def validate_freeze_diff(diff):
    """Consumer schema (Lane 9): transition present, lists sorted and
    disjoint, verdicts consistent with reason movement."""
    errors = []
    if diff.get("schema") != "veyrmarch-visual-qc-freeze-diff/1":
        errors.append(f"schema {diff.get('schema')!r}")
    verdict = diff.get("verdict") or {}
    if verdict.get("old") not in ("READY", "NOT-READY") or \
            verdict.get("new") not in ("READY", "NOT-READY"):
        errors.append(f"verdict transition {verdict!r}")
    for key in ("reasons", "flags"):
        section = diff.get(key) or {}
        seen = set()
        for label in ("added", "resolved", "persistent"):
            value = section.get(label)
            if not isinstance(value, list) or \
                    not all(isinstance(x, str) for x in value):
                errors.append(f"{key}.{label} not a list of strings")
                continue
            if value != sorted(value):
                errors.append(f"{key}.{label} not deterministically sorted")
            if seen & set(value):
                errors.append(f"{key}.{label} overlaps another list")
            seen |= set(value)
    reasons = diff.get("reasons") or {}
    if verdict.get("new") == "READY" and \
            (reasons.get("added") or reasons.get("persistent")):
        errors.append("READY with added/persistent reasons")
    if diff.get("read_only") is not True:
        errors.append("read_only must be true")
    return errors


def cmd_freeze_diff(args):
    try:
        old = json.loads(Path(args.old).read_text())
        new = json.loads(Path(args.new).read_text())
        diff = freeze_diff(old, new)
    except (ValueError, json.JSONDecodeError) as exc:
        print(f"REJECTED {exc}", file=sys.stderr)
        return 2
    errors = validate_freeze_diff(diff)
    if errors:
        for e in errors:
            print(f"SCHEMA ERROR {e}", file=sys.stderr)
        return 2
    if args.out:
        Path(args.out).write_text(json.dumps(diff, indent=1,
                                             sort_keys=True) + "\n")
    if args.json:
        print(json.dumps(diff, indent=1, sort_keys=True))
    else:
        print(f"verdict {diff['verdict']['old']} -> {diff['verdict']['new']} "
              f"({diff['generated_utc']['old']} -> "
              f"{diff['generated_utc']['new']})")
        for key in ("reasons", "flags"):
            d = diff[key]
            print(f"{key}: {len(d['added'])} added, {len(d['resolved'])} "
                  f"resolved, {len(d['persistent'])} persistent")
            for label in ("added", "resolved", "persistent"):
                for item in d[label]:
                    print(f"  {label.upper()} {item}")
    return 1 if diff["reasons"]["added"] else 0


def freeze_trend(packets):
    """Trend over freeze packets: transitions, per-item age in exports."""
    if len(packets) < 2:
        raise ValueError("trend needs at least 2 packets")
    for i, packet in enumerate(packets):
        errors = validate_freeze_packet(packet)
        if errors:
            raise ValueError(f"packet {i} rejected: {errors}")
    stamps = [_parse_utc(p.get("generated_utc")) for p in packets]
    if stamps != sorted(stamps) or len(set(stamps)) != len(stamps):
        raise ValueError("packet timestamps duplicate/out-of-order: refused")
    steps = [freeze_diff(a, b) for a, b in zip(packets, packets[1:])]
    ages = {}
    for key in ("reasons", "flags"):
        items = {}
        for i, packet in enumerate(packets):
            for item in packet[key]:
                entry = items.setdefault(item, {"first_seen_export": i,
                                                "last_seen_export": i,
                                                "exports_present": 0})
                entry["last_seen_export"] = i
                entry["exports_present"] += 1
        for item, entry in items.items():
            entry["age_exports"] = len(packets) - entry["first_seen_export"]
            entry["still_present"] = entry["last_seen_export"] == len(packets) - 1
        ages[key] = dict(sorted(items.items()))
    return {"schema": "veyrmarch-visual-qc-freeze-trend/1",
            "points": len(packets),
            "from": packets[0]["generated_utc"],
            "to": packets[-1]["generated_utc"],
            "verdicts": [p["verdict"] for p in packets],
            "steps": steps, "ages": ages, "read_only": True}


def validate_freeze_trend(trend):
    """Consumer schema (Lane 9/dashboard): sequence, steps and ages must
    agree; tampering with any one is rejected, never repaired."""
    errors = []
    if trend.get("schema") != "veyrmarch-visual-qc-freeze-trend/1":
        errors.append(f"schema {trend.get('schema')!r}")
    points = trend.get("points")
    verdicts = trend.get("verdicts")
    steps = trend.get("steps")
    if not isinstance(points, int) or points < 2:
        errors.append(f"points {points!r}")
        return errors
    if not isinstance(verdicts, list) or len(verdicts) != points or \
            any(v not in ("READY", "NOT-READY") for v in verdicts):
        errors.append("verdict sequence does not match points")
    if not isinstance(steps, list) or len(steps) != points - 1:
        errors.append("steps do not match points")
    else:
        for i, step in enumerate(steps):
            errors += [f"step {i}: {e}" for e in validate_freeze_diff(step)]
            if isinstance(verdicts, list) and len(verdicts) == points and \
                    step.get("verdict") != {"old": verdicts[i],
                                            "new": verdicts[i + 1]}:
                errors.append(f"step {i} verdict disagrees with sequence")
    ages = trend.get("ages") or {}
    for key in ("reasons", "flags"):
        for item, age in (ages.get(key) or {}).items():
            if age.get("age_exports") != points - age.get("first_seen_export", -1):
                errors.append(f"{key} age wrong for {item!r}")
            if age.get("still_present") is not \
                    (age.get("last_seen_export") == points - 1):
                errors.append(f"{key} still_present wrong for {item!r}")
            if not (1 <= age.get("exports_present", 0) <= points):
                errors.append(f"{key} exports_present wrong for {item!r}")
    if verdicts and verdicts[-1] == "READY" and \
            any(a.get("still_present") for a in (ages.get("reasons") or {}).values()):
        errors.append("READY with still-present reasons")
    if trend.get("read_only") is not True:
        errors.append("read_only must be true")
    return errors


def cmd_freeze_trend(args):
    try:
        packets = [json.loads(Path(p).read_text()) for p in args.packets]
        trend = freeze_trend(packets)
    except (ValueError, json.JSONDecodeError) as exc:
        print(f"REJECTED {exc}", file=sys.stderr)
        return 2
    errors = validate_freeze_trend(trend)
    if errors:
        for e in errors:
            print(f"SCHEMA ERROR {e}", file=sys.stderr)
        return 2
    if args.out:
        Path(args.out).write_text(json.dumps(trend, indent=1,
                                             sort_keys=True) + "\n")
    if args.json:
        print(json.dumps(trend, indent=1, sort_keys=True))
    else:
        print(f"freeze trend {trend['points']} packets {trend['from']} -> "
              f"{trend['to']}, verdicts {' -> '.join(trend['verdicts'])}")
        for key in ("reasons", "flags"):
            for item, age in trend["ages"][key].items():
                state = "still present" if age["still_present"] else "gone"
                print(f"  {key[:-1]} age {age['age_exports']} exports, "
                      f"present in {age['exports_present']}, {state}: {item}")
    return 1 if trend["verdicts"][-1] == "NOT-READY" else 0


def freeze_trend_check(trend, now, max_age_hours=24.0, max_gap_hours=24.0):
    """Staleness/gaps over a trend export; malformed rejected.

    A stale verdict is labelled stale, never presented as current.
    """
    errors = validate_freeze_trend(trend)
    if errors:
        raise ValueError(f"trend rejected: {errors}")
    stamps = [_parse_utc(trend["steps"][0]["generated_utc"]["old"])] + \
        [_parse_utc(s["generated_utc"]["new"]) for s in trend["steps"]]
    if stamps[0].strftime("%Y-%m-%dT%H:%M:%SZ") != trend["from"] or \
            stamps[-1].strftime("%Y-%m-%dT%H:%M:%SZ") != trend["to"]:
        raise ValueError("trend from/to disagree with steps: rejected")
    flags = []
    age_h = (now - stamps[-1]).total_seconds() / 3600
    latest = trend["verdicts"][-1]
    if age_h < 0:
        flags.append(f"newest packet {trend['to']} is in the future "
                     f"({-age_h:.2f}h): clock skew, not freshness")
    elif age_h > max_age_hours:
        flags.append(f"STALE newest packet {trend['to']} is {age_h:.2f}h old "
                     f"(threshold {max_age_hours}h); verdict {latest} is "
                     f"historical, not current")
    gaps = []
    for a, b in zip(stamps, stamps[1:]):
        gap_h = (b - a).total_seconds() / 3600
        gaps.append(round(gap_h, 3))
        if gap_h > max_gap_hours:
            flags.append(f"GAP {a.strftime('%Y-%m-%dT%H:%M:%SZ')} -> "
                         f"{b.strftime('%Y-%m-%dT%H:%M:%SZ')} is {gap_h:.2f}h "
                         f"(threshold {max_gap_hours}h)")
    return {"schema": "veyrmarch-visual-qc-freeze-trend-check/1",
            "checked_utc": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "points": trend["points"], "latest": trend["to"],
            "age_hours": round(age_h, 3), "gaps_hours": gaps,
            "max_age_hours": max_age_hours, "max_gap_hours": max_gap_hours,
            "latest_verdict": latest,
            "current": not flags, "flags": flags, "read_only": True}


def validate_freeze_trend_check(result):
    """Consumer schema: current must match flags, age/gaps must match
    thresholds, stale labelling cannot be edited away."""
    errors = []
    if result.get("schema") != "veyrmarch-visual-qc-freeze-trend-check/1":
        errors.append(f"schema {result.get('schema')!r}")
    flags = result.get("flags")
    if not isinstance(flags, list) or \
            not all(isinstance(x, str) for x in flags):
        errors.append("flags not a list of strings")
        flags = []
    if result.get("current") is not (not flags):
        errors.append("current disagrees with flags")
    age, max_age = result.get("age_hours"), result.get("max_age_hours")
    if isinstance(age, (int, float)) and isinstance(max_age, (int, float)):
        if age > max_age and not any(f.startswith("STALE") for f in flags):
            errors.append("age over threshold without STALE flag")
        if age < 0 and not any("future" in f for f in flags):
            errors.append("future latest without clock-skew flag")
    gaps, max_gap = result.get("gaps_hours"), result.get("max_gap_hours")
    if isinstance(gaps, list) and isinstance(max_gap, (int, float)):
        over = sum(1 for g in gaps if g > max_gap)
        if over != sum(1 for f in flags if f.startswith("GAP")):
            errors.append("gap flags do not match gaps over threshold")
        if isinstance(result.get("points"), int) and \
                len(gaps) != result["points"] - 1:
            errors.append("gaps do not match points")
    if result.get("latest_verdict") not in ("READY", "NOT-READY"):
        errors.append(f"latest_verdict {result.get('latest_verdict')!r}")
    if result.get("read_only") is not True:
        errors.append("read_only must be true")
    return errors


def cmd_freeze_trend_check(args):
    try:
        trend = json.loads(Path(args.export).read_text())
        now = _parse_utc(args.now) if args.now else datetime.now(timezone.utc)
        result = freeze_trend_check(trend, now, args.max_age_hours,
                                    args.max_gap_hours)
    except (ValueError, json.JSONDecodeError, KeyError) as exc:
        print(f"REJECTED {exc}", file=sys.stderr)
        return 2
    errors = validate_freeze_trend_check(result)
    if errors:
        for e in errors:
            print(f"SCHEMA ERROR {e}", file=sys.stderr)
        return 2
    if args.out:
        Path(args.out).write_text(json.dumps(result, indent=1,
                                             sort_keys=True) + "\n")
    if args.json:
        print(json.dumps(result, indent=1, sort_keys=True))
    else:
        print(f"freeze trend {result['points']} packets, latest "
              f"{result['latest']} age {result['age_hours']}h, gaps "
              f"{result['gaps_hours']}h, verdict {result['latest_verdict']} "
              f"({'current' if result['current'] else 'NOT current'})")
        for f in result["flags"]:
            print(f"  FLAG {f}")
    return 1 if result["flags"] else 0


def freeze_check_freshness(export, now, max_age_hours=24.0):
    """Is a committed trend-check export itself still current?

    Recomputes age from the newest packet; a stale NOT-READY is labelled
    historical, never current. Future-dated/malformed rejected.
    """
    errors = validate_freeze_trend_check(export)
    if errors:
        raise ValueError(f"export rejected: {errors}")
    latest = _parse_utc(export.get("latest"))
    checked = _parse_utc(export.get("checked_utc"))
    if checked < latest:
        raise ValueError("checked_utc before latest packet: rejected")
    age_h = (now - latest).total_seconds() / 3600
    flags = []
    if age_h < 0:
        flags.append(f"newest packet {export['latest']} is in the future "
                     f"({-age_h:.2f}h): clock skew, not freshness")
    elif age_h > max_age_hours:
        flags.append(f"STALE export: newest packet {export['latest']} is "
                     f"{age_h:.2f}h old (threshold {max_age_hours}h); "
                     f"verdict {export['latest_verdict']} is historical, "
                     f"not current")
    if not export["current"]:
        flags.append("export itself was already not current when checked: "
                     + "; ".join(export["flags"]))
    return {"schema": "veyrmarch-visual-qc-freeze-check-freshness/1",
            "latest": export["latest"],
            "checked_utc": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "age_hours": round(age_h, 3), "max_age_hours": max_age_hours,
            "latest_verdict": export["latest_verdict"],
            "current": not flags, "flags": flags, "read_only": True}


def validate_freeze_freshness(result):
    """Consumer schema: stale cannot be relabelled current."""
    errors = []
    if result.get("schema") != "veyrmarch-visual-qc-freeze-check-freshness/1":
        errors.append(f"schema {result.get('schema')!r}")
    flags = result.get("flags")
    if not isinstance(flags, list) or \
            not all(isinstance(x, str) for x in flags):
        errors.append("flags not a list of strings")
        flags = []
    if result.get("current") is not (not flags):
        errors.append("current disagrees with flags")
    age, max_age = result.get("age_hours"), result.get("max_age_hours")
    if isinstance(age, (int, float)) and isinstance(max_age, (int, float)):
        if age > max_age and not any(f.startswith("STALE") for f in flags):
            errors.append("age over threshold without STALE flag")
        if age < 0 and not any("future" in f for f in flags):
            errors.append("future latest without clock-skew flag")
    try:
        if _parse_utc(result.get("checked_utc")) < \
                _parse_utc(result.get("latest")):
            errors.append("checked_utc before latest packet")
    except ValueError as exc:
        errors.append(str(exc))
    if result.get("latest_verdict") not in ("READY", "NOT-READY"):
        errors.append(f"latest_verdict {result.get('latest_verdict')!r}")
    if result.get("read_only") is not True:
        errors.append("read_only must be true")
    return errors


def cmd_freeze_check_freshness(args):
    try:
        export = json.loads(Path(args.export).read_text())
        now = _parse_utc(args.now) if args.now else datetime.now(timezone.utc)
        result = freeze_check_freshness(export, now, args.max_age_hours)
    except (ValueError, json.JSONDecodeError, KeyError) as exc:
        print(f"REJECTED {exc}", file=sys.stderr)
        return 2
    errors = validate_freeze_freshness(result)
    if errors:
        for e in errors:
            print(f"SCHEMA ERROR {e}", file=sys.stderr)
        return 2
    if args.out:
        Path(args.out).write_text(json.dumps(result, indent=1,
                                             sort_keys=True) + "\n")
    if args.json:
        print(json.dumps(result, indent=1, sort_keys=True))
    else:
        print(f"export latest {result['latest']} age {result['age_hours']}h, "
              f"verdict {result['latest_verdict']} "
              f"({'current' if result['current'] else 'NOT current'})")
        for f in result["flags"]:
            print(f"  FLAG {f}")
    return 1 if result["flags"] else 0


def freshness_history_append(ledger, export):
    """Append-only: validated exports, checked_utc strictly increasing."""
    errors = validate_freeze_freshness(export)
    if errors:
        raise ValueError(f"export rejected: {errors}")
    entries = ledger.get("entries", []) if ledger else []
    if entries and export["checked_utc"] <= entries[-1]["checked_utc"]:
        raise ValueError("duplicate/out-of-order checked_utc refused")
    return {"schema": "veyrmarch-visual-qc-freeze-freshness-history/1",
            "entries": entries + [export], "read_only": True}


def freshness_history_trend(ledger, max_gap_hours=24.0):
    entries = (ledger or {}).get("entries", [])
    if ledger.get("schema") != \
            "veyrmarch-visual-qc-freeze-freshness-history/1" or not entries:
        raise ValueError("ledger rejected: schema/entries")
    for e in entries:
        errors = validate_freeze_freshness(e)
        if errors:
            raise ValueError(f"entry rejected: {errors}")
    stamps = [_parse_utc(e["checked_utc"]) for e in entries]
    if stamps != sorted(stamps) or len(set(stamps)) != len(stamps):
        raise ValueError("ledger duplicate/out-of-order refused")
    flags = []
    for a, b in zip(entries, entries[1:]):
        gap_h = (_parse_utc(b["checked_utc"]) -
                 _parse_utc(a["checked_utc"])).total_seconds() / 3600
        if gap_h > max_gap_hours:
            flags.append(f"GAP {a['checked_utc']} -> {b['checked_utc']} "
                         f"is {gap_h:.2f}h (threshold {max_gap_hours}h)")
        if a["current"] and not b["current"]:
            flags.append(f"REGRESSION current -> not current at "
                         f"{b['checked_utc']}: {'; '.join(b['flags'])}")
    return {"schema": "veyrmarch-visual-qc-freeze-freshness-trend/1",
            "points": len(entries),
            "verdicts": [e["latest_verdict"] for e in entries],
            "current": [e["current"] for e in entries],
            "ages_hours": [e["age_hours"] for e in entries],
            "checked_utc": [e["checked_utc"] for e in entries],
            "flags": flags, "read_only": True}


def validate_freshness_trend(trend):
    """Consumer schema: sequences must agree, regressions cannot be
    edited out, NOT-READY stays NOT-READY."""
    errors = []
    if trend.get("schema") != "veyrmarch-visual-qc-freeze-freshness-trend/1":
        errors.append(f"schema {trend.get('schema')!r}")
    points = trend.get("points")
    for key in ("verdicts", "current", "ages_hours", "checked_utc"):
        if not isinstance(trend.get(key), list) or \
                len(trend[key]) != points:
            errors.append(f"{key} length disagrees with points")
    if any(v not in ("READY", "NOT-READY")
           for v in trend.get("verdicts", [])):
        errors.append("verdict outside READY/NOT-READY")
    flags = trend.get("flags")
    if not isinstance(flags, list) or \
            not all(isinstance(x, str) for x in flags):
        errors.append("flags not a list of strings")
        flags = []
    current = trend.get("current", [])
    regressions = sum(1 for a, b in zip(current, current[1:])
                      if a and not b)
    if regressions != sum(1 for f in flags
                          if f.startswith("REGRESSION")):
        errors.append("regression flags do not match current sequence")
    if trend.get("read_only") is not True:
        errors.append("read_only must be true")
    return errors


def cmd_freshness_history(args):
    ledger_path = Path(args.ledger)
    ledger = json.loads(ledger_path.read_text()) if ledger_path.exists() \
        else None
    try:
        if args.action == "append":
            export = json.loads(Path(args.export).read_text())
            ledger = freshness_history_append(ledger, export)
            ledger_path.write_text(json.dumps(ledger, indent=1,
                                              sort_keys=True) + "\n")
            print(f"appended; {len(ledger['entries'])} entries")
            return 0
        trend = freshness_history_trend(ledger, args.max_gap_hours)
    except (ValueError, json.JSONDecodeError, KeyError) as exc:
        print(f"REJECTED {exc}", file=sys.stderr)
        return 2
    errors = validate_freshness_trend(trend)
    if errors:
        for e in errors:
            print(f"SCHEMA ERROR {e}", file=sys.stderr)
        return 2
    if args.out:
        Path(args.out).write_text(json.dumps(trend, indent=1,
                                             sort_keys=True) + "\n")
    if args.json:
        print(json.dumps(trend, indent=1, sort_keys=True))
    else:
        print(f"freshness history {trend['points']} points, verdicts "
              f"{' -> '.join(trend['verdicts'])}, current "
              f"{trend['current']}, ages {trend['ages_hours']}h")
        for f in trend["flags"]:
            print(f"  FLAG {f}")
    return 1 if trend["flags"] else 0


def freshness_trend_check(trend, now, max_age_hours=24.0,
                          max_gap_hours=24.0):
    """Staleness/gaps over a freshness trend; stale never reads current."""
    errors = validate_freshness_trend(trend)
    if errors:
        raise ValueError(f"trend rejected: {errors}")
    stamps = [_parse_utc(s) for s in trend["checked_utc"]]
    if stamps != sorted(stamps) or len(set(stamps)) != len(stamps):
        raise ValueError("trend duplicate/out-of-order refused")
    # GAP flags are recomputed below; carry regressions only, no doubles.
    flags = [f for f in trend["flags"] if not f.startswith("GAP")]
    age_h = (now - stamps[-1]).total_seconds() / 3600
    latest = trend["verdicts"][-1]
    if age_h < 0:
        flags.append(f"latest check {trend['checked_utc'][-1]} is in the "
                     f"future ({-age_h:.2f}h): clock skew, not freshness")
    elif age_h > max_age_hours:
        flags.append(f"STALE trend: latest check "
                     f"{trend['checked_utc'][-1]} is {age_h:.2f}h old "
                     f"(threshold {max_age_hours}h); verdict {latest} is "
                     f"historical, not current")
    gaps = []
    for a, b in zip(stamps, stamps[1:]):
        gap_h = (b - a).total_seconds() / 3600
        gaps.append(round(gap_h, 3))
        if gap_h > max_gap_hours:
            flags.append(f"GAP {a.strftime('%Y-%m-%dT%H:%M:%SZ')} -> "
                         f"{b.strftime('%Y-%m-%dT%H:%M:%SZ')} is "
                         f"{gap_h:.2f}h (threshold {max_gap_hours}h)")
    if not trend["current"][-1]:
        flags.append("latest entry itself not current")
    return {"schema": "veyrmarch-visual-qc-freeze-freshness-trend-check/1",
            "checked_utc": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "points": trend["points"], "latest": trend["checked_utc"][-1],
            "age_hours": round(age_h, 3), "gaps_hours": gaps,
            "max_age_hours": max_age_hours, "max_gap_hours": max_gap_hours,
            "latest_verdict": latest, "current": not flags,
            "flags": flags, "read_only": True}


def validate_freshness_trend_check(result):
    """Consumer schema: stale cannot read current, flags match numbers."""
    errors = []
    if result.get("schema") != \
            "veyrmarch-visual-qc-freeze-freshness-trend-check/1":
        errors.append(f"schema {result.get('schema')!r}")
    flags = result.get("flags")
    if not isinstance(flags, list) or \
            not all(isinstance(x, str) for x in flags):
        errors.append("flags not a list of strings")
        flags = []
    if result.get("current") is not (not flags):
        errors.append("current disagrees with flags")
    age, max_age = result.get("age_hours"), result.get("max_age_hours")
    if isinstance(age, (int, float)) and isinstance(max_age, (int, float)):
        if age > max_age and not any(f.startswith("STALE") for f in flags):
            errors.append("age over threshold without STALE flag")
        if age < 0 and not any("future" in f for f in flags):
            errors.append("future latest without clock-skew flag")
    gaps, max_gap = result.get("gaps_hours"), result.get("max_gap_hours")
    if isinstance(gaps, list) and isinstance(max_gap, (int, float)):
        if sum(1 for g in gaps if g > max_gap) != \
                sum(1 for f in flags if f.startswith("GAP")):
            errors.append("gap flags do not match gaps over threshold")
        if isinstance(result.get("points"), int) and \
                len(gaps) != result["points"] - 1:
            errors.append("gaps do not match points")
    if result.get("latest_verdict") not in ("READY", "NOT-READY"):
        errors.append(f"latest_verdict {result.get('latest_verdict')!r}")
    if result.get("read_only") is not True:
        errors.append("read_only must be true")
    return errors


def cmd_freshness_trend_check(args):
    try:
        trend = json.loads(Path(args.export).read_text())
        now = _parse_utc(args.now) if args.now else datetime.now(timezone.utc)
        result = freshness_trend_check(trend, now, args.max_age_hours,
                                       args.max_gap_hours)
    except (ValueError, json.JSONDecodeError, KeyError) as exc:
        print(f"REJECTED {exc}", file=sys.stderr)
        return 2
    errors = validate_freshness_trend_check(result)
    if errors:
        for e in errors:
            print(f"SCHEMA ERROR {e}", file=sys.stderr)
        return 2
    if args.out:
        Path(args.out).write_text(json.dumps(result, indent=1,
                                             sort_keys=True) + "\n")
    if args.json:
        print(json.dumps(result, indent=1, sort_keys=True))
    else:
        print(f"freshness trend {result['points']} points, latest age "
              f"{result['age_hours']}h, gaps {result['gaps_hours']}h, "
              f"verdict {result['latest_verdict']} "
              f"({'current' if result['current'] else 'NOT current'})")
        for f in result["flags"]:
            print(f"  FLAG {f}")
    return 1 if result["flags"] else 0


def freshness_trend_check_diff(old, new):
    """Diff two trend-check exports; worsened drives exit code."""
    for label, export in (("old", old), ("new", new)):
        errors = validate_freshness_trend_check(export)
        if errors:
            raise ValueError(f"{label} export rejected: {errors}")
    if new["checked_utc"] <= old["checked_utc"]:
        raise ValueError("out-of-order exports refused, never swapped")
    added = sorted(set(new["flags"]) - set(old["flags"]))
    resolved = sorted(set(old["flags"]) - set(new["flags"]))
    worsened = bool(added) or (old["current"] and not new["current"]) or \
        (old["latest_verdict"] == "READY" and
         new["latest_verdict"] == "NOT-READY")
    return {"schema": "veyrmarch-visual-qc-freeze-freshness-trend-diff/1",
            "checked_utc": {"old": old["checked_utc"],
                            "new": new["checked_utc"]},
            "verdict": {"old": old["latest_verdict"],
                        "new": new["latest_verdict"]},
            "current": {"old": old["current"], "new": new["current"]},
            "age_hours": {"old": old["age_hours"],
                          "new": new["age_hours"]},
            "points": {"old": old["points"], "new": new["points"]},
            "flags_added": added, "flags_resolved": resolved,
            "flags_persistent": sorted(set(old["flags"]) &
                                       set(new["flags"])),
            "worsened": worsened, "read_only": True}


def validate_freshness_trend_diff(diff):
    """Consumer schema: worsened recomputed, cannot read improved."""
    errors = []
    if diff.get("schema") != \
            "veyrmarch-visual-qc-freeze-freshness-trend-diff/1":
        errors.append(f"schema {diff.get('schema')!r}")
    try:
        if diff["checked_utc"]["new"] <= diff["checked_utc"]["old"]:
            errors.append("checked_utc out of order")
        for side in ("old", "new"):
            if diff["verdict"][side] not in ("READY", "NOT-READY"):
                errors.append(f"verdict {side} invalid")
        lists = {}
        for key in ("flags_added", "flags_resolved", "flags_persistent"):
            value = diff.get(key)
            if not isinstance(value, list) or value != sorted(value) or \
                    not all(isinstance(x, str) for x in value):
                errors.append(f"{key} not a sorted list of strings")
                value = []
            lists[key] = set(value)
        if lists["flags_added"] & lists["flags_resolved"] or \
                lists["flags_added"] & lists["flags_persistent"] or \
                lists["flags_resolved"] & lists["flags_persistent"]:
            errors.append("flag lists overlap")
        worsened = bool(lists["flags_added"]) or \
            (diff["current"]["old"] and not diff["current"]["new"]) or \
            (diff["verdict"]["old"] == "READY" and
             diff["verdict"]["new"] == "NOT-READY")
        if diff.get("worsened") is not worsened:
            errors.append("worsened disagrees with transitions")
        if not diff["current"]["new"] and not (
                lists["flags_added"] or lists["flags_persistent"]):
            errors.append("not current without flags")
    except (KeyError, TypeError) as exc:
        errors.append(f"missing field {exc}")
    if diff.get("read_only") is not True:
        errors.append("read_only must be true")
    return errors


def cmd_freshness_trend_diff(args):
    try:
        old = json.loads(Path(args.old).read_text())
        new = json.loads(Path(args.new).read_text())
        diff = freshness_trend_check_diff(old, new)
    except (ValueError, json.JSONDecodeError, KeyError) as exc:
        print(f"REJECTED {exc}", file=sys.stderr)
        return 2
    errors = validate_freshness_trend_diff(diff)
    if errors:
        for e in errors:
            print(f"SCHEMA ERROR {e}", file=sys.stderr)
        return 2
    if args.out:
        Path(args.out).write_text(json.dumps(diff, indent=1,
                                             sort_keys=True) + "\n")
    if args.json:
        print(json.dumps(diff, indent=1, sort_keys=True))
    else:
        print(f"verdict {diff['verdict']['old']} -> {diff['verdict']['new']}, "
              f"current {diff['current']['old']} -> "
              f"{diff['current']['new']}, age {diff['age_hours']['old']}h "
              f"-> {diff['age_hours']['new']}h, worsened {diff['worsened']}")
        for f in diff["flags_added"]:
            print(f"  ADDED {f}")
        for f in diff["flags_resolved"]:
            print(f"  RESOLVED {f}")
    return 1 if diff["worsened"] else 0


def freshness_diff_history(diffs):
    """Sequence over diff exports; worsened named with streak."""
    if len(diffs) < 2:
        raise ValueError("need at least two diff exports")
    for d in diffs:
        errors = validate_freshness_trend_diff(d)
        if errors:
            raise ValueError(f"diff rejected: {errors}")
    stamps = [d["checked_utc"]["new"] for d in diffs]
    if stamps != sorted(stamps) or len(set(stamps)) != len(stamps):
        raise ValueError("duplicate/out-of-order diffs refused")
    for a, b in zip(diffs, diffs[1:]):
        if b["checked_utc"]["old"] != a["checked_utc"]["new"]:
            raise ValueError("diff chain broken: old does not follow new")
    worsened = [d["checked_utc"]["new"] for d in diffs if d["worsened"]]
    streak = 0
    for d in reversed(diffs):
        if not d["worsened"]:
            break
        streak += 1
    return {"schema": "veyrmarch-visual-qc-freeze-freshness-diff-history/1",
            "points": len(diffs),
            "verdicts": [diffs[0]["verdict"]["old"]] +
                        [d["verdict"]["new"] for d in diffs],
            "ages_hours": [diffs[0]["age_hours"]["old"]] +
                          [d["age_hours"]["new"] for d in diffs],
            "worsened": [d["worsened"] for d in diffs],
            "checked_utc": stamps,
            "worsened_at": worsened, "worsened_streak": streak,
            "latest_verdict": diffs[-1]["verdict"]["new"],
            "latest_current": diffs[-1]["current"]["new"],
            "read_only": True}


def validate_freshness_diff_history(history):
    """Consumer schema: streak/worsened recomputed, cannot read improved."""
    errors = []
    if history.get("schema") != \
            "veyrmarch-visual-qc-freeze-freshness-diff-history/1":
        errors.append(f"schema {history.get('schema')!r}")
    points = history.get("points")
    for key, want in (("verdicts", (points or 0) + 1),
                      ("ages_hours", (points or 0) + 1),
                      ("worsened", points), ("checked_utc", points)):
        if not isinstance(history.get(key), list) or \
                len(history[key]) != want:
            errors.append(f"{key} length disagrees with points")
    if any(v not in ("READY", "NOT-READY")
           for v in history.get("verdicts", [])):
        errors.append("verdict outside READY/NOT-READY")
    worsened = history.get("worsened", [])
    stamps = history.get("checked_utc", [])
    if stamps != sorted(stamps) or len(set(stamps)) != len(stamps):
        errors.append("checked_utc duplicate/out-of-order")
    if history.get("worsened_at") != \
            [s for s, w in zip(stamps, worsened) if w]:
        errors.append("worsened_at disagrees with worsened sequence")
    streak = 0
    for w in reversed(worsened):
        if not w:
            break
        streak += 1
    if history.get("worsened_streak") != streak:
        errors.append("worsened_streak disagrees with sequence")
    if history.get("latest_verdict") != \
            (history.get("verdicts") or [None])[-1]:
        errors.append("latest_verdict disagrees with sequence")
    if history.get("read_only") is not True:
        errors.append("read_only must be true")
    return errors


def cmd_freshness_diff_history(args):
    try:
        diffs = [json.loads(Path(p).read_text()) for p in args.exports]
        history = freshness_diff_history(diffs)
    except (ValueError, json.JSONDecodeError, KeyError) as exc:
        print(f"REJECTED {exc}", file=sys.stderr)
        return 2
    errors = validate_freshness_diff_history(history)
    if errors:
        for e in errors:
            print(f"SCHEMA ERROR {e}", file=sys.stderr)
        return 2
    if args.out:
        Path(args.out).write_text(json.dumps(history, indent=1,
                                             sort_keys=True) + "\n")
    if args.json:
        print(json.dumps(history, indent=1, sort_keys=True))
    else:
        print(f"diff history {history['points']} diffs, verdicts "
              f"{' -> '.join(history['verdicts'])}, ages "
              f"{history['ages_hours']}h, worsened at "
              f"{history['worsened_at'] or 'none'}, streak "
              f"{history['worsened_streak']}")
    return 1 if history["worsened_streak"] else 0


def cmd_counts(args):
    result = count_rows(args.old, args.new)
    print(f"counts {result['old_preset']} -> {result['new_preset']} "
          f"(draw calls / triangles, offline counts only, never performance)")
    for r in result["rows"]:
        print(f"  {r['picture']}: {r['old_draw_calls']}->{r['new_draw_calls']} draws, "
              f"{r['old_triangles']}->{r['new_triangles']} triangles")
    if args.out:
        Path(args.out).write_text(json.dumps(result, indent=1) + "\n")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list", help="list catalogue suites and known gaps")

    p = sub.add_parser("capture", help="run shot suites into a run folder")
    p.add_argument("--out", required=True)
    p.add_argument("--suite", help="comma-separated suite names (default: all)")
    p.add_argument("--category")
    p.add_argument("--preset", default="balanced",
                   choices=["performance", "balanced", "quality"])
    p.add_argument("--shots-json", help="shots.json for hero/stage suites")
    p.add_argument("--resume", action="store_true",
                   help="skip suites already captured ok in the run folder")
    p.add_argument("--godot")
    p.set_defaults(fn=cmd_capture)

    p = sub.add_parser("record", help="record a scene as a PNG frame sequence")
    p.add_argument("--out", required=True)
    p.add_argument("--scene")
    p.add_argument("--target", help="catalogue recording target "
                   "(cookie-fight, bram-fight, mining-caves, building)")
    p.add_argument("--frames", type=int, default=600)
    p.add_argument("--fps", type=int, default=30)
    p.add_argument("--sample-every", type=int, default=30)
    p.add_argument("--resolution")
    p.add_argument("--timeout", type=int, default=1200)
    p.add_argument("--godot")
    p.add_argument("scene_args", nargs="*", help="extra user args after --")
    p.set_defaults(fn=cmd_record)

    p = sub.add_parser("manifest", help="(re)build manifest + contact sheet")
    p.add_argument("folder")
    p.set_defaults(fn=lambda a: (build_manifest(a.folder),
                                 print(f"manifest in {a.folder}"), 0)[2])

    p = sub.add_parser("compare", help="compare two run folders picture by picture")
    p.add_argument("old"); p.add_argument("new")
    p.add_argument("--out")
    p.add_argument("--max-changed-pct", type=float, default=2.0)
    p.add_argument("--stride", type=int, default=1,
                   help="sample every Nth pixel both axes (fast estimate, no heatmaps)")
    p.add_argument("--mask", action="append", metavar="x,y,w,h",
                   help="rectangle to skip (repeatable), e.g. the speed overlay")
    p.add_argument("--fail-on-added", action="store_true")
    p.add_argument("--fail-on-removed", action="store_true")
    p.add_argument("--fail-on-black", action="store_true")
    p.set_defaults(fn=cmd_compare)

    p = sub.add_parser("findings", help="scaffold correction findings from a compare")
    p.add_argument("compare_json")
    p.add_argument("--out")
    p.set_defaults(fn=cmd_findings)

    p = sub.add_parser("baseline", help="write a committable baseline index of a run")
    p.add_argument("run")
    p.add_argument("--name", required=True, help="e.g. 2026-12-27-stage-balanced")
    p.add_argument("--gate-pct", type=float, default=2.0)
    p.add_argument("--out")
    p.add_argument("--force", action="store_true")
    p.set_defaults(fn=cmd_baseline)

    p = sub.add_parser("check-index", help="hash-check a run against a baseline index")
    p.add_argument("index"); p.add_argument("run")
    p.set_defaults(fn=cmd_check_index)

    p = sub.add_parser("counts", help="draw/triangle counts of two runs side by side")
    p.add_argument("old"); p.add_argument("new")
    p.add_argument("--out")
    p.set_defaults(fn=cmd_counts)

    p = sub.add_parser("validate-recordings",
                       help="check a recordings index against its run folders")
    p.add_argument("index")
    p.add_argument("--runs", required=True,
                   help="folder holding record-<name> run folders")
    p.set_defaults(fn=cmd_validate_recordings)

    p = sub.add_parser("validate-index",
                       help="check a baseline index, optionally against its run")
    p.add_argument("index")
    p.add_argument("--run", help="run folder the index was made from")
    p.set_defaults(fn=cmd_validate_index)

    p = sub.add_parser("health", help="one summary over every committed index")
    p.add_argument("--baselines", default=str(HERE / "baselines"))
    p.add_argument("--runs", help="folder holding record-* and all-balanced runs")
    p.add_argument("--out", help="also write the report as JSON")
    p.add_argument("--json", action="store_true",
                   help="print only the schema-versioned JSON report")
    p.set_defaults(fn=cmd_health)

    p = sub.add_parser("health-diff", help="trend between two health exports")
    p.add_argument("old")
    p.add_argument("new")
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_health_diff)

    p = sub.add_parser("health-history", help="append/trend health exports")
    p.add_argument("action", choices=("append", "trend", "check"))
    p.add_argument("export", nargs="?", help="export file for append")
    p.add_argument("--max-age-hours", type=float, default=24.0)
    p.add_argument("--max-gap-hours", type=float, default=24.0)
    p.add_argument("--now", help="ISO UTC override for check (tests/replay)")
    p.add_argument("--history",
                   default=str(HERE / "baselines" / "health-history.json"))
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_health_history)

    p = sub.add_parser("freeze-check", help="read-only freeze readiness gate")
    p.add_argument("index")
    p.add_argument("--run", help="run folder to verify pictures against")
    p.add_argument("--history",
                   default=str(HERE / "baselines" / "health-history.json"))
    p.add_argument("--max-age-hours", type=float, default=24.0)
    p.add_argument("--max-gap-hours", type=float, default=24.0)
    p.add_argument("--now", help="ISO UTC override (tests/replay)")
    p.add_argument("--pictures-destination",
                   help="named destination, e.g. drive/ci/workspace")
    p.add_argument("--pictures-approved", action="store_true",
                   help="explicit approval for that destination")
    p.add_argument("--json", action="store_true")
    p.add_argument("--out", help="write the evidence packet JSON here")
    p.set_defaults(fn=cmd_freeze_check)

    p = sub.add_parser("freeze-diff", help="trend two freeze packets")
    p.add_argument("old")
    p.add_argument("new")
    p.add_argument("--json", action="store_true")
    p.add_argument("--out", help="write the diff JSON here")
    p.set_defaults(fn=cmd_freeze_diff)

    p = sub.add_parser("freeze-trend", help="trend over freeze packets")
    p.add_argument("packets", nargs="+")
    p.add_argument("--json", action="store_true")
    p.add_argument("--out", help="write the trend JSON here")
    p.set_defaults(fn=cmd_freeze_trend)

    p = sub.add_parser("freeze-trend-check",
                       help="staleness/gap check over a trend export")
    p.add_argument("export")
    p.add_argument("--max-age-hours", type=float, default=24.0)
    p.add_argument("--max-gap-hours", type=float, default=24.0)
    p.add_argument("--now", help="ISO UTC override (tests/replay)")
    p.add_argument("--json", action="store_true")
    p.add_argument("--out", help="write the check JSON here")
    p.set_defaults(fn=cmd_freeze_trend_check)

    p = sub.add_parser("freeze-check-freshness",
                       help="is a trend-check export itself still current")
    p.add_argument("export")
    p.add_argument("--max-age-hours", type=float, default=24.0)
    p.add_argument("--now", help="ISO UTC override (tests/replay)")
    p.add_argument("--json", action="store_true")
    p.add_argument("--out", help="write the freshness JSON here")
    p.set_defaults(fn=cmd_freeze_check_freshness)

    p = sub.add_parser("freshness-history",
                       help="append/trend freshness exports")
    p.add_argument("action", choices=["append", "trend"])
    p.add_argument("export", nargs="?")
    p.add_argument("--ledger",
                   default=str(HERE / "baselines" /
                               "freeze-freshness-history.json"))
    p.add_argument("--max-gap-hours", type=float, default=24.0)
    p.add_argument("--json", action="store_true")
    p.add_argument("--out", help="write the trend JSON here")
    p.set_defaults(fn=cmd_freshness_history)

    p = sub.add_parser("freshness-trend-check",
                       help="staleness/gap check over a freshness trend")
    p.add_argument("export")
    p.add_argument("--max-age-hours", type=float, default=24.0)
    p.add_argument("--max-gap-hours", type=float, default=24.0)
    p.add_argument("--now", help="ISO UTC override (tests/replay)")
    p.add_argument("--json", action="store_true")
    p.add_argument("--out", help="write the check JSON here")
    p.set_defaults(fn=cmd_freshness_trend_check)

    p = sub.add_parser("freshness-trend-diff",
                       help="diff two freshness-trend-check exports")
    p.add_argument("old")
    p.add_argument("new")
    p.add_argument("--json", action="store_true")
    p.add_argument("--out", help="write the diff JSON here")
    p.set_defaults(fn=cmd_freshness_trend_diff)

    p = sub.add_parser("freshness-diff-history",
                       help="sequence over trend-diff exports")
    p.add_argument("exports", nargs="+")
    p.add_argument("--json", action="store_true")
    p.add_argument("--out", help="write the history JSON here")
    p.set_defaults(fn=cmd_freshness_diff_history)

    args = ap.parse_args(argv)
    if args.cmd == "list":
        catalog = load_catalog()
        for s in catalog["suites"]:
            print(f"{s['name']:<15} {s['category']:<12} {s['scene']}  — {s['covers']}")
        for gap in catalog["gaps"]:
            print(f"GAP: {gap}")
        return 0
    return args.fn(args)


if __name__ == "__main__":
    sys.exit(main())
