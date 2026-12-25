import json
import unittest
from voice_package import HERE, aliases


class MappingTests(unittest.TestCase):
    def setUp(self):
        self.line = json.loads((HERE / "village_lines.json").read_text())[0]
        self.row = dict(npcId=self.line["npc"], line=self.line["line"], subtitle=self.line["subtitle"],
                        questState="hail:day", file="1"*64 + ".mp3")

    def test_maps_exact_cue(self):
        key = self.line["clip"] + ".mp3"
        self.assertEqual(aliases([self.line], [self.row]), {key: self.row["file"]})

    def test_rejects_wrong_speaker_state_or_text(self):
        for field in ("npcId", "questState", "line", "subtitle"):
            with self.subTest(field=field), self.assertRaises(ValueError):
                aliases([self.line], [{**self.row, field: "other"}])

    def test_rejects_ambiguous_recording(self):
        with self.assertRaises(ValueError):
            aliases([self.line], [self.row, {**self.row, "file": "a"*64 + ".mp3"}])

    def test_rejects_nonlocal_filename(self):
        with self.assertRaises(ValueError):
            aliases([self.line], [{**self.row, "file": "../other.mp3"}])

    def test_all_cues_paired_and_unique(self):
        lines = json.loads((HERE / "village_lines.json").read_text())
        self.assertEqual(len({line["npc"] for line in lines}), 12)
        self.assertEqual(len({line["clip"] for line in lines}), 24)
        for npc in {line["npc"] for line in lines}:
            self.assertEqual(sum(line["npc"] == npc for line in lines), 2)


if __name__ == "__main__":
    unittest.main()
