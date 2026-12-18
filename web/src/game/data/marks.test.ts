import test from "node:test";
import assert from "node:assert/strict";
import { freshCodex, BEASTS } from "./codex.ts";
import { MARKS, makerHeal, makerPct, makerReconcile, markBonuses, markRank, markVs, marksView, BEAST_KINDS, UNDEAD_KINDS, MEN_KINDS, TOY_KINDS, zoneToNote } from "./marks.ts";
import { PLAY_ITEMS } from "./items.ts";

test("a fresh character carries no marks", () => {
  const b = markBonuses({ c: freshCodex(), deaths: 0 });
  assert.ok(Object.values(b).every((v) => v === 0));
  assert.ok(marksView({ c: freshCodex(), deaths: 0 }).every((m) => m.rank === 0 && m.boon === ""));
});

test("a codex saved before marks existed still loads", () => {
  const old = { ...freshCodex(), ...JSON.parse('{"k":{"wolf":25},"s":[],"z":["over"],"crafts":2,"parries":9,"d":[],"t":[]}') };
  const b = markBonuses({ c: old, deaths: 4 });
  assert.equal(b.vsBeast, 0.08);
  assert.equal(b.parry, 0.03);
  assert.equal(b.guard, 0.03);
  assert.equal(b.roll, 0);
});

test("ranks rise at each threshold and thresholds ascend", () => {
  for (const m of MARKS) {
    assert.ok(m.at[0] < m.at[1] && m.at[1] < m.at[2], m.id);
    assert.ok(m.give[0] < m.give[1] && m.give[1] < m.give[2], m.id);
    assert.equal(markRank(m, m.at[0] - 1), 0);
    assert.equal(markRank(m, m.at[0]), 1);
    assert.equal(markRank(m, m.at[1]), 2);
    assert.equal(markRank(m, m.at[2] + 999), 3);
  }
});

test("kill marks only help against their own kind", () => {
  const c = freshCodex();
  c.k.skeleton = 80;
  const b = markBonuses({ c, deaths: 0 });
  assert.equal(markVs(b, "zombie"), 0.14);
  assert.equal(markVs(b, "boss_grave_king"), 0.14);
  assert.equal(markVs(b, "wolf"), 0);
});

test("every bestiary creature belongs to exactly one kill mark", () => {
  const all = [...BEAST_KINDS, ...UNDEAD_KINDS, ...MEN_KINDS, ...TOY_KINDS];
  assert.equal(new Set(all).size, all.length);
  for (const k of Object.keys(BEASTS)) assert.ok(all.includes(k), k);
});

// ---- GP-maker (J1-3): Maker's Hands as the realm computes it
const MAKER = MARKS.find((m) => m.id === "maker")!;
const HEALS = Object.values(PLAY_ITEMS).filter((d) => d.kind === "consumable" && d.heal > 0);

test("makerPct is 0, 10, 20, 30 at the Maker's Hands boundaries", () => {
  const cases: [number, number][] = [[0, 0], [1, 0], [7, 0], [8, 10], [9, 10], [29, 10], [30, 20], [31, 20], [79, 20], [80, 30], [81, 30], [500, 30], [1e6, 30]];
  for (const [n, pct] of cases) assert.equal(makerPct(n), pct, "crafts " + n);
  assert.deepEqual(MAKER.at, [8, 30, 80], "the realm's seeded ranks are cut from these");
  for (let r = 0; r < 3; r++) assert.equal(makerPct(MAKER.at[r]), Math.round(MAKER.give[r] * 100));
  for (let n = 0; n <= 200; n++) {
    const r = markRank(MAKER, n);
    assert.equal(makerPct(n), r ? Math.round(MAKER.give[r - 1] * 100) : 0, "agrees with markRank at " + n);
  }
});

test("makerHeal heals exactly what the client healed before, for every heal item at every rank", () => {
  // what useItem healed before J1-3 (marks.draught is the maker's give): a new client on an older realm, or in
  // single player, heals the same amount from the same codex
  const before = (heal: number, n: number) => Math.round(heal * (1 + markBonuses({ c: { ...freshCodex(), crafts: n }, deaths: 0 }).draught));
  assert.ok(HEALS.length >= 9);
  for (const d of HEALS) {
    for (const n of [0, 7, 8, 29, 30, 79, 80, 500]) {
      assert.equal(makerHeal(d.heal, n), before(d.heal, n), `${d.id} at ${n} crafts`);
      assert.ok(Number.isInteger(makerHeal(d.heal, n)));
    }
  }
});

test("makerHeal is the realm's integer formula round(heal * (100 + pct) / 100) for every heal size", () => {
  // half-way cases round up, as Postgres round(numeric) does for positive values
  for (let heal = 1; heal <= 300; heal++) {
    for (const n of [0, 8, 30, 80]) {
      const exact = (heal * (100 + makerPct(n))) / 100;
      const want = Math.floor(exact) + (exact - Math.floor(exact) >= 0.5 ? 1 : 0);
      assert.equal(makerHeal(heal, n), want, `${heal} at +${makerPct(n)}%`);
    }
  }
  assert.equal(makerHeal(25, 80), 33, "32.5 rounds up");
  assert.equal(makerHeal(15, 8), 17, "16.5 rounds up");
});

test("makerReconcile moves HP by what the realm's heal changed, within 1..max", () => {
  // the realm gave more than the client showed (a count from another device): raised
  assert.equal(makerReconcile(78, 50, 28, 36, 100), 86);
  // the realm gave less (the device's codex rank was above the realm's): lowered to what was saved
  assert.equal(makerReconcile(86, 50, 36, 28, 100), 78);
  // damage taken while the call was out stands
  assert.equal(makerReconcile(70, 50, 36, 28, 100), 62);
  // both capped at max: no change
  assert.equal(makerReconcile(100, 90, 36, 28, 100), 100);
  // shown capped, saved not: only the uncapped part moves
  assert.equal(makerReconcile(100, 70, 36, 28, 100), 98);
  // never drops a living character to 0, never above max
  assert.equal(makerReconcile(3, 50, 36, 0, 100), 1);
  assert.equal(makerReconcile(99, 50, 28, 80, 100), 100);
});

test("Deadeye is earned by arrows landed, and the realm counts it too (MARKS-02)", async () => {
  const { DEVICE_SRC } = await import("./marks.ts");
  const m = MARKS.find((x) => x.id === "deadeye")!;
  assert.ok(!DEVICE_SRC.includes(m.src));
  assert.equal(markBonuses({ c: freshCodex(), deaths: 0 }).bow, 0);
  assert.equal(markBonuses({ c: { ...freshCodex(), bo: m.at[0] - 1 }, deaths: 0 }).bow, 0);
  assert.equal(markBonuses({ c: { ...freshCodex(), bo: m.at[0] }, deaths: 0 }).bow, m.give[0]);
  assert.equal(markBonuses({ c: { ...freshCodex(), bo: m.at[2] }, deaths: 0 }).bow, m.give[2]);
  // kills and other counters do not feed it
  assert.equal(markBonuses({ c: { ...freshCodex(), k: { wolf: 999 }, em: 999, ga: 999 }, deaths: 0 }).bow, 0);
});

test("a zone is noted to the realm only once it holds the player standing there, and only once", () => {
  const none = new Set<string>();
  // the cold open: the realm does not take a first position on the Kingsroad bridge, so it is not asked
  assert.equal(zoneToNote({ ok: false, zone: "over" }, "over", none), false);
  assert.equal(zoneToNote(null, "over", none), false);
  // the position was taken: ask, once
  assert.equal(zoneToNote({ ok: true, zone: "over" }, "over", none), true);
  assert.equal(zoneToNote({ ok: true, zone: "over" }, "over", new Set(["over"])), false);
  // the answer is for another zone than the one this client is in now: wait for the next beat
  assert.equal(zoneToNote({ ok: true, zone: "over" }, "hunt", none), false);
  // an older realm that does not say which zone it took
  assert.equal(zoneToNote({ ok: true }, "hunt", none), true);
});
