import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  resolveKillerName,
  resolveWakeTarget,
  buriedProgress,
  type WakeInput,
  type WakeTarget,
} from "./death.ts";
import { BOSSES } from "./bosses.ts";
import { BEASTS, freshCodex } from "./codex.ts";
import { MARKS, markBoon, type MarkCtx } from "./marks.ts";
import { ZONES, SHRINES, PORTALS, type ZoneId } from "./zones.ts";

/* ------------------------------------------------------------------ */
/*  resolveKillerName                                                  */
/* ------------------------------------------------------------------ */
describe("resolveKillerName", () => {
  it("returns empty string for undefined src and undefined mobKind", () => {
    assert.equal(resolveKillerName(undefined, undefined), "");
  });

  it("returns empty string for unknown/garbage src", () => {
    assert.equal(resolveKillerName("__nonexistent_test_id__"), "");
  });

  it('returns "A dark rite" for src "rite"', () => {
    assert.equal(resolveKillerName("rite"), "A dark rite");
  });

  it('returns "A dungeon trap" for src "trap"', () => {
    assert.equal(resolveKillerName("trap"), "A dungeon trap");
  });

  it("resolves every BOSSES entry to a non-empty name", () => {
    for (const [id, boss] of Object.entries(BOSSES)) {
      const name = resolveKillerName(id);
      assert.ok(name.length > 0, `BOSSES["${id}"] should resolve to a non-empty name`);
      assert.equal(name, boss.name);
    }
  });

  it("resolves every BEASTS entry to a non-empty name via mobKind", () => {
    for (const [id, beast] of Object.entries(BEASTS)) {
      const name = resolveKillerName(undefined, id);
      assert.ok(name.length > 0, `BEASTS["${id}"] via mobKind should resolve`);
      assert.equal(name, beast.name);
    }
  });

  it("prefers mobKind over src when both are valid", () => {
    const beastIds = Object.keys(BEASTS);
    if (beastIds.length > 0) {
      const mobKind = beastIds[0];
      // Even with src "rite", mobKind takes priority
      const name = resolveKillerName("rite", mobKind);
      assert.equal(name, BEASTS[mobKind].name);
    }
  });

  it("returns a string (never undefined/null) for any input", () => {
    assert.equal(typeof resolveKillerName(), "string");
    assert.equal(typeof resolveKillerName(""), "string");
    assert.equal(typeof resolveKillerName("rite", ""), "string");
  });
});

/* ------------------------------------------------------------------ */
/*  resolveWakeTarget – shape & path coverage                          */
/* ------------------------------------------------------------------ */
function makeInput(overrides: Partial<WakeInput> = {}): WakeInput {
  return {
    diedZone: "over" as ZoneId,
    flagsEntered: false,
    flagsCookie: false,
    flagsShrine: false,
    respawnShrine: false,
    lastShrine: null,
    hasZone: () => true,
    zoneUnloadSolo: false,
    ...overrides,
  };
}

function assertWakeShape(t: WakeTarget) {
  assert.ok(typeof t.place === "string" && t.place.length > 0, "place must be non-empty string");
  assert.ok(typeof t.region === "string" && t.region.length > 0, "region must be non-empty string");
  assert.ok(typeof t.zone === "string" && t.zone.length > 0, "zone must be non-empty string");
  assert.ok(["bed", "shrine", "door"].includes(t.kind), `kind "${t.kind}" must be bed|shrine|door`);
  assert.ok(ZONES[t.zone], `zone "${t.zone}" must exist in ZONES`);
}

describe("resolveWakeTarget", () => {
  it("returns a valid WakeTarget shape for default (outdoor, no shrine) input", () => {
    const t = resolveWakeTarget(makeInput());
    assertWakeShape(t);
  });

  it('falls back to bed kind when no shrine or door applies', () => {
    const t = resolveWakeTarget(makeInput());
    assert.equal(t.kind, "bed");
  });

  it('returns shrine kind when respawnShrine and flagsShrine are set', () => {
    const t = resolveWakeTarget(makeInput({ respawnShrine: true, flagsShrine: true }));
    assertWakeShape(t);
    assert.equal(t.kind, "shrine");
  });

  it("returns door kind for castle when flagsEntered and not flagsCookie", () => {
    const t = resolveWakeTarget(makeInput({ diedZone: "castle" as ZoneId, flagsEntered: true, flagsCookie: false }));
    assertWakeShape(t);
    assert.equal(t.kind, "door");
  });

  it("does NOT return door for castle when flagsCookie is true", () => {
    const t = resolveWakeTarget(makeInput({ diedZone: "castle" as ZoneId, flagsEntered: true, flagsCookie: true }));
    assertWakeShape(t);
    assert.notEqual(t.kind, "door");
  });

  it("returns door kind when dying in an indoor zone that has an outdoor portal", () => {
    // Find an indoor zone with an outdoor portal (if any exist)
    const indoorPortal = PORTALS.find(
      (p) => p.to !== "castle" && ZONES[p.to]?.indoor && !ZONES[p.from]?.indoor,
    );
    if (indoorPortal) {
      const t = resolveWakeTarget(makeInput({ diedZone: indoorPortal.to as ZoneId }));
      assertWakeShape(t);
      assert.equal(t.kind, "door");
      assert.equal(t.zone, indoorPortal.from);
    }
  });

  it("returns shrine kind when lastShrine is a valid non-forest/hearthfen shrine and zone is loaded", () => {
    const validShrine = SHRINES.find(
      (s) => s.id !== "forest" && s.id !== "hearthfen",
    );
    if (validShrine) {
      const t = resolveWakeTarget(makeInput({ lastShrine: validShrine.id, zoneUnloadSolo: true }));
      assertWakeShape(t);
      assert.equal(t.kind, "shrine");
      assert.equal(t.zone, validShrine.zone);
    }
  });

  it("zone in returned target always exists in ZONES registry", () => {
    // Exhaustively test a handful of representative inputs
    const inputs: WakeInput[] = [
      makeInput(),
      makeInput({ respawnShrine: true, flagsShrine: true }),
      makeInput({ diedZone: "castle" as ZoneId, flagsEntered: true, flagsCookie: false }),
    ];
    for (const inp of inputs) {
      const t = resolveWakeTarget(inp);
      assert.ok(ZONES[t.zone], `returned zone "${t.zone}" must be in ZONES`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  MARKS "buried" entry integrity                                     */
/* ------------------------------------------------------------------ */
describe('MARKS "buried" entry', () => {
  const buried = MARKS.find((m) => m.id === "buried");

  it("exists in MARKS", () => {
    assert.ok(buried, '"buried" mark must exist');
  });

  it("has an `at` array with exactly 3 positive, finite, monotonically increasing thresholds", () => {
    assert.ok(Array.isArray(buried!.at), "`at` must be an array");
    assert.equal(buried!.at.length, 3, "`at` must have 3 entries (ranks 1-3)");
    for (let i = 0; i < buried!.at.length; i++) {
      const v = buried!.at[i];
      assert.ok(Number.isFinite(v) && v > 0, `at[${i}] = ${v} must be finite and positive`);
      if (i > 0) {
        assert.ok(v > buried!.at[i - 1], `at[${i}] must be > at[${i - 1}] (monotonic)`);
      }
    }
  });

  it("count function returns a finite non-negative number for an empty context", () => {
    const emptyCtx: MarkCtx = { c: freshCodex(), deaths: 0 };
    const c = buried!.count(emptyCtx);
    assert.ok(Number.isFinite(c) && c >= 0, `count on empty ctx should be >= 0, got ${c}`);
  });
});

/* ------------------------------------------------------------------ */
/*  buriedProgress                                                     */
/* ------------------------------------------------------------------ */
describe("buriedProgress", () => {
  // Minimal context that yields 0 progress
  const emptyCtx: MarkCtx = { c: freshCodex(), deaths: 0 };

  it("returns an object with rank, have, need, boon, next", () => {
    const p = buriedProgress(emptyCtx);
    assert.ok("rank" in p && "have" in p && "need" in p && "boon" in p && "next" in p);
  });

  it("rank is an integer in [0, 3]", () => {
    const p = buriedProgress(emptyCtx);
    assert.ok(Number.isInteger(p.rank), "rank must be integer");
    assert.ok(p.rank >= 0 && p.rank <= 3, `rank ${p.rank} must be 0-3`);
  });

  it("have is a finite non-negative number", () => {
    const p = buriedProgress(emptyCtx);
    assert.ok(Number.isFinite(p.have) && p.have >= 0);
  });

  it("need is a finite positive number", () => {
    const p = buriedProgress(emptyCtx);
    assert.ok(Number.isFinite(p.need) && p.need > 0, `need must be > 0, got ${p.need}`);
  });

  it("boon and next are strings", () => {
    const p = buriedProgress(emptyCtx);
    assert.equal(typeof p.boon, "string");
    assert.equal(typeof p.next, "string");
  });

  it("at rank 0, next is non-empty (there is a rank 1 boon)", () => {
    const p = buriedProgress(emptyCtx);
    if (p.rank === 0) {
      assert.ok(p.next.length > 0, "next boon text should be non-empty at rank 0");
    }
  });
});

/* ------------------------------------------------------------------ */
/*  Cross-reference: SHRINES zones exist in ZONES                      */
/* ------------------------------------------------------------------ */
describe("SHRINES zone references", () => {
  it("every shrine references a valid ZoneId in ZONES", () => {
    for (const sh of SHRINES) {
      assert.ok(ZONES[sh.zone], `shrine "${sh.id}" references zone "${sh.zone}" which must exist in ZONES`);
    }
  });

  it("every shrine has a non-empty id and name", () => {
    for (const sh of SHRINES) {
      assert.ok(sh.id && sh.id.length > 0, "shrine id must be non-empty");
      assert.ok(sh.name && sh.name.length > 0, `shrine "${sh.id}" name must be non-empty`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  Cross-reference: PORTALS zone references                           */
/* ------------------------------------------------------------------ */
describe("PORTALS zone references", () => {
  it("every portal from/to references a valid ZoneId in ZONES", () => {
    for (const p of PORTALS) {
      assert.ok(ZONES[p.from], `portal from "${p.from}" must exist in ZONES`);
      assert.ok(ZONES[p.to], `portal to "${p.to}" must exist in ZONES`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  BOSSES / BEASTS name integrity                                     */
/* ------------------------------------------------------------------ */
describe("BOSSES registry", () => {
  it("every boss has a non-empty name string", () => {
    for (const [id, boss] of Object.entries(BOSSES)) {
      assert.ok(typeof boss.name === "string" && boss.name.length > 0, `BOSSES["${id}"].name must be non-empty`);
    }
  });
});

describe("BEASTS registry", () => {
  it("every beast has a non-empty name string", () => {
    for (const [id, beast] of Object.entries(BEASTS)) {
      assert.ok(typeof beast.name === "string" && beast.name.length > 0, `BEASTS["${id}"].name must be non-empty`);
    }
  });
});
