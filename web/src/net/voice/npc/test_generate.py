import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from generate import PLAN, START, END, check, generate, plan, batches, estimate, verify

ACCOUNT = dict(tier="creator", status="active", character_count=100,
               character_limit=PLAN, next_character_count_reset_unix=END)


class BatchTest(unittest.TestCase):
    def test_estimate(self):
        rows, jobs = plan()
        self.assertEqual(len(jobs), len({(r["voice"], r["line"]) for r in rows}))
        self.assertEqual({j[2] for j in jobs}, {r["file"] for r in rows})
        self.assertLessEqual(sum(len(j[1]) for j in jobs), PLAN)
        self.assertEqual(len({r["npcId"] for r in rows}), 41)
        totals = [(name, len(part), len(clips), estimate(clips)) for name, part, clips in batches(rows, jobs)]
        self.assertEqual(totals[0], ("story", 444, 422, 28027))
        self.assertEqual(totals[1], ("replies", 123, 57, 1292))
        self.assertEqual(sum(t[3] for t in totals), estimate(jobs))
        self.assertEqual(estimate(jobs), 126808)
        self.assertEqual(check(ACCOUNT, estimate(jobs), START), 100)

    def test_limits(self):
        self.assertEqual(check(ACCOUNT, PLAN - 100, START), 100)
        for change, budget, now in [
            ({}, PLAN + 1, START), ({}, 1, START - 1), ({}, 1, END),
            (dict(tier="free"), 1, START), (dict(status="canceled"), 1, START),
            (dict(character_limit=100), 1, START),
            (dict(character_count=PLAN, character_limit=PLAN + 1), 1, START),
            (dict(next_character_count_reset_unix=START), 1, START),
        ]:
            with self.subTest(change=change, budget=budget, now=now), self.assertRaises(ValueError):
                check(ACCOUNT | change, budget, now)

    def test_meter_and_no_replay(self):
        for price in (0, 2, 3):
            account = ACCOUNT.copy()
            posts = []

            def mock(path, data=None):
                if data is None:
                    return account.copy()
                posts.append(data)
                account["character_count"] += price
                return b"mock", "ref"

            with TemporaryDirectory() as root:
                directory = Path(root) / "paid"
                jobs = [("voice", "hi", "a.mp3"), ("voice", "ok", "b.mp3")]

                def run():
                    generate([], jobs, directory, mock, lambda: START)

                if price == 2:
                    run()
                    self.assertEqual(len(posts), 2)
                    self.assertTrue((directory / "manifest.json").exists())
                    (directory / "a.mp3").write_bytes(b"unapproved replacement")
                    self.assertRaisesRegex(ValueError, "Invalid generation record", verify, directory, [], jobs)
                else:
                    self.assertRaises(ValueError, run)
                    self.assertEqual(len(posts), 1)
                    self.assertFalse((directory / "manifest.json").exists())
                self.assertRaises(FileExistsError, run)
                receipts = (directory / "receipts.jsonl").read_text().splitlines()
                self.assertEqual(len(posts), len(receipts))
                self.assertEqual(json.loads(receipts[0])["after"], 100 + price)
