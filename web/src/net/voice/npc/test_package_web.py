import hashlib
import tempfile
import unittest
from pathlib import Path

from generate import batches, estimate, occupied, plan, split_story
from package_web import catalogue


class WebPackageTest(unittest.TestCase):
    def test_first_playable_is_a_partition(self):
        _, rows, jobs = next(batches(*plan()))
        village, rest = split_story(rows, jobs)
        self.assertEqual(len(village[2]), 24)
        self.assertEqual(estimate(village[2]), 524)
        self.assertEqual(estimate(rest[2]), 27503)
        self.assertEqual(sorted(village[2] + rest[2]), sorted(jobs))
        self.assertEqual(len(village[1]) + len(rest[1]), len(rows))
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "village").mkdir()
            self.assertTrue(occupied(root, [("story", rows, jobs)]))
            self.assertTrue(occupied(root, [village]))
            self.assertFalse(occupied(root, [rest]))
            (root / "story").mkdir()
            self.assertTrue(occupied(root, [rest]))

    def test_caption_and_audio_integrity(self):
        line = dict(id="tanic.HAILS.0", npc="tanic", questState="HAILS", clip="d11521cba0caaddcb48d",
                    line="Good morning.", subtitle="Good morning.", range=12)
        row = dict(npcId="tanic", questState="hail:day", line=line["line"], subtitle=line["line"],
                   voiceProfile="George", file="a" * 64 + ".mp3")
        info, files = catalogue([line], [row], 1, "0.1.0")
        entry = info["lines"][line["id"]]
        self.assertIsNone(entry["audio"])
        self.assertEqual(files, {})
        self.assertEqual(entry["text"]["sha256"], hashlib.sha256(line["line"].encode()).hexdigest())
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / row["file"]).write_bytes(b"fixture")
            updated, files = catalogue([line], [row], 2, "0.1.0", Path(tmp))
            sound = updated["lines"][line["id"]]["audio"]
            self.assertEqual(sound["bytes"], 7)
            self.assertEqual(files[sound["path"]], b"fixture")
            self.assertEqual(sound["sha256"], hashlib.sha256(b"fixture").hexdigest())
        for invalid in ([line, line], [dict(line, subtitle="wrong")], [dict(line, clip="../bad")]):
            self.assertRaises(ValueError, catalogue, invalid, [row], 1, "0.1.0")
        self.assertRaises(ValueError, catalogue, [line], [row, row], 1, "0.1.0")

    def test_optional_proximity_handoff_is_preserved_and_verified(self):
        import json
        from zipfile import ZipFile
        from package_web import digest, update

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src = root / "source.zip"
            target = root / "updated"
            tag = b'<script src="proximity.js"></script>'
            data = {
                "index.html": b'<a href="./r1/index.html">Play</a>',
                "r1/index.html": b'<script src="content.js" data-release="1"></script>' +
                                 tag + b'<script src="npc.js"></script>',
                "r1/proximity.js": b"/* opaque host-owned room bridge */",
                "r1/npc.js": b"old",
                **{"r1/" + path: b"game" for path in ("index.pck", "index.wasm", "index.js", "content.js")},
            }
            overlay = {"npc.js": b"new", "npc-voice/manifest.json": b"{}"}

            def pack():
                meta = dict(schema=1, game="hearthfen", version="0.1.0", release=1,
                            entry="r1/index.html", threads=False, requiresCrossOriginIsolation=False,
                            cache={"r1/*": "immutable"}, files={k: digest(v) for k, v in data.items()})
                with ZipFile(src, "w") as z:
                    z.writestr("content-manifest.json", json.dumps(meta))
                    for name, contents in data.items():
                        z.writestr(name, contents)

            def advance():
                update(src, target, 2, "0.1.0", {"lines": {}}, overlay)

            pack()
            advance()
            with ZipFile(target / "Hearthfen-WebView2.zip") as z:
                meta = json.loads(z.read("content-manifest.json"))
                self.assertEqual(z.read("r2/proximity.js"), data["r1/proximity.js"])
                self.assertEqual(meta["files"]["r2/proximity.js"], digest(data["r1/proximity.js"]))
                self.assertEqual(z.read("r2/index.html"), data["r1/index.html"].replace(b'"1"', b'"2"'))
                self.assertEqual(z.read("r2/npc.js"), b"new")
            data["r1/index.html"] = data["r1/index.html"].replace(tag, b"")
            pack()
            self.assertRaisesRegex(ValueError, "Mismatched proximity", advance)
            data["r1/index.html"] += tag
            pack()
            self.assertRaisesRegex(ValueError, "Mismatched proximity", advance)
