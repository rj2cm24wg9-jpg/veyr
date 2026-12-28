#!/usr/bin/env python3
"""Tests for visual_qc.py. Stdlib only: python3 -m unittest test_visual_qc -v
(run from this folder). Synthetic PNGs only; the real capture is proven by
running the tool on a shot suite, not here."""
import json
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import visual_qc as qc


def solid(w, h, rgb):
    return bytes(rgb) * (w * h)


def write_rgba(path, w, h, rgba, filt=0):
    """Write an RGBA PNG with a chosen filter on every row (codec exercise)."""
    stride = w * 4
    rows, prev = [], bytes(stride)
    for _ in range(h):
        line = bytearray(bytes(rgba) * w)
        enc = bytearray(line)
        if filt == 1:
            for i in range(stride - 1, 3, -1):
                enc[i] = (line[i] - line[i - 4]) & 0xFF
        elif filt == 2:
            for i in range(stride):
                enc[i] = (line[i] - prev[i]) & 0xFF
        elif filt == 3:
            for i in range(stride):
                left = line[i - 4] if i >= 4 else 0
                enc[i] = (line[i] - ((left + prev[i]) >> 1)) & 0xFF
        elif filt == 4:
            for i in range(stride):
                a = line[i - 4] if i >= 4 else 0
                b, c = prev[i], (prev[i - 4] if i >= 4 else 0)
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pred = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                enc[i] = (line[i] - pred) & 0xFF
        rows.append(bytes([filt]) + bytes(enc))
        prev = bytes(line)

    def chunk(kind, payload):
        return (struct.pack(">I", len(payload)) + kind + payload
                + struct.pack(">I", zlib.crc32(kind + payload) & 0xFFFFFFFF))
    Path(path).write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(b"".join(rows)))
        + chunk(b"IEND", b""))


class Codec(unittest.TestCase):
    def test_roundtrip_rgb(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "a.png"
            qc.write_png(p, 4, 3, solid(4, 3, (10, 20, 30)))
            self.assertEqual(qc.read_png(p), (4, 3, solid(4, 3, (10, 20, 30))))

    def test_all_filters_rgba(self):
        with tempfile.TemporaryDirectory() as d:
            for filt in range(5):
                p = Path(d) / f"f{filt}.png"
                write_rgba(p, 7, 5, (200, 100, 50, 255), filt)
                self.assertEqual(qc.read_png(p)[2], solid(7, 5, (200, 100, 50)),
                                 f"filter {filt}")

    def test_not_a_png(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "x.png"
            p.write_bytes(b"nope")
            with self.assertRaises(ValueError):
                qc.read_png(p)


class StatsAndDiff(unittest.TestCase):
    def test_black_and_mean(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "black.png"
            qc.write_png(p, 10, 10, solid(10, 10, (0, 0, 0)))
            st = qc.image_stats(p)
            self.assertEqual(st["black_pct"], 100.0)
            self.assertEqual(st["mean_rgb"], [0.0, 0.0, 0.0])

    def test_identical_and_changed(self):
        with tempfile.TemporaryDirectory() as d:
            a, b, heat = Path(d) / "a.png", Path(d) / "b.png", Path(d) / "h.png"
            qc.write_png(a, 10, 10, solid(10, 10, (100, 100, 100)))
            qc.write_png(b, 10, 10, solid(10, 10, (100, 100, 100)))
            self.assertEqual(qc.diff_images(a, b)["status"], "identical")
            rgb = bytearray(solid(10, 10, (100, 100, 100)))
            rgb[0:30] = solid(10, 1, (255, 100, 100))  # top row: 10% of pixels
            qc.write_png(b, 10, 10, bytes(rgb))
            row = qc.diff_images(a, b, heat)
            self.assertEqual(row["status"], "changed")
            self.assertEqual(row["changed_pct"], 10.0)
            self.assertEqual(row["max_delta"], 155)
            self.assertTrue(heat.exists())

    def test_stride_and_hash_shortcut(self):
        with tempfile.TemporaryDirectory() as d:
            a, b = Path(d) / "a.png", Path(d) / "b.png"
            qc.write_png(a, 20, 20, solid(20, 20, (100, 100, 100)))
            qc.write_png(b, 20, 20, solid(20, 20, (100, 100, 100)))
            row = qc.diff_images(a, b)
            self.assertTrue(row["identical_bytes"])
            rgb = bytearray(solid(20, 20, (100, 100, 100)))
            for i in range(0, len(rgb), 3):
                rgb[i] = 200
            qc.write_png(b, 20, 20, bytes(rgb))
            row = qc.diff_images(a, b, stride=2)
            self.assertEqual(row["changed_pct"], 100.0)
            self.assertEqual(row["sampled_stride"], 2)

    def test_mask(self):
        with tempfile.TemporaryDirectory() as d:
            a, b = Path(d) / "a.png", Path(d) / "b.png"
            qc.write_png(a, 10, 10, solid(10, 10, (0, 0, 0)))
            rgb = bytearray(solid(10, 10, (0, 0, 0)))
            rgb[0:30] = solid(10, 1, (255, 255, 255))
            qc.write_png(b, 10, 10, bytes(rgb))
            self.assertEqual(qc.diff_images(a, b)["changed_pct"], 10.0)
            row = qc.diff_images(a, b, masks=[(0, 0, 10, 1)])
            self.assertEqual(row["changed_pct"], 0.0)
            self.assertEqual(row["masked_rects"], [[0, 0, 10, 1]])

    def test_resized(self):
        with tempfile.TemporaryDirectory() as d:
            a, b = Path(d) / "a.png", Path(d) / "b.png"
            qc.write_png(a, 4, 4, solid(4, 4, (1, 2, 3)))
            qc.write_png(b, 8, 4, solid(8, 4, (1, 2, 3)))
            self.assertEqual(qc.diff_images(a, b)["status"], "resized")


class ManifestCompareFindings(unittest.TestCase):
    def make_run(self, folder, colour):
        (folder / "world").mkdir(parents=True)
        qc.write_png(folder / "world" / "1_hearthfen.png", 8, 8, solid(8, 8, colour))
        qc.write_png(folder / "world" / "2_hill.png", 8, 8, solid(8, 8, (9, 9, 9)))

    def test_end_to_end_cli(self):
        with tempfile.TemporaryDirectory() as d:
            old, new = Path(d) / "old", Path(d) / "new"
            self.make_run(old, (50, 60, 70))
            self.make_run(new, (200, 60, 70))
            manifest = qc.build_manifest(new)
            self.assertEqual(len(manifest["images"]), 2)
            self.assertTrue((new / "contact-sheet.html").exists())
            tool = str(Path(__file__).parent / "visual_qc.py")
            # 50% of pixels changed in one picture: over the 2% gate
            proc = subprocess.run([sys.executable, tool, "compare", str(old), str(new)],
                                  capture_output=True, text=True)
            self.assertEqual(proc.returncode, 1, proc.stdout + proc.stderr)
            report = json.loads((new / "compare" / "compare.json").read_text())
            self.assertEqual(report["summary"]["changed"], 1)
            self.assertEqual(report["summary"]["identical"], 1)
            self.assertTrue((new / "compare" / "compare.html").exists())
            self.assertTrue((new / "compare" / "diff" / "world" / "1_hearthfen.png").exists())
            # same run against itself passes the gate
            proc = subprocess.run([sys.executable, tool, "compare", str(new), str(new),
                                   "--out", str(Path(d) / "self")],
                                  capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
            # findings scaffold carries the changed picture only
            out = Path(d) / "findings.json"
            proc = subprocess.run([sys.executable, tool, "findings",
                                   str(new / "compare" / "compare.json"),
                                   "--out", str(out)], capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
            findings = json.loads(out.read_text())["findings"]
            self.assertEqual([f["picture"] for f in findings], ["world/1_hearthfen.png"])
            self.assertEqual(findings[0]["status"], "open")

    def test_baseline_index_and_check(self):
        with tempfile.TemporaryDirectory() as d:
            run = Path(d) / "run"
            (run / "world").mkdir(parents=True)
            qc.write_png(run / "world" / "a.png", 4, 4, solid(4, 4, (10, 20, 30)))
            index = qc.baseline_index(run, "test-base", 5.0)
            self.assertEqual(index["name"], "test-base")
            self.assertEqual(index["gate_pct"], 5.0)
            self.assertIn("sha256", index["images"]["world/a.png"])
            result = qc.check_index(index, run)
            self.assertEqual(result["pictures"]["world/a.png"], "identical")
            qc.write_png(run / "world" / "a.png", 4, 4, solid(4, 4, (200, 20, 30)))
            qc.build_manifest(run)
            result = qc.check_index(index, run)
            self.assertEqual(result["pictures"]["world/a.png"], "changed")

    def test_counts_and_findings_provenance(self):
        with tempfile.TemporaryDirectory() as d:
            for name, preset, draws in (("old", "balanced", 440), ("new", "performance", 300)):
                folder = Path(d) / name
                folder.mkdir()
                (folder / "manifest.json").write_text(json.dumps({
                    "preset": preset,
                    "suites": {"world": {"counts": {
                        "1_hearthfen": {"draw_calls": draws, "triangles": 1000}}}}}))
            result = qc.count_rows(Path(d) / "old", Path(d) / "new")
            self.assertEqual(result["rows"][0]["old_draw_calls"], 440)
            self.assertEqual(result["rows"][0]["new_draw_calls"], 300)
            compare = Path(d) / "compare.json"
            compare.write_text(json.dumps({
                "old": "a", "new": "b", "gate": {"max_changed_pct": 5.0},
                "created_utc": "2026-12-27T00:00:00Z",
                "summary": {"removed": []},
                "pictures": {"world/x.png": {"status": "changed", "changed_pct": 9.0}}}))
            out = Path(d) / "findings.json"
            args = type("A", (), {"compare_json": str(compare), "out": str(out)})()
            self.assertEqual(qc.cmd_findings(args), 0)
            record = json.loads(out.read_text())
            self.assertEqual(record["provenance"]["gate"]["max_changed_pct"], 5.0)
            self.assertEqual(record["findings"][0]["verify_with"], "world/x.png")

    def test_catalog_scenes_exist(self):
        catalog = qc.load_catalog()
        names = [s["name"] for s in catalog["suites"]]
        self.assertEqual(len(names), len(set(names)))
        for suite in catalog["suites"]:
            scene = qc.NATIVE / suite["scene"].removeprefix("res://")
            self.assertTrue(scene.exists(), f"{suite['name']}: {scene} missing")

    def test_classify_log(self):
        log = "\n".join([
            "ERROR: Required Vulkan instance extension VK_KHR_surface not found.",
            "WARNING: switching to OpenGL 3.",
            "SCRIPT ERROR: something broke",
            "ERROR: a real failure",
        ])
        errors, warnings = qc.classify_log(log)
        self.assertEqual(len(errors), 2)
        self.assertEqual(len(warnings), 2)
        renderer = qc.parse_renderer(
            "OpenGL API 4.5 - Compatibility - Using Device: llvmpipe (LLVM 20)\n"
            "WARNING: drivers seem not to support Vulkan, switching to OpenGL 3.")
        self.assertTrue(renderer["fell_back_to_opengl"])
        self.assertIn("llvmpipe", renderer["device"])

    def test_validate_recordings(self):
        with tempfile.TemporaryDirectory() as tmp:
            runs = Path(tmp)
            folder = runs / "record-demo"
            (folder / "frames").mkdir(parents=True)
            (folder / "sampled").mkdir()
            for i in range(3):
                (folder / "frames" / f"frame{i}.png").write_bytes(b"x")
            (folder / "sampled" / "000.png").write_bytes(b"x")
            (folder / "manifest.json").write_text(json.dumps({"recording": {
                "exit": 0, "errors": [], "frames_written": 3,
                "uniform_sampled_pct": 33.3}}))
            index = {"recordings": {
                "demo": {"frames_written": 3},
                "loop": {"status": "blocked", "reason": "script error"}}}
            problems, flags = qc.validate_recordings(index, runs)
            self.assertEqual(problems, [])
            self.assertEqual(len(flags), 2)  # uniform share + blocked
            index["recordings"]["demo"]["frames_written"] = 99
            problems, _ = qc.validate_recordings(index, runs)
            self.assertEqual(len(problems), 1)

    def test_validate_index(self):
        index = {"name": "demo", "suites": {
                     "world": {"exit": 0, "pictures": 1, "errors": []},
                     "loop": {"exit": "timeout", "pictures": 2,
                              "errors": ["SCRIPT ERROR x"]}},
                 "images": {"world/a.png": {"sha256": "0" * 64,
                                            "black_pct": 99.5, "lum_std": 3}}}
        problems, flags = qc.validate_index(index)
        self.assertEqual(problems, [])
        self.assertEqual(len(flags), 3)  # failed suite, near-black, uniform
        index["suites"]["world"]["pictures"] = 5
        problems, _ = qc.validate_index(index)
        self.assertEqual(len(problems), 1)

    def test_health_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            (base / "a.json").write_text(json.dumps({
                "name": "a", "suites": {"loop": {"exit": "timeout",
                                                 "errors": ["x"]}},
                "images": {}}))
            (base / "r.json").write_text(json.dumps({"recordings": {
                "loop": {"status": "blocked", "reason": "script error"}}}))
            report = qc.health_report(base)
            self.assertEqual(report["problems"], 0)
            self.assertEqual(report["flags"], 3)  # failed, unchecked, blocked
            self.assertEqual(report["schema"], "veyrmarch-visual-qc-health/1")
            self.assertEqual(report["verdict"], "flags-only")
            self.assertEqual(qc.validate_health(report), [])
            report["flags"] = 0  # averaging flags away must not validate
            self.assertTrue(qc.validate_health(report))

    def test_health_diff(self):
        def report(flags, problems=()):
            return {"schema": "veyrmarch-visual-qc-health/1",
                    "generated_utc": "2026-12-28T00:00:00Z",
                    "verdict": "problems" if problems else
                               "flags-only" if flags else "clean",
                    "sections": [{"file": "a.json", "kind": "stills",
                                  "count": 1, "problems": list(problems),
                                  "flags": list(flags)}],
                    "problems": len(problems), "flags": len(flags)}
        diff = qc.health_diff(report(["first-loop FAILED", "old flag"]),
                              report(["first-loop FAILED", "new flag"]))
        self.assertEqual(diff["flags"]["persistent"],
                         ["a.json: first-loop FAILED"])
        self.assertEqual(diff["flags"]["new"], ["a.json: new flag"])
        self.assertEqual(diff["flags"]["resolved"], ["a.json: old flag"])
        bad = report([]); bad["schema"] = "other/9"
        with self.assertRaises(ValueError):
            qc.health_diff(report([]), bad)

    def test_health_history(self):
        def report(stamp, flags):
            return {"schema": "veyrmarch-visual-qc-health/1",
                    "generated_utc": stamp,
                    "verdict": "flags-only" if flags else "clean",
                    "sections": [{"file": "a.json", "kind": "stills",
                                  "count": 1, "problems": [],
                                  "flags": list(flags)}],
                    "problems": 0, "flags": len(flags)}
        history = {}
        qc.history_append(history, report("2026-12-28T01:00:00Z", ["loop FAILED"]))
        qc.history_append(history, report("2026-12-28T02:00:00Z",
                                          ["loop FAILED", "uniform"]))
        qc.history_append(history, report("2026-12-28T03:00:00Z", ["loop FAILED"]))
        with self.assertRaises(ValueError):  # duplicate timestamp
            qc.history_append(history, report("2026-12-28T03:00:00Z", []))
        with self.assertRaises(ValueError):  # out of order
            qc.history_append(history, report("2026-12-28T02:30:00Z", []))
        trend = qc.history_trend(history)
        self.assertEqual(trend["points"], 3)
        self.assertEqual(trend["span_persistent"]["flags"],
                         ["a.json: loop FAILED"])
        self.assertEqual(trend["steps"][0]["flags"]["new"], ["a.json: uniform"])
        self.assertEqual(trend["steps"][1]["flags"]["resolved"],
                         ["a.json: uniform"])

    def test_history_check(self):
        def report(stamp):
            return {"schema": "veyrmarch-visual-qc-health/1",
                    "generated_utc": stamp, "verdict": "flags-only",
                    "sections": [{"file": "a.json", "kind": "stills",
                                  "count": 1, "problems": [],
                                  "flags": ["loop FAILED"]}],
                    "problems": 0, "flags": 1}
        history = {"schema": qc.HISTORY_SCHEMA,
                   "entries": [report("2026-12-28T01:00:00Z"),
                               report("2026-12-29T03:00:00Z")]}
        now = qc._parse_utc("2026-12-30T03:00:00Z")
        result = qc.history_check(history, now, 24.0, 24.0)
        self.assertEqual(len(result["flags"]), 1)  # 26h gap; age exactly 24h ok
        self.assertIn("GAP", result["flags"][0])
        stale = qc.history_check(history, qc._parse_utc("2026-12-31T00:00:00Z"),
                                 24.0, 48.0)
        self.assertIn("STALE", stale["flags"][0])
        with self.assertRaises(ValueError):
            qc.history_check({"schema": "x", "entries": []}, now, 24, 24)
        bad = {"schema": qc.HISTORY_SCHEMA, "entries": [report("not-a-time")]}
        with self.assertRaises(ValueError):
            qc.history_check(bad, now, 24, 24)

    def test_freeze_check(self):
        index = {"name": "demo", "git": {"commit": "abc", "dirty": False},
                 "suites": {"world": {"exit": 0, "pictures": 0, "errors": []}},
                 "images": {}}
        entry = {"schema": "veyrmarch-visual-qc-health/1",
                 "generated_utc": "2026-12-28T01:00:00Z",
                 "verdict": "flags-only",
                 "sections": [{"file": "a.json", "kind": "stills", "count": 1,
                               "problems": [], "flags": ["loop FAILED"]}],
                 "problems": 0, "flags": 1}
        history = {"schema": qc.HISTORY_SCHEMA, "entries": [entry]}
        now = qc._parse_utc("2026-12-28T02:00:00Z")
        ready = qc.freeze_check(index, None, history, now,
                                pictures_approved=True,
                                pictures_destination="workspace")
        self.assertEqual(ready["verdict"], "READY")
        unapproved = qc.freeze_check(index, None, history, now)
        self.assertEqual(unapproved["verdict"], "NOT-READY")
        self.assertEqual(len(unapproved["reasons"]), 2)
        self.assertEqual(qc.validate_freeze_packet(ready), [])
        self.assertEqual(qc.validate_freeze_packet(unapproved), [])
        tampered = dict(unapproved, verdict="READY")
        self.assertTrue(qc.validate_freeze_packet(tampered))
        dirty = dict(index, git={"commit": "abc", "dirty": True})
        self.assertEqual(qc.freeze_check(
            dirty, None, history, now, pictures_approved=True,
            pictures_destination="workspace")["verdict"], "NOT-READY")

    def test_freeze_diff(self):
        def packet(reasons, flags):
            return {"schema": "veyrmarch-visual-qc-freeze-check/1",
                    "generated_utc": "2026-12-28T01:00:00Z", "index": "demo",
                    "commit": "abc",
                    "verdict": "READY" if not reasons else "NOT-READY",
                    "reasons": sorted(reasons), "flags": sorted(flags),
                    "inputs": {"pictures_approved": False},
                    "pictures_approved": False, "read_only": True}
        diff = qc.freeze_diff(packet(["dirty"], ["loop FAILED"]),
                              packet([], ["loop FAILED"]))
        self.assertEqual(diff["verdict"], {"old": "NOT-READY", "new": "READY"})
        self.assertEqual(diff["reasons"]["resolved"], ["dirty"])
        self.assertEqual(diff["flags"]["persistent"], ["loop FAILED"])
        with self.assertRaises(ValueError):
            qc.freeze_diff(packet([], []), {"schema": "unknown/9"})
        self.assertEqual(qc.validate_freeze_diff(diff), [])
        tampered = dict(diff, verdict={"old": "NOT-READY", "new": "READY"})
        tampered["reasons"] = {"added": ["x"], "resolved": [],
                               "persistent": []}
        self.assertTrue(qc.validate_freeze_diff(tampered))

    def test_freeze_trend(self):
        def packet(stamp, reasons, flags):
            return {"schema": "veyrmarch-visual-qc-freeze-check/1",
                    "generated_utc": stamp, "index": "demo", "commit": "abc",
                    "verdict": "READY" if not reasons else "NOT-READY",
                    "reasons": sorted(reasons), "flags": sorted(flags),
                    "inputs": {"pictures_approved": False},
                    "pictures_approved": False, "read_only": True}
        trend = qc.freeze_trend([
            packet("2026-12-28T01:00:00Z", ["dirty"], ["loop FAILED"]),
            packet("2026-12-28T02:00:00Z", ["dirty"], ["loop FAILED"]),
            packet("2026-12-28T03:00:00Z", [], ["loop FAILED"])])
        self.assertEqual(trend["verdicts"],
                         ["NOT-READY", "NOT-READY", "READY"])
        self.assertEqual(trend["ages"]["reasons"]["dirty"]["age_exports"], 3)
        self.assertFalse(trend["ages"]["reasons"]["dirty"]["still_present"])
        self.assertTrue(trend["ages"]["flags"]["loop FAILED"]["still_present"])
        with self.assertRaises(ValueError):
            qc.freeze_trend([packet("2026-12-28T01:00:00Z", [], []),
                             {"schema": "unknown/9"}])
        self.assertEqual(qc.validate_freeze_trend(trend), [])
        tampered = json.loads(json.dumps(trend))
        tampered["verdicts"][-1] = "NOT-READY"
        self.assertTrue(qc.validate_freeze_trend(tampered))
        fresh = qc.freeze_trend_check(
            trend, qc._parse_utc("2026-12-28T04:00:00Z"), 24.0, 24.0)
        self.assertTrue(fresh["current"])
        stale = qc.freeze_trend_check(
            trend, qc._parse_utc("2026-12-30T04:00:00Z"), 24.0, 24.0)
        self.assertFalse(stale["current"])
        self.assertIn("historical, not current", stale["flags"][0])
        with self.assertRaises(ValueError):
            qc.freeze_trend_check({"schema": "x"},
                                  qc._parse_utc("2026-12-28T04:00:00Z"))
        self.assertEqual(qc.validate_freeze_trend_check(fresh), [])
        self.assertEqual(qc.validate_freeze_trend_check(stale), [])
        tampered = dict(stale, current=True, flags=[])
        self.assertTrue(qc.validate_freeze_trend_check(tampered))
        now_fresh = qc.freeze_check_freshness(
            fresh, qc._parse_utc("2026-12-28T05:00:00Z"), 24.0)
        self.assertTrue(now_fresh["current"])
        later = qc.freeze_check_freshness(
            fresh, qc._parse_utc("2026-12-30T05:00:00Z"), 24.0)
        self.assertFalse(later["current"])
        self.assertIn("historical, not current", later["flags"][0])
        with self.assertRaises(ValueError):
            qc.freeze_check_freshness({"schema": "x"},
                                      qc._parse_utc("2026-12-28T05:00:00Z"))
        self.assertEqual(qc.validate_freeze_freshness(now_fresh), [])
        self.assertEqual(qc.validate_freeze_freshness(later), [])
        relabelled = dict(later, current=True, flags=[])
        self.assertTrue(qc.validate_freeze_freshness(relabelled))
        ledger = qc.freshness_history_append(None, now_fresh)
        ledger = qc.freshness_history_append(ledger, later)
        trend = qc.freshness_history_trend(ledger)
        self.assertEqual(trend["points"], 2)
        self.assertTrue(any(f.startswith("REGRESSION")
                            for f in trend["flags"]))
        with self.assertRaises(ValueError):
            qc.freshness_history_append(ledger, now_fresh)
        self.assertEqual(qc.validate_freshness_trend(trend), [])
        edited = dict(trend, flags=[])
        self.assertTrue(qc.validate_freshness_trend(edited))
        stale_trend = qc.freshness_trend_check(
            trend, qc._parse_utc("2027-01-01T05:00:00Z"))
        self.assertFalse(stale_trend["current"])
        self.assertTrue(any("historical, not current" in f
                            for f in stale_trend["flags"]))
        with self.assertRaises(ValueError):
            qc.freshness_trend_check({"schema": "x"},
                                     qc._parse_utc("2026-12-28T05:00:00Z"))
        self.assertEqual(qc.validate_freshness_trend_check(stale_trend), [])
        relabelled = dict(stale_trend, current=True, flags=[])
        self.assertTrue(qc.validate_freshness_trend_check(relabelled))
        fresh_check = qc.freshness_trend_check(
            trend, qc._parse_utc("2026-12-30T06:00:00Z"))
        diff = qc.freshness_trend_check_diff(fresh_check, stale_trend)
        self.assertTrue(diff["worsened"])
        self.assertTrue(diff["flags_added"])
        with self.assertRaises(ValueError):
            qc.freshness_trend_check_diff(stale_trend, fresh_check)
        self.assertEqual(qc.validate_freshness_trend_diff(diff), [])
        improved = dict(diff, worsened=False)
        self.assertTrue(qc.validate_freshness_trend_diff(improved))
        later_check = qc.freshness_trend_check(
            trend, qc._parse_utc("2027-01-02T05:00:00Z"))
        diff2 = qc.freshness_trend_check_diff(stale_trend, later_check)
        history = qc.freshness_diff_history([diff, diff2])
        self.assertEqual(history["points"], 2)
        self.assertEqual(history["worsened_streak"], 2)
        with self.assertRaises(ValueError):
            qc.freshness_diff_history([diff2, diff])
        self.assertEqual(qc.validate_freshness_diff_history(history), [])
        improved = dict(history, worsened_streak=0, worsened_at=[])
        self.assertTrue(qc.validate_freshness_diff_history(improved))

    def test_parse_counts(self):
        log = ("1_hearthfen, balanced: seen 412 draw calls 890123 triangles, "
               "shadows 96 draw calls 210000 triangles, HUD 14 draw calls, nodes 3210")
        counts = qc.parse_counts(log)
        self.assertEqual(counts["1_hearthfen"]["draw_calls"], 412)
        self.assertEqual(counts["1_hearthfen"]["triangles"], 890123)


if __name__ == "__main__":
    unittest.main()
