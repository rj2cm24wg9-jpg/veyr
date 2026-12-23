import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { attackId, attackFor, isHitEvent } from "./types.ts";
import type { Moveset, AttackDef, HitEvent } from "./types.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const mkDef = (overrides?: Partial<AttackDef>): AttackDef => ({
  clip: "test_clip",
  stamina: 10,
  dmgMul: 1.0,
  poise: 5,
  reach: 2,
  ...overrides,
});

const mkMoveset = (lightCount = 3, overrides?: Partial<Moveset>): Moveset => ({
  light: Array.from({ length: lightCount }, (_, i) => mkDef({ clip: `light${i + 1}` })),
  heavy: mkDef({ clip: "heavy" }),
  ...overrides,
});

const mkHit = (overrides?: Partial<HitEvent>): HitEvent => ({
  attacker: "player1",
  target: "foe1",
  attack: "sword.light1",
  t: 1.5,
  at: { x: 0, y: 1, z: 2 },
  poise: 5,
  dmg: 20,
  ...overrides,
});

// ---------------------------------------------------------------------------
// attackId
// ---------------------------------------------------------------------------

describe("attackId", () => {
  it("produces <family>.<slot> for a normal family", () => {
    assert.equal(attackId("sword", "light1"), "sword.light1");
  });

  it("produces <family>.<slot> for every AttackSlot variant", () => {
    const slots = ["light1", "light2", "light3", "heavy", "charged", "run"] as const;
    for (const s of slots) {
      assert.equal(attackId("mace", s), `mace.${s}`);
    }
  });

  it('falls back to "fists" when family is empty string', () => {
    assert.equal(attackId("", "heavy"), "fists.heavy");
  });

  it('falls back to "fists" when family is falsy (empty string)', () => {
    // The source uses `family || "fists"`, so any falsy string → "fists"
    assert.equal(attackId("", "light2"), "fists.light2");
  });

  it("preserves an arbitrary string family", () => {
    assert.equal(attackId("greataxe", "run"), "greataxe.run");
  });

  it("is deterministic (same inputs → same output)", () => {
    const a = attackId("sword", "charged");
    const b = attackId("sword", "charged");
    assert.equal(a, b);
  });

  it("returns a string containing exactly one dot", () => {
    const id = attackId("spear", "heavy");
    assert.equal(id.split(".").length, 2);
  });
});

// ---------------------------------------------------------------------------
// attackFor
// ---------------------------------------------------------------------------

describe("attackFor", () => {
  it("returns heavy def for slot 'heavy'", () => {
    const m = mkMoveset();
    assert.equal(attackFor(m, "heavy"), m.heavy);
  });

  it("returns charged def for slot 'charged' when present", () => {
    const charged = mkDef({ clip: "charged" });
    const m = mkMoveset(2, { charged });
    assert.equal(attackFor(m, "charged"), charged);
  });

  it("returns undefined for slot 'charged' when absent", () => {
    const m = mkMoveset(2);
    assert.equal(attackFor(m, "charged"), undefined);
  });

  it("returns run def for slot 'run' when present", () => {
    const run = mkDef({ clip: "run" });
    const m = mkMoveset(2, { run });
    assert.equal(attackFor(m, "run"), run);
  });

  it("returns undefined for slot 'run' when absent", () => {
    const m = mkMoveset(1);
    assert.equal(attackFor(m, "run"), undefined);
  });

  it("returns light[0] for slot 'light1'", () => {
    const m = mkMoveset(3);
    assert.equal(attackFor(m, "light1"), m.light[0]);
  });

  it("returns light[1] for slot 'light2'", () => {
    const m = mkMoveset(3);
    assert.equal(attackFor(m, "light2"), m.light[1]);
  });

  it("returns light[2] for slot 'light3'", () => {
    const m = mkMoveset(3);
    assert.equal(attackFor(m, "light3"), m.light[2]);
  });

  it("clamps light2 to last light when moveset has only 1 light", () => {
    const m = mkMoveset(1);
    assert.equal(attackFor(m, "light2"), m.light[0]);
  });

  it("clamps light3 to last light when moveset has only 2 lights", () => {
    const m = mkMoveset(2);
    assert.equal(attackFor(m, "light3"), m.light[1]);
  });

  it("clamps light3 to last light when moveset has only 1 light", () => {
    const m = mkMoveset(1);
    assert.equal(attackFor(m, "light3"), m.light[0]);
  });

  it("is deterministic across repeated calls", () => {
    const m = mkMoveset(3);
    assert.equal(attackFor(m, "light1"), attackFor(m, "light1"));
    assert.equal(attackFor(m, "heavy"), attackFor(m, "heavy"));
  });

  it("returns the exact same reference, not a copy", () => {
    const m = mkMoveset(2);
    assert.equal(attackFor(m, "light1") === m.light[0], true);
  });
});

// ---------------------------------------------------------------------------
// isHitEvent
// ---------------------------------------------------------------------------

describe("isHitEvent", () => {
  it("accepts a well-formed HitEvent", () => {
    assert.equal(isHitEvent(mkHit()), true);
  });

  it("accepts every valid attack slot pattern", () => {
    const slots = ["light1", "light2", "light3", "heavy", "charged", "run"] as const;
    for (const s of slots) {
      assert.equal(isHitEvent(mkHit({ attack: `sword.${s}` as any })), true, `slot ${s}`);
    }
  });

  it("accepts attack with empty family prefix (regex allows ^[a-z]*)", () => {
    assert.equal(isHitEvent(mkHit({ attack: ".heavy" as any })), true);
  });

  it("rejects attack with uppercase family", () => {
    assert.equal(isHitEvent(mkHit({ attack: "Sword.heavy" as any })), false);
  });

  it("rejects attack with digit in family", () => {
    assert.equal(isHitEvent(mkHit({ attack: "sword2.heavy" as any })), false);
  });

  it("rejects attack with unknown slot", () => {
    assert.equal(isHitEvent(mkHit({ attack: "sword.light4" as any })), false);
  });

  it("rejects attack with no dot", () => {
    assert.equal(isHitEvent(mkHit({ attack: "swordheavy" as any })), false);
  });

  it("rejects null", () => {
    assert.equal(isHitEvent(null), false);
  });

  it("rejects undefined", () => {
    assert.equal(isHitEvent(undefined), false);
  });

  it("rejects a primitive string", () => {
    assert.equal(isHitEvent("not an event"), false);
  });

  it("rejects a number", () => {
    assert.equal(isHitEvent(42), false);
  });

  it("rejects empty object", () => {
    assert.equal(isHitEvent({}), false);
  });

  it("rejects when attacker is empty string", () => {
    assert.equal(isHitEvent(mkHit({ attacker: "" })), false);
  });

  it("rejects when target is empty string", () => {
    assert.equal(isHitEvent(mkHit({ target: "" })), false);
  });

  it("rejects when t is negative", () => {
    assert.equal(isHitEvent(mkHit({ t: -1 })), false);
  });

  it("accepts when t is zero (boundary)", () => {
    assert.equal(isHitEvent(mkHit({ t: 0 })), true);
  });

  it("rejects when t is NaN", () => {
    assert.equal(isHitEvent(mkHit({ t: NaN })), false);
  });

  it("rejects when t is Infinity", () => {
    assert.equal(isHitEvent(mkHit({ t: Infinity })), false);
  });

  it("rejects when dmg is negative", () => {
    assert.equal(isHitEvent(mkHit({ dmg: -0.1 })), false);
  });

  it("accepts when dmg is zero (boundary)", () => {
    assert.equal(isHitEvent(mkHit({ dmg: 0 })), true);
  });

  it("rejects when poise is negative", () => {
    assert.equal(isHitEvent(mkHit({ poise: -1 })), false);
  });

  it("accepts when poise is zero (boundary)", () => {
    assert.equal(isHitEvent(mkHit({ poise: 0 })), true);
  });

  it("rejects when at is missing", () => {
    const e = mkHit();
    (e as any).at = undefined;
    assert.equal(isHitEvent(e), false);
  });

  it("rejects when at.x is NaN", () => {
    assert.equal(isHitEvent(mkHit({ at: { x: NaN, y: 0, z: 0 } })), false);
  });

  it("rejects when at.y is Infinity", () => {
    assert.equal(isHitEvent(mkHit({ at: { x: 0, y: Infinity, z: 0 } })), false);
  });

  it("rejects when at.z is a string", () => {
    const e = mkHit();
    (e.at as any).z = "bad";
    assert.equal(isHitEvent(e), false);
  });

  it("rejects when attacker exceeds 64 chars", () => {
    assert.equal(isHitEvent(mkHit({ attacker: "a".repeat(65) })), false);
  });

  it("accepts when attacker is exactly 64 chars", () => {
    assert.equal(isHitEvent(mkHit({ attacker: "a".repeat(64) })), true);
  });

  it("is deterministic for the same input object", () => {
    const e = mkHit();
    assert.equal(isHitEvent(e), isHitEvent(e));
  });
});
