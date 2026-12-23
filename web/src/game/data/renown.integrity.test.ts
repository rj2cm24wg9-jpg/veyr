import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  STUDY_AT, MASTER_AT, STUDY_NAMES, studyRank, studyNotes, studyNext,
  REMARK_IDS, remark, RUMOURS, nextRumour, placesView,
  TITLE_IDS, UNMARKED, epithet,
  CHARM_IDS, charms, charmKey,
  TROPHY_IDS, trophies, trophyLines,
  REMATCH, rematchCrowns,
} from "./renown.ts";

const mv = (id: string, rank: number) => ({ id, rank } as unknown as import("./marks.ts").MarkView);
const VALID_SHAPES = new Set(["fang", "bone", "coin", "cog", "ring", "feather", "stone", "horn", "awl", "shell"]);

/* ── unique id lists ─────────────────────────────────────── */

describe("id uniqueness", () => {
  for (const [name, ids] of [["REMARK_IDS", REMARK_IDS], ["TITLE_IDS", TITLE_IDS], ["CHARM_IDS", CHARM_IDS], ["TROPHY_IDS", TROPHY_IDS], ["RUMOURS", Object.keys(RUMOURS)]] as const) {
    test(`${name} has no duplicates`, () => assert.equal(new Set(ids).size, ids.length));
  }
});

describe("mark-id sets match", () => {
  test("REMARK_IDS, TITLE_IDS and CHARM_IDS are the same set", () => {
    const r = new Set(REMARK_IDS), t = new Set(TITLE_IDS), c = new Set(CHARM_IDS);
    assert.deepStrictEqual(r, t);
    assert.deepStrictEqual(t, c);
  });
});

/* ── remark ───────────────────────────────────────────────── */

describe("remark", () => {
  for (const id of REMARK_IDS) {
    for (const rank of [1, 2, 3]) {
      test(`${id} rank ${rank} yields non-empty line with correct key`, () => {
        const r = remark([mv(id, rank)]);
        assert.ok(r);
        assert.equal(r.key, `${id}${rank}`);
        assert.ok(r.line.length > 0);
      });
    }
  }
  test("unknown mark id ignored", () => assert.equal(remark([mv("zzz", 2)]), null));
  test("rank 0 ignored", () => assert.equal(remark([mv(REMARK_IDS[0], 0)]), null));
});

/* ── epithet ──────────────────────────────────────────────── */

describe("epithet", () => {
  for (const id of TITLE_IDS) {
    test(`${id} ranks 1-3 yield distinct non-empty epithets`, () => {
      const names = [1, 2, 3].map((r) => epithet([mv(id, r)]));
      names.forEach((n) => assert.ok(n.length > 0 && n !== UNMARKED));
      assert.equal(new Set(names).size, 3);
    });
  }
  test("unknown id returns UNMARKED", () => assert.equal(epithet([mv("zzz", 2)]), UNMARKED));
  test("empty marks returns UNMARKED", () => assert.equal(epithet([]), UNMARKED));
});

/* ── charms ───────────────────────────────────────────────── */

describe("charms", () => {
  for (const id of CHARM_IDS) {
    test(`${id} charm valid across ranks`, () => {
      const cs = [1, 2, 3].map((r) => charms([mv(id, r)])[0]);
      cs.forEach((c) => {
        assert.ok(VALID_SHAPES.has(c.shape));
        assert.ok(c.color >= 0 && c.color <= 0xffffff);
      });
      assert.ok(cs[1].size > cs[0].size && cs[2].size > cs[1].size, "size increases");
      assert.equal(cs[0].glow, false);
      assert.equal(cs[1].glow, false);
      assert.equal(cs[2].glow, true);
    });
  }
  test("unknown id produces no charm", () => assert.equal(charms([mv("zzz", 2)]).length, 0));
  test("charmKey changes with rank", () => {
    const a = charms([mv(CHARM_IDS[0], 1)]), b = charms([mv(CHARM_IDS[0], 2)]);
    assert.notEqual(charmKey(a), charmKey(b));
  });
});

/* ── RUMOURS / placesView / nextRumour ────────────────────── */

describe("RUMOURS", () => {
  test("entries have non-empty zone, name, line", () => {
    for (const [, r] of Object.entries(RUMOURS)) {
      assert.ok(r.zone.length > 0);
      assert.ok(r.name.length > 0);
      assert.ok(r.line.length > 0);
    }
  });
  test("placesView returns all keys", () => {
    const pv = placesView([], () => false);
    assert.equal(pv.length, Object.keys(RUMOURS).length);
    assert.deepStrictEqual(pv.map((p) => p.id).sort(), Object.keys(RUMOURS).sort());
  });
  test("nextRumour prefers current zone", () => {
    const first = Object.entries(RUMOURS).find(([, r]) => r.zone === "over");
    if (first) assert.equal(nextRumour("over", [], () => false), first[0]);
  });
  test("nextRumour skips heard and found", () => {
    const ids = Object.keys(RUMOURS);
    assert.equal(nextRumour("x", ids, () => false), null);
    assert.equal(nextRumour("x", [], () => true), null);
  });
});

/* ── trophies ─────────────────────────────────────────────── */

describe("trophies", () => {
  test("unique non-empty names and valid colours", () => {
    const ts = trophies({});
    const names = ts.map((t) => t.name);
    assert.equal(new Set(names).size, names.length);
    ts.forEach((t) => {
      assert.ok(t.name.length > 0);
      assert.ok(t.color >= 0 && t.color <= 0xffffff);
    });
  });
  test("won/gilded thresholds", () => {
    const none = trophies({});
    none.forEach((t) => { assert.equal(t.won, false); assert.equal(t.gilded, false); });
    const once = trophies(Object.fromEntries(TROPHY_IDS.map((id) => ["boss_" + id, 1])));
    once.forEach((t) => { assert.equal(t.won, true); assert.equal(t.gilded, false); });
    const twice = trophies(Object.fromEntries(TROPHY_IDS.map((id) => ["boss_" + id, 2])));
    twice.forEach((t) => { assert.equal(t.won, true); assert.equal(t.gilded, true); });
  });
  test("trophyLines non-empty", () => {
    assert.ok(trophyLines(trophies({})).length > 0);
    assert.ok(trophyLines(trophies(Object.fromEntries(TROPHY_IDS.map((id) => ["boss_" + id, 1])))).length > 0);
  });
});

/* ── study constants & studyRank ──────────────────────────── */

describe("study", () => {
  test("STUDY_NAMES has 5 unique non-empty entries", () => {
    assert.equal(STUDY_NAMES.length, 5);
    assert.equal(new Set(STUDY_NAMES).size, 5);
    STUDY_NAMES.forEach((n) => assert.ok(n.length > 0));
  });
  test("0 < STUDY_AT < MASTER_AT", () => {
    assert.ok(STUDY_AT > 0);
    assert.ok(MASTER_AT > STUDY_AT);
  });
  test("studyRank in 0..4 and monotonic in kills", () => {
    let prev = studyRank(0, false, false);
    assert.equal(prev, 0);
    assert.equal(studyRank(0, true, false), 1);
    for (const k of [1, 2, STUDY_AT - 1, STUDY_AT, MASTER_AT - 1, MASTER_AT, MASTER_AT + 10]) {
      const r = studyRank(k, true, false);
      assert.ok(r >= 0 && r <= 4);
      assert.ok(r >= prev, `rank should not decrease at kills=${k}`);
      prev = r;
    }
  });
  test("boss flag gives rank 4 on first kill", () => assert.equal(studyRank(1, true, true), 4));
  test("studyNotes empty below rank 3", () => {
    assert.equal(studyNotes(2, { hp: 10, fireWeak: 1, loot: [], attacks: [] }).length, 0);
  });
  test("studyNext describes progress at ranks 2 and 3", () => {
    assert.ok(studyNext(2, 5).includes(String(STUDY_AT)));
    assert.ok(studyNext(3, 20).includes(String(MASTER_AT)));
    assert.equal(studyNext(4, 100), "");
  });
});

/* ── REMATCH ──────────────────────────────────────────────── */

describe("REMATCH", () => {
  test("multipliers exceed 1", () => {
    assert.ok(REMATCH.hp > 1);
    assert.ok(REMATCH.dmg > 1);
  });
  test("rematchCrowns halves sensibly", () => {
    assert.equal(rematchCrowns(100), 50);
    assert.equal(rematchCrowns(0), 0);
    assert.ok(rematchCrowns(99) >= 49 && rematchCrowns(99) <= 50);
  });
});
