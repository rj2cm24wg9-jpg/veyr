import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DISCIPLINES,
  DISCIPLINE_ORDER,
  TECHNIQUES,
  TECH,
  FOCUS_LEVELS,
  technique,
  focusSlots,
  techniqueOpen,
  techniqueNeeds,
  openTechniques,
  cleanFocus,
  toggleFocus,
  disciplinesView,
  type DisciplineId,
  type Discipline,
  type Technique,
  type TechniqueId,
} from "./disciplines.ts";
import { MARKS, type MarkCtx } from "./marks.ts";
import { freshCodex } from "./codex.ts";
import { LEVEL_CAP } from "./progression.ts";
import { createTechniques } from "../systems/techniques.ts";

/* ------------------------------------------------------------------ */
/*  Talent tree ids that DISCIPLINES may reference                     */
/* ------------------------------------------------------------------ */
const VALID_TREES = new Set(["might", "guard", "ember", "way"]);

/* ------------------------------------------------------------------ */
/*  What makes a Discipline worth opening                              */
/* ------------------------------------------------------------------ */
/** A character who has done everything a Mark can count. */
function veteran(): MarkCtx {
  const c = freshCodex();
  for (const m of MARKS) if (typeof m.src === "object") for (const k of m.src.kills) c.k[k] = 9999;
  c.parries = c.dodges = c.falls = c.crafts = c.em = c.ga = c.bo = 9999;
  c.z = Array.from({ length: 99 }, (_, i) => `z${i}`);
  return { c, deaths: 0 };
}

/** Everything systems/techniques.ts answers through one staged fight with `focus` held. */
function played(focus: TechniqueId[]) {
  const s = createTechniques();
  s.setFocus(focus);
  const slots = ["light1", "light2", "light3", "heavy"];
  return JSON.stringify([
    s.kill(0), s.rush(1), s.cast(0), s.kindled(1), s.dodge(0), s.speedMul(0.1), s.nocked(1),
    s.shockRadius(), s.glintRange(), s.lastStand(0, 10, 50), s.standWait(1),
    slots.map((k) => [s.arcMul(k), s.reachAdd(k), s.drawReach(k), s.drawMul(k)]),
  ]);
}

/** Why a Technique is only a placeholder; "" when a player can earn it, focus it, and see it change the fight. */
function placeholder(t: Technique): string {
  if (!t.name.trim() || !t.text.trim()) return "has no name or text";
  if (technique(t.id) !== t) return "is not a defined Technique";
  if (!techniqueOpen(t, LEVEL_CAP, veteran())) return "can never be opened";
  if (!toggleFocus([], t.id, LEVEL_CAP, veteran()).includes(t.id)) return "cannot be put in focus";
  if (played([t.id]) === played([])) return "does nothing in play";
  return "";
}

/** Why an open Discipline has nothing to teach; "" when it has a Talent tree, or Techniques that are all usable. */
function nothingToTeach(id: string, d: Discipline, techniques: readonly Technique[]): string {
  if (d.tree !== undefined) return VALID_TREES.has(d.tree) ? "" : `tree "${d.tree}" unknown`;
  const own = techniques.filter((t) => t.discipline === id);
  if (!own.length) return "neither a Talent tree nor a Technique";
  return own.map((t) => [t.id, placeholder(t)]).filter(([, why]) => why).map(([tid, why]) => `${tid} ${why}`).join("; ");
}

/* ------------------------------------------------------------------ */
/*  DISCIPLINES record                                                 */
/* ------------------------------------------------------------------ */
describe("DISCIPLINES record", () => {
  it("DISCIPLINE_ORDER contains exactly the keys of DISCIPLINES", () => {
    const keys = Object.keys(DISCIPLINES).sort();
    const order = [...DISCIPLINE_ORDER].sort();
    assert.deepStrictEqual(order, keys);
  });

  it("every Discipline has a non-empty name and sub", () => {
    for (const [id, d] of Object.entries(DISCIPLINES)) {
      assert.ok(d.name.length > 0, `${id} name empty`);
      assert.ok(d.sub.length > 0, `${id} sub empty`);
    }
  });

  it("tree references, when present, point to known talent trees", () => {
    for (const [id, d] of Object.entries(DISCIPLINES)) {
      if (d.tree !== undefined) {
        assert.ok(VALID_TREES.has(d.tree), `${id} tree "${d.tree}" unknown`);
      }
    }
  });

  it("open Disciplines all have a Talent tree or usable Techniques; closed ones may not", () => {
    for (const [id, d] of Object.entries(DISCIPLINES)) {
      if (d.open) {
        const why = nothingToTeach(id, d, TECHNIQUES);
        assert.equal(why, "", `open discipline ${id}: ${why}`);
      }
    }
  });

  it("an open Discipline with neither, or with only a placeholder Technique, fails that rule", () => {
    const bare: Discipline = { name: "Archer", sub: "x", open: true };
    const draw = technique("steadydraw")!;
    assert.match(nothingToTeach("archer", bare, []), /neither/);
    assert.match(nothingToTeach("archer", bare, TECHNIQUES.filter((t) => t.discipline !== "archer")), /neither/, "another Discipline's do not count");
    assert.match(nothingToTeach("archer", bare, [{ ...draw, text: " " }]), /no name or text/);
    assert.match(nothingToTeach("archer", bare, [{ ...draw, id: "todo" as TechniqueId }]), /not a defined/);
    assert.match(nothingToTeach("archer", bare, [draw, { ...draw }]), /not a defined/, "one real Technique does not excuse a fake one");
    assert.equal(played(["todo" as TechniqueId]), played([]), "an id no rule answers to changes nothing");
  });

  it("every Technique is usable: it can be earned, focused, and changes the fight", () => {
    for (const t of TECHNIQUES) assert.equal(placeholder(t), "", `${t.id} ${placeholder(t)}`);
  });
});

/* ------------------------------------------------------------------ */
/*  TECHNIQUES array                                                   */
/* ------------------------------------------------------------------ */
describe("TECHNIQUES array", () => {
  it("has at least one entry", () => {
    assert.ok(TECHNIQUES.length > 0);
  });

  it("every Technique id is unique", () => {
    const ids = TECHNIQUES.map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("every Technique has non-empty name and text", () => {
    for (const t of TECHNIQUES) {
      assert.ok(t.name.length > 0, `${t.id} name empty`);
      assert.ok(t.text.length > 0, `${t.id} text empty`);
    }
  });

  it("every Technique references a valid DisciplineId", () => {
    for (const t of TECHNIQUES) {
      assert.ok(t.discipline in DISCIPLINES, `${t.id} discipline "${t.discipline}" not in DISCIPLINES`);
    }
  });

  it("every Technique references a mark that exists in MARKS", () => {
    const markIds = new Set(MARKS.map((m) => m.id));
    for (const t of TECHNIQUES) {
      assert.ok(markIds.has(t.mark), `${t.id} mark "${t.mark}" not found in MARKS`);
    }
  });

  it("every Technique level is a positive finite integer", () => {
    for (const t of TECHNIQUES) {
      assert.ok(Number.isFinite(t.level) && Number.isInteger(t.level) && t.level > 0, `${t.id} level ${t.level}`);
    }
  });

  it("every Technique rank is a positive finite integer (≥ 1)", () => {
    for (const t of TECHNIQUES) {
      assert.ok(Number.isFinite(t.rank) && Number.isInteger(t.rank) && t.rank >= 1, `${t.id} rank ${t.rank}`);
    }
  });

  it("technique() lookup returns the same object for every id", () => {
    for (const t of TECHNIQUES) {
      assert.equal(technique(t.id), t);
    }
  });

  it("technique() returns undefined for unknown ids", () => {
    assert.equal(technique("nonexistent_xyz"), undefined);
    assert.equal(technique(""), undefined);
  });
});

/* ------------------------------------------------------------------ */
/*  TECH numeric constants                                             */
/* ------------------------------------------------------------------ */
describe("TECH constants", () => {
  it("every value is a positive finite number", () => {
    for (const [key, val] of Object.entries(TECH)) {
      assert.ok(typeof val === "number" && Number.isFinite(val) && val > 0, `TECH.${key} = ${val}`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  FOCUS_LEVELS                                                       */
/* ------------------------------------------------------------------ */
describe("FOCUS_LEVELS", () => {
  it("is non-empty and starts at level 1", () => {
    assert.ok(FOCUS_LEVELS.length > 0);
    assert.equal(FOCUS_LEVELS[0], 1);
  });

  it("is strictly monotonically increasing", () => {
    for (let i = 1; i < FOCUS_LEVELS.length; i++) {
      assert.ok(FOCUS_LEVELS[i] > FOCUS_LEVELS[i - 1], `FOCUS_LEVELS[${i}] not > [${i - 1}]`);
    }
  });

  it("every entry is a positive integer", () => {
    for (const l of FOCUS_LEVELS) {
      assert.ok(Number.isInteger(l) && l > 0);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  focusSlots                                                         */
/* ------------------------------------------------------------------ */
describe("focusSlots()", () => {
  it("returns 0 for level 0", () => {
    assert.equal(focusSlots(0), 0);
  });

  it("returns 1 at level 1 (first slot)", () => {
    assert.equal(focusSlots(1), 1);
  });

  it("returns FOCUS_LEVELS.length at or above the highest threshold", () => {
    const max = FOCUS_LEVELS[FOCUS_LEVELS.length - 1];
    assert.equal(focusSlots(max), FOCUS_LEVELS.length);
    assert.equal(focusSlots(max + 100), FOCUS_LEVELS.length);
  });

  it("is monotonically non-decreasing across levels 0-99", () => {
    let prev = focusSlots(0);
    for (let l = 1; l <= 99; l++) {
      const cur = focusSlots(l);
      assert.ok(cur >= prev, `focusSlots(${l}) < focusSlots(${l - 1})`);
      prev = cur;
    }
  });
});

/* ------------------------------------------------------------------ */
/*  techniqueOpen / techniqueNeeds                                     */
/* ------------------------------------------------------------------ */

/** A MarkCtx with a fresh codex and no deaths — all mark counts are zero. */
const EMPTY_CTX = { c: freshCodex(), deaths: 0 };

/** A MarkCtx where every mark is maxed so all techniques are open. */
function maxedCtx() {
  const c = freshCodex();
  // pump every kill-based mark source
  for (const m of MARKS) {
    const need = m.at[2];
    if (typeof m.src === "object" && "kills" in m.src) {
      for (const k of m.src.kills) c.k[k] = (c.k[k] ?? 0) + need;
    }
  }
  c.parries = 999;
  c.dodges = 999;
  c.falls = 999;
  c.crafts = 999;
  c.z = Array.from({ length: 20 }, (_, i) => `zone${i}`);
  c.em = 999;
  c.ga = 999;
  c.bo = 999;
  return { c, deaths: 999 };
}
const MAXED_CTX = maxedCtx();

describe("techniqueOpen() and techniqueNeeds()", () => {
  it("no Technique is open at level 0 with empty context", () => {
    for (const t of TECHNIQUES) {
      assert.equal(techniqueOpen(t, 0, EMPTY_CTX), false, `${t.id} should not be open at level 0`);
    }
  });

  it("techniqueNeeds returns a non-empty string when not open", () => {
    for (const t of TECHNIQUES) {
      if (!techniqueOpen(t, 0, EMPTY_CTX)) {
        const needs = techniqueNeeds(t, 0, EMPTY_CTX);
        assert.ok(needs.length > 0, `${t.id} needs should be non-empty`);
      }
    }
  });

  it("techniqueNeeds mentions the required level when under-levelled", () => {
    for (const t of TECHNIQUES) {
      const needs = techniqueNeeds(t, t.level - 1, EMPTY_CTX);
      assert.ok(needs.includes(`Level ${t.level}`), `${t.id} needs should mention Level ${t.level}`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  openTechniques                                                     */
/* ------------------------------------------------------------------ */
describe("openTechniques()", () => {
  it("returns an empty array at level 0 with empty context", () => {
    assert.deepStrictEqual(openTechniques(0, EMPTY_CTX), []);
  });

  it("returns only valid TechniqueIds", () => {
    const validIds = new Set(TECHNIQUES.map((t) => t.id));
    const ids = openTechniques(99, MAXED_CTX);
    for (const id of ids) {
      assert.ok(validIds.has(id), `unexpected id ${id}`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  cleanFocus                                                         */
/* ------------------------------------------------------------------ */
describe("cleanFocus()", () => {
  it("returns empty for undefined focus", () => {
    assert.deepStrictEqual(cleanFocus(undefined, 1, EMPTY_CTX), []);
  });

  it("strips unknown ids", () => {
    assert.deepStrictEqual(cleanFocus(["bogus", "fake"], 99, EMPTY_CTX), []);
  });

  it("never returns more ids than focusSlots allows", () => {
    // Feed every technique id; at level 0 slots = 0
    const all = TECHNIQUES.map((t) => t.id);
    assert.deepStrictEqual(cleanFocus(all, 0, EMPTY_CTX), []);
  });

  it("deduplicates repeated ids", () => {
    // bloodrush is open in MAXED_CTX, so duplicates are genuinely tested
    const result = cleanFocus(["bloodrush", "bloodrush", "bloodrush"], 99, MAXED_CTX);
    const unique = new Set(result);
    assert.equal(result.length, unique.size);
  });
});

/* ------------------------------------------------------------------ */
/*  toggleFocus                                                        */
/* ------------------------------------------------------------------ */
describe("toggleFocus()", () => {
  it("returns the same array for an unknown technique id", () => {
    const focus: TechniqueId[] = [];
    const result = toggleFocus(focus, "nonexistent", 99, EMPTY_CTX);
    assert.equal(result, focus);
  });

  it("removes a technique that is already focused", () => {
    // Manually build a focus with a known id; toggleFocus should remove it
    const focus: TechniqueId[] = ["bloodrush"];
    const result = toggleFocus(focus, "bloodrush", 99, EMPTY_CTX);
    assert.ok(!result.includes("bloodrush"));
  });
});

/* ------------------------------------------------------------------ */
/*  disciplinesView                                                    */
/* ------------------------------------------------------------------ */
describe("disciplinesView()", () => {
  it("returns one entry per DISCIPLINE_ORDER id, in order", () => {
    const view = disciplinesView(1, EMPTY_CTX, []);
    assert.equal(view.list.length, DISCIPLINE_ORDER.length);
    for (let i = 0; i < DISCIPLINE_ORDER.length; i++) {
      assert.equal(view.list[i].id, DISCIPLINE_ORDER[i]);
    }
  });

  it("slots equals focusSlots for the given level", () => {
    for (const lvl of [0, 1, 10, 50, 99]) {
      const view = disciplinesView(lvl, EMPTY_CTX, []);
      assert.equal(view.slots, focusSlots(lvl), `slots mismatch at level ${lvl}`);
    }
  });

  it("every technique in the view belongs to its parent discipline", () => {
    const view = disciplinesView(50, EMPTY_CTX, []);
    for (const d of view.list) {
      for (const tv of d.techniques) {
        const t = technique(tv.id);
        assert.ok(t, `unknown technique ${tv.id}`);
        assert.equal(t!.discipline, d.id, `${tv.id} listed under ${d.id} but belongs to ${t!.discipline}`);
      }
    }
  });

  it("nextSlot is 0 when all slots are unlocked", () => {
    const maxLevel = FOCUS_LEVELS[FOCUS_LEVELS.length - 1];
    const view = disciplinesView(maxLevel, EMPTY_CTX, []);
    assert.equal(view.nextSlot, 0);
  });
});
