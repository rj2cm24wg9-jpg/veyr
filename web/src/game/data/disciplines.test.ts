import test from "node:test";
import assert from "node:assert/strict";
import { freshCodex } from "./codex.ts";
import { MARKS } from "./marks.ts";
import { TALENTS, TREES } from "./talents.ts";
import { LEVEL_CAP } from "./progression.ts";
import { DISCIPLINES, DISCIPLINE_ORDER, FOCUS_LEVELS, TECHNIQUES, cleanFocus, disciplinesView, focusSlots, openTechniques, techniqueNeeds, techniqueOpen, technique, toggleFocus } from "./disciplines.ts";

const ctx = (over: Partial<ReturnType<typeof freshCodex>> = {}, deaths = 0) => ({ c: { ...freshCodex(), ...over }, deaths });

test("every Talent tree is shelved under exactly one Discipline, so ranks carry over one for one", () => {
  const shelved = DISCIPLINE_ORDER.map((d) => DISCIPLINES[d].tree).filter(Boolean);
  assert.deepEqual([...shelved].sort(), Object.keys(TREES).sort());
  for (const t of TALENTS) assert.ok(shelved.includes(t.tree), t.id);
});

test("every Technique names a real Mark and rank, a reachable level and an open Discipline", () => {
  const ids = new Set<string>();
  for (const t of TECHNIQUES) {
    assert.ok(!ids.has(t.id), `duplicate ${t.id}`);
    ids.add(t.id);
    assert.ok(MARKS.some((m) => m.id === t.mark), `${t.id}: mark ${t.mark}`);
    assert.ok(t.rank >= 1 && t.rank <= 3, t.id);
    assert.ok(t.level >= 1 && t.level <= LEVEL_CAP, `${t.id}: level ${t.level} is past the cap`);
    assert.ok(DISCIPLINES[t.discipline].open, `${t.id} sits in a closed Discipline`);
    assert.ok(t.text.length > 20, t.id);
  }
});

test("a Discipline that is open teaches something, and a closed one teaches nothing", () => {
  for (const d of DISCIPLINE_ORDER) {
    const n = TECHNIQUES.filter((t) => t.discipline === d).length;
    if (DISCIPLINES[d].open) assert.ok(n >= 2, d);
    else assert.equal(n, 0, d);
  }
});

test("a fresh character has no Techniques and one focus slot", () => {
  assert.deepEqual(openTechniques(1, ctx()), []);
  assert.equal(focusSlots(1), 1);
  const v = disciplinesView(1, ctx(), []);
  assert.equal(v.slots, 1);
  assert.equal(v.nextSlot, 20);
  assert.ok(v.list.every((d) => d.techniques.every((t) => !t.open && !t.focused && t.needs !== "")));
});

test("a Technique needs both the level and the Mark: neither alone opens it", () => {
  const rush = technique("bloodrush")!;
  const beasts = ctx({ k: { wolf: 20 } });
  assert.equal(techniqueOpen(rush, rush.level - 1, beasts), false, "the Mark without the level");
  assert.equal(techniqueOpen(rush, rush.level, ctx({ k: { wolf: 19 } })), false, "the level without the Mark");
  assert.equal(techniqueOpen(rush, rush.level, beasts), true);
  assert.equal(techniqueNeeds(rush, rush.level, beasts), "");
  assert.equal(techniqueNeeds(rush, 1, ctx({ k: { wolf: 7 } })), "Level 5 · Beast-Blooded I (7/20)");
});

test("the Mark each Technique asks for is the habit it rewards", () => {
  // falling often opens Last Stand; burning opens the Ember Techniques; gathering opens Seeker's Eye
  assert.ok(openTechniques(25, ctx({}, 10)).includes("laststand"));
  assert.ok(!openTechniques(25, ctx({}, 9)).includes("laststand"));
  assert.deepEqual(openTechniques(25, ctx({ em: 15 })), ["cinderstep"]);
  assert.deepEqual(openTechniques(25, ctx({ em: 60 })), ["cinderstep", "kindled"]);
  assert.deepEqual(openTechniques(25, ctx({ ga: 40 })), ["glint"]);
  assert.deepEqual(openTechniques(25, ctx({ parries: 8, dodges: 12 })), ["shockguard", "slipstream"]);
});

test("focus slots open at the roadmap's levels", () => {
  assert.deepEqual(FOCUS_LEVELS, [1, 20, 26, 40, 50, 60]);
  assert.equal(focusSlots(19), 1);
  assert.equal(focusSlots(20), 2);
  assert.equal(focusSlots(25), 2);
  assert.equal(focusSlots(60), 6);
  assert.equal(focusSlots(100), 6);
});

test("focus holds only open Techniques, never more than the slots, and a full focus refuses a new one", () => {
  const x = ctx({ parries: 8, dodges: 12, k: { wolf: 20 } });
  let f = toggleFocus([], "shockguard", 10, x);
  assert.deepEqual(f, ["shockguard"]);
  const full = toggleFocus(f, "slipstream", 10, x);
  assert.equal(full, f, "one slot at level 10: the same list comes back");
  f = toggleFocus(f, "shockguard", 10, x);
  assert.deepEqual(f, []);
  f = toggleFocus(f, "slipstream", 10, x);
  assert.deepEqual(f, ["slipstream"]);
  assert.equal(toggleFocus(f, "kindled", 25, x), f, "a closed Technique cannot be focused");
  assert.equal(toggleFocus(f, "nonsense", 25, x), f);
  assert.deepEqual(toggleFocus(f, "bloodrush", 20, x), ["slipstream", "bloodrush"], "two slots at level 20");
});

test("a stale or tampered focus is cleaned: unknown, closed, repeated and surplus entries go", () => {
  const x = ctx({ parries: 8, dodges: 12 });
  assert.deepEqual(cleanFocus(["kindled", "shockguard", "shockguard", "slipstream", "x"], 20, x), ["shockguard", "slipstream"]);
  assert.deepEqual(cleanFocus(["shockguard", "slipstream"], 19, x), ["shockguard"]);
  assert.deepEqual(cleanFocus(undefined, 25, x), []);
  assert.deepEqual(cleanFocus(["shockguard"], 25, ctx()), []);
});

test("a codex saved before Techniques existed opens what its record has already earned", () => {
  const old = { ...freshCodex(), ...JSON.parse('{"k":{"wolf":25,"boss_cookie":1},"s":[],"z":["over"],"crafts":2,"parries":9,"dodges":3,"d":[],"t":[]}') };
  assert.deepEqual(openTechniques(12, { c: old, deaths: 0 }), ["bloodrush", "reaping", "shockguard"]);
  const v = disciplinesView(12, { c: old, deaths: 0 }, ["reaping"]);
  assert.equal(v.used, 1);
  assert.equal(v.list.find((d) => d.id === "melee")!.techniques.find((t) => t.id === "reaping")!.focused, true);
  // the Archer Discipline is open, but a record with no arrows landed has opened none of its Techniques
  const archer = v.list.find((d) => d.id === "archer")!;
  assert.equal(archer.open, true);
  assert.ok(archer.techniques.length >= 2);
  assert.ok(archer.techniques.every((t) => !t.open && t.needs.includes("Deadeye")));
});

test("the Archer's Techniques open with arrows landed (Deadeye) and the level, not with either alone", () => {
  const draw = technique("steadydraw")!;
  const nock = technique("quicknock")!;
  const deadeye = MARKS.find((m) => m.id === "deadeye")!;
  assert.equal(draw.discipline, "archer");
  assert.equal(nock.discipline, "archer");
  const one = ctx({ bo: deadeye.at[0] });
  const two = ctx({ bo: deadeye.at[1] });
  assert.equal(techniqueOpen(draw, draw.level - 1, two), false, "Deadeye without the level");
  assert.equal(techniqueOpen(draw, LEVEL_CAP, ctx({ bo: deadeye.at[0] - 1 })), false, "the level without Deadeye");
  assert.equal(techniqueOpen(draw, draw.level, one), true);
  assert.equal(techniqueOpen(nock, LEVEL_CAP, one), false, "Quick Nock asks for Deadeye II");
  assert.equal(techniqueOpen(nock, nock.level, two), true);
  assert.match(techniqueNeeds(nock, nock.level, one), /Deadeye II \(\d+\/\d+\)/);
});
