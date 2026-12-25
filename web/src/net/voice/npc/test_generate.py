import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, MagicMock
import generate as g

rows = json.loads((g.ROOT/"manifest.json").read_text())
clips = g.validate(rows)
cast = {r["npc"]:dict(voice_id="A"*20, beta=False, commercial=True, rate=1, evidence="fixture") for r in clips}

class Billing(unittest.TestCase):
    def test_estimate(self):
        self.assertEqual(len(clips), 422)
        self.assertEqual(g.estimate(clips), 27829)
        self.assertEqual(g.approved(clips, cast, 27829), 27829)
        self.assertRaises(ValueError, g.approved, clips, cast, 27830)
        self.assertRaises(ValueError, g.approved, clips*2, cast, 55658)

    def test_manifest(self):
        for change in [dict(subtitle=""), dict(range=-1), dict(clip="bad"), dict(profile="other")]:
            self.assertRaises(ValueError, g.validate, [rows[0] | change])
        self.assertRaises(ValueError, g.validate, [rows[0], rows[0]])

    def test_rights(self):
        for day in ["2026-12-24", "2027-01-24"]:
            g.window(day)
        for day in ["2026-12-23","2027-01-25"]:
            self.assertRaises(ValueError, g.window, day)
        for change in [dict(beta=True), dict(commercial=False), dict(rate=2), dict(evidence="")]:
            self.assertRaises(ValueError, g.approved, clips, cast | {"tanic":cast["tanic"] | change}, 27829)

    def test_ambiguous_charge_stops_without_retry(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(g.os.environ, ELEVENLABS_API_KEY="fixture"), \
                patch.object(g, "balance", return_value=100), patch.object(g, "api", side_effect=TimeoutError) as call:
            dest = Path(tmp)/"batch"
            self.assertRaises(TimeoutError, g.generate, clips, cast, 27829, dest)
            self.assertRaises(FileExistsError, g.generate, clips, cast, 27829, dest)
            self.assertEqual(call.call_count, 1)
            self.assertEqual(json.loads((dest/"receipts.jsonl").read_text())["status"], "pending")

    def test_subscription(self):
        with patch.object(g, "window"), patch.object(g, "api") as api:
            for tier, used in [("free",0),("creator",130999)]:
                api.return_value.__enter__.return_value.read.return_value = json.dumps(dict(
                    tier=tier,status="active",character_count=used,character_limit=131000))
                self.assertRaises(ValueError, g.balance, 27829)
