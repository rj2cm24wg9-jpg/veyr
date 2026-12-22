import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  TECHNIQUES,
  TECH,
  DISCIPLINE_ORDER,
  FOCUS_LEVELS,
  focusSlots,
  technique,
  techniqueOpen,
  cleanFocus,
  toggleFocus,
  type TechniqueId,
} from "../data/disciplines.ts";
import { MARKS } from "../data/marks.ts";
import type { MarkCtx } from "../data/marks.ts";
import type { Codex } from "../data/codex.ts";
import { createTechniques } from "./techniques.ts";

/* ------------------------------------------------------------------ helpers */

/** A blank codex that earns nothing. */
function blankCodex(): Codex {
  return { k: {}, tal: {}, z: [], parries: 0, dodges: 0, falls: 0, crafts: 0 } as unknown as Codex;
}

/** A MarkCtx where every mark source is maxed out so every technique is open. */
function maxCtx(): MarkCtx {
  const c = blankCodex();
  // fill kill counts high enough for every mark
  for (const m of MARKS) {
    const need = m.at[2];
    if (typeof m.src === "object" && "kills" in m.src) {
      for (const k of m.src.kills) (c.k as Record<string, number>)[k] = need;
    }
  }
  c.parries = 9999;
  c.dodges = 9999;
  c.falls = 9999;
  c.crafts = 9999;
  (c as Record<string, unknown>).z = Array.from({ length: 100 }, (_, i) => `zone_${i}`);
  (c as Record<string, unknown>).em = 9999;
  (c as Record<string, unknown>).ga = 9999;
  (c as Record<string, unknown>).bo = 9999;
  return { c, deaths: 9999 };
}

/* ------------------------------------------------- TECHNIQUES data integrity */

describe("TECHNIQUES data integrity", () => {
  it("ids are unique", () => {
    const ids = TECHNIQUES.map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("names are unique", () => {
    const names = TECHNIQUES.map((t) => t.name);
    assert.equal(new Set(names).size, names.length);
  });

  it("every discipline references a known DisciplineId", () => {
    for (const t of TECHNIQUES) {
      assert.ok(DISCIPLINE_ORDER.includes(t.discipline), `${t.id} has unknown discipline ${t.discipline}`);
    }
  });

  it("every mark references an existing MARKS entry", () => {
    const markIds = new Set(MARKS.map((m) => m.id));
    for (const t of TECHNIQUES) {
      assert.ok(markIds.has(t.mark), `${t.id} references unknown mark '${t.mark}'`);
    }
  });

  it("levels are positive integers", () => {
    for (const t of TECHNIQUES) {
      assert.ok(Number.isInteger(t.level) && t.level > 0, `${t.id} level ${t.level}`);
    }
  });

  it("ranks are 1, 2 or 3", () => {
    for (const t of TECHNIQUES) {
      assert.ok([1, 2, 3].includes(t.rank), `${t.id} rank ${t.rank}`);
    }
  });

  it("technique() finds every id and returns undefined for junk", () => {
    for (const t of TECHNIQUES) assert.equal(technique(t.id)?.id, t.id);
    assert.equal(technique("nonexistent"), undefined);
  });
});

/* --------------------------------------------------------- TECH constants */

describe("TECH constants", () => {
  it("every value is a finite positive number", () => {
    for (const [key, val] of Object.entries(TECH)) {
      assert.ok(typeof val === "number" && Number.isFinite(val) && val > 0, `TECH.${key} = ${val}`);
    }
  });
});

/* --------------------------------------------------------- FOCUS_LEVELS */

describe("FOCUS_LEVELS", () => {
  it("is sorted ascending with positive integers", () => {
    for (let i = 0; i < FOCUS_LEVELS.length; i++) {
      assert.ok(Number.isInteger(FOCUS_LEVELS[i]) && FOCUS_LEVELS[i] > 0);
      if (i > 0) assert.ok(FOCUS_LEVELS[i] > FOCUS_LEVELS[i - 1]);
    }
  });

  it("focusSlots returns 0 below first level and max at or above last", () => {
    assert.equal(focusSlots(0), 0);
    assert.equal(focusSlots(FOCUS_LEVELS[0]), 1);
    assert.equal(focusSlots(FOCUS_LEVELS[FOCUS_LEVELS.length - 1]), FOCUS_LEVELS.length);
    assert.equal(focusSlots(999), FOCUS_LEVELS.length);
  });
});

/* --------------------------------------------------------- techniqueOpen */

describe("techniqueOpen", () => {
  const mx = maxCtx();

  it("every technique is open at high level with max marks", () => {
    for (const t of TECHNIQUES) {
      assert.ok(techniqueOpen(t, 99, mx), `${t.id} should be open`);
    }
  });

  it("no technique is open at level 0 regardless of marks", () => {
    for (const t of TECHNIQUES) {
      assert.ok(!techniqueOpen(t, 0, mx), `${t.id} should not be open at level 0`);
    }
  });

  it("a technique is closed when the mark count is zero even at high level", () => {
    const empty: MarkCtx = { c: blankCodex(), deaths: 0 };
    for (const t of TECHNIQUES) {
      assert.ok(!techniqueOpen(t, 99, empty), `${t.id} should be closed with no marks`);
    }
  });
});

/* --------------------------------------------------------- cleanFocus */

describe("cleanFocus", () => {
  const mx = maxCtx();

  it("caps to the slot count for the level", () => {
    const all = TECHNIQUES.map((t) => t.id);
    const cleaned = cleanFocus(all, 99, mx);
    assert.equal(cleaned.length, focusSlots(99));
  });

  it("drops ids that are not open techniques", () => {
    const cleaned = cleanFocus(["nonexistent" as TechniqueId, TECHNIQUES[0].id], 99, mx);
    assert.ok(!cleaned.includes("nonexistent" as TechniqueId));
    assert.ok(cleaned.includes(TECHNIQUES[0].id));
  });

  it("drops duplicates", () => {
    const id = TECHNIQUES[0].id;
    const cleaned = cleanFocus([id, id, id], 99, mx);
    assert.equal(cleaned.filter((x) => x === id).length, 1);
  });

  it("returns empty array for undefined input", () => {
    assert.deepEqual(cleanFocus(undefined, 99, mx), []);
  });
});

/* --------------------------------------------------------- toggleFocus */

describe("toggleFocus", () => {
  const mx = maxCtx();
  const lvl = 99;

  it("adds an open technique to an empty focus", () => {
    const result = toggleFocus([], TECHNIQUES[0].id, lvl, mx);
    assert.deepEqual(result, [TECHNIQUES[0].id]);
  });

  it("removes a technique already in focus", () => {
    const result = toggleFocus([TECHNIQUES[0].id], TECHNIQUES[0].id, lvl, mx);
    assert.deepEqual(result, []);
  });

  it("refuses to add when slots are full", () => {
    const slots = focusSlots(lvl);
    const full = TECHNIQUES.slice(0, slots).map((t) => t.id);
    const extra = TECHNIQUES[slots]; // one beyond the filled slots
    const result = toggleFocus(full, extra.id, lvl, mx);
    assert.deepEqual(result, full); // unchanged reference
  });

  it("refuses to add a technique that is not open", () => {
    const empty: MarkCtx = { c: blankCodex(), deaths: 0 };
    const result = toggleFocus([], TECHNIQUES[0].id, 99, empty);
    assert.deepEqual(result, []);
  });

  it("returns same array for unknown id", () => {
    const f: TechniqueId[] = [];
    assert.equal(toggleFocus(f, "bogus", lvl, mx), f);
  });
});

/* ------------------------------------------------ createTechniques runtime */

describe("createTechniques runtime", () => {
  it("has() is false for everything before setFocus", () => {
    const tech = createTechniques();
    for (const t of TECHNIQUES) assert.ok(!tech.has(t.id));
  });

  it("bloodrush lifecycle: kill primes, rush reads, spendRush clears", () => {
    const tech = createTechniques();
    tech.setFocus(["bloodrush"]);
    assert.ok(!tech.rush(0));
    assert.ok(tech.kill(0));
    assert.ok(tech.rush(0));
    assert.ok(tech.rush(TECH.rushWindow));
    assert.ok(!tech.rush(TECH.rushWindow + 0.01));
    tech.kill(10);
    tech.spendRush();
    assert.ok(!tech.rush(10));
  });

  it("kindled lifecycle: cast primes, kindled reads, spendKindled clears", () => {
    const tech = createTechniques();
    tech.setFocus(["kindled"]);
    assert.ok(!tech.kindled(0));
    assert.ok(tech.cast(0));
    assert.ok(tech.kindled(0));
    assert.ok(tech.kindled(TECH.kindleWindow));
    assert.ok(!tech.kindled(TECH.kindleWindow + 0.01));
    tech.cast(20);
    tech.spendKindled();
    assert.ok(!tech.kindled(20));
  });

  it("slipstream lifecycle: dodge primes speed, expires after window", () => {
    const tech = createTechniques();
    tech.setFocus(["slipstream"]);
    assert.equal(tech.speedMul(0), 1);
    const r = tech.dodge(0);
    assert.ok(r.slip);
    assert.equal(tech.speedMul(0), TECH.slipSpeed);
    assert.equal(tech.speedMul(TECH.slipWindow + 0.01), 1);
  });

  it("cinderstep dodge returns cinder true only when focused", () => {
    const tech = createTechniques();
    tech.setFocus(["cinderstep"]);
    assert.ok(tech.dodge(0).cinder);
    assert.ok(!tech.dodge(0).slip);
  });

  it("lastStand saves a killing blow and respects cooldown", () => {
    const tech = createTechniques();
    tech.setFocus(["laststand"]);
    const r1 = tech.lastStand(0, 5, 10);
    assert.ok(r1.saved);
    assert.equal(r1.dmg, 4); // hp - 1
    // within cooldown: not saved
    const r2 = tech.lastStand(1, 5, 10);
    assert.ok(!r2.saved);
    assert.equal(r2.dmg, 10);
    // after cooldown: saved again
    const r3 = tech.lastStand(TECH.standCooldown + 1, 5, 10);
    assert.ok(r3.saved);
  });

  it("lastStand does not trigger when damage < hp", () => {
    const tech = createTechniques();
    tech.setFocus(["laststand"]);
    const r = tech.lastStand(0, 10, 5);
    assert.ok(!r.saved);
    assert.equal(r.dmg, 5);
  });

  it("lastStand does not trigger when hp is 1", () => {
    const tech = createTechniques();
    tech.setFocus(["laststand"]);
    const r = tech.lastStand(0, 1, 5);
    assert.ok(!r.saved);
  });

  it("shockRadius is 0 without shockguard, TECH value with it", () => {
    const tech = createTechniques();
    assert.equal(tech.shockRadius(), 0);
    tech.setFocus(["shockguard"]);
    assert.equal(tech.shockRadius(), TECH.shockRadius);
  });

  it("reaping arcMul and reachAdd only apply to light3 slot", () => {
    const tech = createTechniques();
    tech.setFocus(["reaping"]);
    assert.equal(tech.arcMul("light3"), TECH.reapArc);
    assert.equal(tech.reachAdd("light3"), TECH.reapReach);
    assert.equal(tech.arcMul("light1"), 1);
    assert.equal(tech.reachAdd("light1"), 0);
  });

  it("glintRange is 0 without glint, TECH value with it", () => {
    const tech = createTechniques();
    assert.equal(tech.glintRange(), 0);
    tech.setFocus(["glint"]);
    assert.equal(tech.glintRange(), TECH.glintRange);
  });

  it("reset clears primed state but setFocus after reset re-enables", () => {
    const tech = createTechniques();
    tech.setFocus(["bloodrush", "kindled", "slipstream"]);
    tech.kill(0);
    tech.cast(0);
    tech.dodge(0);
    tech.reset();
    assert.ok(!tech.rush(0));
    assert.ok(!tech.kindled(0));
    assert.equal(tech.speedMul(0), 1);
    // still in focus, can prime again
    assert.ok(tech.kill(1));
    assert.ok(tech.rush(1));
  });

  it("setFocus clears primed state of removed techniques", () => {
    const tech = createTechniques();
    tech.setFocus(["bloodrush"]);
    tech.kill(0);
    assert.ok(tech.rush(0));
    tech.setFocus([]); // remove bloodrush
    assert.ok(!tech.rush(0));
  });
});
