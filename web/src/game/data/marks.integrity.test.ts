import test from "node:test";
import assert from "node:assert/strict";
import {
  MARKS, RANK_NAMES, BEAST_KINDS, UNDEAD_KINDS, MEN_KINDS, TOY_KINDS,
  DEVICE_SRC, markBoon, markBonuses, markVs, marksView,
  srcCount, readRealmMarks, realmCodex, progressPayload,
  type MarkCtx, type MarkView,
} from "./marks.ts";
import { freshCodex } from "./codex.ts";
import { BOSSES } from "./bosses.ts";
import { ZONE_IDS } from "./zones.ts";
import {
  REMARK_IDS, TITLE_IDS, CHARM_IDS, RUMOURS, TROPHY_IDS,
  STUDY_NAMES, STUDY_AT, MASTER_AT, studyNext,
  remark, epithet, charms,
} from "./renown.ts";

// ── MARKS shape ──────────────────────────────────────────────────────

test("MARKS ids, names and effects are unique and non-empty", () => {
  const ids = MARKS.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
  const names = MARKS.map((m) => m.name);
  assert.equal(new Set(names).size, names.length);
  for (const m of MARKS) {
    assert.ok(m.id.length > 0);
    assert.ok(m.name.length > 0);
    assert.ok(m.how.length > 0);
  }
  // each effect used by exactly one mark
  const effs = MARKS.map((m) => m.effect);
  assert.equal(new Set(effs).size, effs.length);
});

test("MARKS at are positive integers, give finite in (0,1), boon has exactly one {n}", () => {
  for (const m of MARKS) {
    for (const v of m.at) { assert.ok(Number.isInteger(v) && v > 0, `${m.id} at`); }
    for (const v of m.give) { assert.ok(Number.isFinite(v) && v > 0 && v < 1, `${m.id} give`); }
    const matches = m.boon.match(/\{n\}/g);
    assert.equal(matches?.length, 1, `${m.id} boon {n} count`);
  }
});

test("RANK_NAMES has 4 entries, first empty", () => {
  assert.equal(RANK_NAMES.length, 4);
  assert.equal(RANK_NAMES[0], "");
  for (let i = 1; i < 4; i++) assert.ok(RANK_NAMES[i].length > 0);
});

// ── Sources ──────────────────────────────────────────────────────────

test("every MarkSrc variant used exactly once across MARKS", () => {
  const killSrcs = MARKS.filter((m) => typeof m.src === "object").map((m) => m.src);
  assert.equal(killSrcs.length, 4);
  const plainSrcs = MARKS.filter((m) => typeof m.src === "string").map((m) => m.src as string);
  assert.deepEqual([...plainSrcs].sort(), ["arrows", "bosses", "burns", "crafts", "dodges", "falls", "gathers", "parries", "zones"]);
});

test("DEVICE_SRC is empty", () => { assert.equal(DEVICE_SRC.length, 0); });

test("kill src arrays match exported constants, no dup/empty kinds", () => {
  const killMarks = MARKS.filter((m) => typeof m.src === "object") as Array<{ src: { kills: string[] }; id: string }>;
  const map: Record<string, string[]> = {};
  for (const m of killMarks) map[m.id] = (m.src as { kills: string[] }).kills;
  assert.deepEqual(map["beast"], BEAST_KINDS);
  assert.deepEqual(map["grave"], UNDEAD_KINDS);
  assert.deepEqual(map["men"], MEN_KINDS);
  assert.deepEqual(map["toys"], TOY_KINDS);
  const all = [...BEAST_KINDS, ...UNDEAD_KINDS, ...MEN_KINDS, ...TOY_KINDS];
  assert.equal(new Set(all).size, all.length, "no dup across kill lists");
  for (const k of all) assert.ok(k.length > 0);
});

test("every BOSSES key appears as boss_<id> in exactly one kill list", () => {
  const all = [...BEAST_KINDS, ...UNDEAD_KINDS, ...MEN_KINDS, ...TOY_KINDS];
  for (const id of Object.keys(BOSSES)) {
    const bk = "boss_" + id;
    assert.equal(all.filter((k) => k === bk).length, 1, bk);
  }
});

test("markVs returns matching bonus for every listed kind and 0 for unknown", () => {
  const c = freshCodex();
  for (const kinds of [BEAST_KINDS, UNDEAD_KINDS, MEN_KINDS, TOY_KINDS]) for (const k of kinds) c.k[k] = 999;
  c.parries = 999; c.dodges = 999; c.crafts = 999; c.falls = 999; c.em = 999; c.ga = 999; c.bo = 999;
  c.z = [...ZONE_IDS];
  const b = markBonuses({ c, deaths: 999 });
  for (const k of BEAST_KINDS) assert.equal(markVs(b, k), b.vsBeast, k);
  for (const k of UNDEAD_KINDS) assert.equal(markVs(b, k), b.vsUndead, k);
  for (const k of MEN_KINDS) assert.equal(markVs(b, k), b.vsMen, k);
  for (const k of TOY_KINDS) assert.equal(markVs(b, k), b.vsToys, k);
  assert.equal(markVs(b, "unknown_thing"), 0);
  assert.equal(markVs(b, ""), 0);
});

// ── srcCount isolation ───────────────────────────────────────────────

test("srcCount: plain sources read the right field", () => {
  const c = freshCodex();
  c.parries = 7; c.dodges = 3; c.crafts = 11; c.falls = 2; c.em = 5; c.ga = 8; c.bo = 13;
  c.z = ["over", "hunt"];
  const x: MarkCtx = { c, deaths: 0 };
  assert.equal(srcCount("parries", x), 7);
  assert.equal(srcCount("dodges", x), 3);
  assert.equal(srcCount("crafts", x), 11);
  assert.equal(srcCount("zones", x), 2);
  assert.equal(srcCount("burns", x), 5);
  assert.equal(srcCount("gathers", x), 8);
  assert.equal(srcCount("arrows", x), 13);
});

test("srcCount: falls = max(deaths, falls)", () => {
  const c = freshCodex(); c.falls = 4;
  assert.equal(srcCount("falls", { c, deaths: 1 }), 4);
  assert.equal(srcCount("falls", { c, deaths: 10 }), 10);
});

test("srcCount: bosses counts distinct boss kinds with >0", () => {
  const c = freshCodex();
  c.k = { boss_cookie: 3, boss_boe: 1, wolf: 99, boss_finlay: 0 };
  assert.equal(srcCount("bosses", { c, deaths: 0 }), 2);
});

test("srcCount: kill source sums only listed kinds, ignores missing", () => {
  const c = freshCodex(); c.k = { wolf: 5, skeleton: 3 };
  assert.equal(srcCount({ kills: BEAST_KINDS }, { c, deaths: 0 }), 5);
  assert.equal(srcCount({ kills: ["nonexistent"] }, { c, deaths: 0 }), 0);
});

// ── markBoon ─────────────────────────────────────────────────────────

test("markBoon: rank 1-3 has no leftover {n}, parry uses ms, others integer percent", () => {
  for (const m of MARKS) {
    assert.equal(markBoon(m, 0), "");
    for (let r = 1; r <= 3; r++) {
      const s = markBoon(m, r);
      assert.ok(s.length > 0, `${m.id} r${r}`);
      assert.ok(!s.includes("{n}"), `${m.id} r${r} leftover`);
      if (m.effect === "parry") assert.ok(s.includes("ms"), `${m.id} r${r} ms`);
      else assert.ok(s.includes(String(Math.round(m.give[r - 1] * 100))), `${m.id} r${r} pct`);
    }
  }
});

// ── marksView progression ────────────────────────────────────────────

test("marksView have/need/next consistent at rank 0, partial and max", () => {
  for (const m of MARKS) {
    // rank 0
    const v0 = marksView({ c: freshCodex(), deaths: 0 }).find((v) => v.id === m.id)!;
    assert.equal(v0.rank, 0);
    assert.equal(v0.need, m.at[0]);
    assert.ok(v0.next.length > 0);
    // rank 3
    const c3 = freshCodex();
    if (typeof m.src === "object") for (const k of m.src.kills) c3.k[k] = m.at[2];
    else if (m.src === "parries") c3.parries = m.at[2];
    else if (m.src === "dodges") c3.dodges = m.at[2];
    else if (m.src === "crafts") c3.crafts = m.at[2];
    else if (m.src === "zones") c3.z = Array.from({ length: m.at[2] }, (_, i) => String(i));
    else if (m.src === "burns") c3.em = m.at[2];
    else if (m.src === "gathers") c3.ga = m.at[2];
    else if (m.src === "arrows") c3.bo = m.at[2];
    else if (m.src === "bosses") { for (let i = 0; i < m.at[2]; i++) c3.k["boss_x" + i] = 1; }
    else if (m.src === "falls") c3.falls = m.at[2];
    const v3 = marksView({ c: c3, deaths: m.at[2] }).find((v) => v.id === m.id)!;
    assert.equal(v3.rank, 3, `${m.id} rank3`);
    assert.equal(v3.next, "");
    assert.ok(v3.have >= v3.need);
  }
});

// ── markBonuses keys ─────────────────────────────────────────────────

test("markBonuses keys are exactly the 13 effects", () => {
  const b = markBonuses({ c: freshCodex(), deaths: 0 });
  const keys = Object.keys(b).sort();
  const expected = MARKS.map((m) => m.effect).sort();
  assert.deepEqual(keys, expected);
});

// ── readRealmMarks sanitisation ──────────────────────────────────────

test("readRealmMarks: null/non-object/array -> null", () => {
  assert.equal(readRealmMarks(null), null);
  assert.equal(readRealmMarks(42), null);
  assert.equal(readRealmMarks([1, 2]), null);
  assert.equal(readRealmMarks("hi"), null);
});

test("readRealmMarks: floors, clamps negatives, filters", () => {
  const r = readRealmMarks({ k: { wolf: 3.7, goblin: -1, ok: 0 }, parries: -5, dodges: 2.9, falls: 1, crafts: 0, z: ["over", 7, null] });
  assert.ok(r);
  assert.equal(r.k.wolf, 3);
  assert.ok(!("goblin" in r.k));
  assert.ok(!("ok" in r.k));
  assert.equal(r.parries, 0);
  assert.equal(r.dodges, 2);
  assert.deepEqual(r.z, ["over"]);
  assert.equal(r.burns, undefined);
});

test("readRealmMarks: MARKS-02 fields present only if in input", () => {
  const r1 = readRealmMarks({ burns: 5, gathers: 3, arrows: 1 });
  assert.ok(r1);
  assert.equal(r1.burns, 5);
  assert.equal(r1.gathers, 3);
  assert.equal(r1.arrows, 1);
  const r2 = readRealmMarks({});
  assert.ok(r2);
  assert.equal(r2.burns, undefined);
});

// ── realmCodex / progressPayload ─────────────────────────────────────

test("realmCodex null returns same object, realm overrides, falls back device em/ga/bo", () => {
  const c = freshCodex(); c.em = 10; c.ga = 20; c.bo = 30;
  assert.equal(realmCodex(c, null), c);
  const r = readRealmMarks({ k: { wolf: 5 }, parries: 1, dodges: 2, falls: 3, crafts: 4, z: ["hunt"] })!;
  const rc = realmCodex(c, r);
  assert.notEqual(rc, c); // new object
  assert.deepEqual(rc.k, { wolf: 5 });
  assert.equal(rc.parries, 1);
  assert.equal(rc.em, 10); // device fallback
  const r2 = readRealmMarks({ k: {}, parries: 0, dodges: 0, falls: 0, crafts: 0, z: [], burns: 99, gathers: 88, arrows: 77 })!;
  const rc2 = realmCodex(c, r2);
  assert.equal(rc2.em, 99);
  assert.equal(rc2.ga, 88);
  assert.equal(rc2.bo, 77);
});

test("progressPayload maps fields, falls=max, defaults", () => {
  const c = freshCodex(); c.parries = 3; c.falls = 1;
  const p = progressPayload(c, 5);
  assert.equal(p.falls, 5);
  assert.equal(p.parries, 3);
  assert.equal(p.burns, 0);
  assert.equal(p.gathers, 0);
  assert.equal(p.arrows, 0);
  assert.deepEqual(p.tal, {});
});

// ── Renown cross-refs: id ordering ───────────────────────────────────

test("REMARK_IDS, TITLE_IDS, CHARM_IDS equal MARKS ids in order", () => {
  const markIds = MARKS.map((m) => m.id);
  assert.deepEqual(REMARK_IDS, markIds);
  assert.deepEqual([...TITLE_IDS], markIds);
  assert.deepEqual([...CHARM_IDS], markIds);
});

test("remark/epithet/charms produce distinct non-empty results per mark at each rank", () => {
  const mkView = (id: string, rank: number): MarkView => ({ id, name: id, how: "", rank, boon: "", next: "", have: 0, need: 0 });
  for (const m of MARKS) {
    for (let r = 1; r <= 3; r++) {
      const views = [mkView(m.id, r)];
      const rm = remark(views);
      assert.ok(rm && rm.line.length > 0, `remark ${m.id} r${r}`);
      const ep = epithet(views);
      assert.ok(ep.length > 0 && ep !== "the Unmarked", `epithet ${m.id} r${r}`);
      const ch = charms(views);
      assert.equal(ch.length, 1);
      assert.ok(ch[0].shape.length > 0);
      assert.ok(Number.isInteger(ch[0].color) && ch[0].color >= 0 && ch[0].color <= 0xffffff);
      assert.equal(ch[0].glow, r >= 3);
    }
    // rank 0 ignored
    assert.equal(remark([mkView(m.id, 0)]), null);
    assert.equal(charms([mkView(m.id, 0)]).length, 0);
  }
});

test("charm size increases with rank", () => {
  const mkView = (id: string, rank: number): MarkView => ({ id, name: id, how: "", rank, boon: "", next: "", have: 0, need: 0 });
  for (const m of MARKS) {
    const sizes = [1, 2, 3].map((r) => charms([mkView(m.id, r)])[0].size);
    assert.ok(sizes[0] < sizes[1] && sizes[1] < sizes[2], `${m.id} charm size`);
  }
});

// ── RUMOURS / TROPHIES / STUDY constants ─────────────────────────────

test("RUMOURS zones are valid ZONE_IDS, name/line non-empty", () => {
  for (const [, r] of Object.entries(RUMOURS)) {
    assert.ok((ZONE_IDS as string[]).includes(r.zone), r.zone);
    assert.ok(r.name.length > 0);
    assert.ok(r.line.length > 0);
  }
});

test("TROPHY_IDS boss_<id> all present in kill lists", () => {
  const all = [...BEAST_KINDS, ...UNDEAD_KINDS, ...MEN_KINDS, ...TOY_KINDS];
  for (const id of TROPHY_IDS) assert.ok(all.includes("boss_" + id), id);
});

test("STUDY_NAMES length 5 unique, STUDY_AT < MASTER_AT positive", () => {
  assert.equal(STUDY_NAMES.length, 5);
  assert.equal(new Set(STUDY_NAMES).size, 5);
  assert.ok(STUDY_AT > 0 && MASTER_AT > STUDY_AT);
});

test("studyNext empty at rank 0, 1 and 4; mentions thresholds at 2 and 3", () => {
  assert.equal(studyNext(0, 0), "");
  assert.equal(studyNext(1, 0), "");
  assert.equal(studyNext(4, 60), "");
  assert.ok(studyNext(2, 4).includes(String(STUDY_AT)));
  assert.ok(studyNext(3, 20).includes(String(MASTER_AT)));
});
