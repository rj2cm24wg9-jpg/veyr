import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  POISE,
  BAR,
  REGEN_AFTER,
  REGEN_RATE,
  FAMILY_POISE,
  poiseFor,
  poiseDamage,
  poiseHit,
  poiseTick,
  hitsToBreak,
  type Poise,
  type PoiseDef,
  type PoiseBlow,
} from "./poise.ts";

// ---------------------------------------------------------------------------
// Exported constants – ranges & sanity
// ---------------------------------------------------------------------------

describe("constants", () => {
  it("BAR is a positive integer", () => {
    assert.ok(BAR > 0);
    assert.equal(BAR, Math.floor(BAR));
  });

  it("REGEN_AFTER is positive", () => {
    assert.ok(REGEN_AFTER > 0);
  });

  it("REGEN_RATE is in (0, 1]", () => {
    assert.ok(REGEN_RATE > 0);
    assert.ok(REGEN_RATE <= 1);
  });

  it("FAMILY_POISE multipliers are > 1", () => {
    for (const [fam, mult] of Object.entries(FAMILY_POISE)) {
      assert.ok(mult > 1, `${fam} multiplier should be > 1, got ${mult}`);
    }
  });

  it("FAMILY_POISE contains mace and greatsword at 1.6", () => {
    assert.equal(FAMILY_POISE["mace"], 1.6);
    assert.equal(FAMILY_POISE["greatsword"], 1.6);
  });
});

// ---------------------------------------------------------------------------
// POISE table – orderings from the design doc
// ---------------------------------------------------------------------------

describe("POISE table", () => {
  it("has all documented foe kinds", () => {
    const expected = [
      "wolf",
      "goblin",
      "bandit",
      "drowned",
      "black_guard",
      "keep_knight",
      "undead_knight",
    ];
    for (const kind of expected) {
      assert.ok(kind in POISE, `missing kind: ${kind}`);
    }
  });

  it("every entry has positive integer light and heavy counts", () => {
    for (const [kind, def] of Object.entries(POISE)) {
      assert.ok(def.light >= 1 && def.light === Math.floor(def.light), `${kind}.light`);
      assert.ok(def.heavy >= 1 && def.heavy === Math.floor(def.heavy), `${kind}.heavy`);
    }
  });

  it("heavy hits-to-break <= light hits-to-break for every kind", () => {
    for (const [kind, def] of Object.entries(POISE)) {
      assert.ok(def.heavy <= def.light, `${kind}: heavy (${def.heavy}) should be <= light (${def.light})`);
    }
  });

  it("ordering: wolf/goblin < bandit/drowned < black_guard < keep_knight/undead_knight (light)", () => {
    assert.ok(POISE.wolf.light < POISE.bandit.light);
    assert.ok(POISE.bandit.light < POISE.black_guard.light);
    assert.ok(POISE.black_guard.light < POISE.keep_knight.light);
    assert.equal(POISE.keep_knight.light, POISE.undead_knight.light);
    assert.equal(POISE.wolf.light, POISE.goblin.light);
    assert.equal(POISE.bandit.light, POISE.drowned.light);
  });

  it("ordering: heavy counts follow the same tier order", () => {
    assert.ok(POISE.wolf.heavy <= POISE.bandit.heavy);
    assert.ok(POISE.bandit.heavy < POISE.black_guard.heavy);
    assert.ok(POISE.black_guard.heavy < POISE.keep_knight.heavy);
  });
});

// ---------------------------------------------------------------------------
// poiseFor
// ---------------------------------------------------------------------------

describe("poiseFor", () => {
  it("returns a full bar for a known kind", () => {
    const p = poiseFor("bandit")!;
    assert.ok(p !== null);
    assert.equal(p.cur, BAR);
    assert.equal(p.max, BAR);
    assert.equal(p.def, POISE.bandit);
  });

  it("returns null for an unknown kind (bosses / missing)", () => {
    assert.equal(poiseFor("dragon_boss"), null);
    assert.equal(poiseFor(""), null);
  });

  it("since starts at REGEN_AFTER (bar is full, no recent blow)", () => {
    const p = poiseFor("wolf")!;
    assert.equal(p.since, REGEN_AFTER);
  });
});

// ---------------------------------------------------------------------------
// poiseDamage
// ---------------------------------------------------------------------------

describe("poiseDamage", () => {
  it("light blow on wolf takes the full bar (1 hit to break)", () => {
    const p = poiseFor("wolf")!;
    assert.equal(poiseDamage(p, { heavy: false }), BAR);
  });

  it("heavy blow on bandit takes the full bar (1 heavy hit to break)", () => {
    const p = poiseFor("bandit")!;
    assert.equal(poiseDamage(p, { heavy: true }), BAR);
  });

  it("light blow on bandit takes half the bar (2 hits to break)", () => {
    const p = poiseFor("bandit")!;
    assert.equal(poiseDamage(p, { heavy: false }), BAR / 2);
  });

  it("heavy damage >= light damage for same foe", () => {
    for (const kind of Object.keys(POISE)) {
      const p = poiseFor(kind)!;
      const light = poiseDamage(p, { heavy: false });
      const heavy = poiseDamage(p, { heavy: true });
      assert.ok(heavy >= light, `${kind}: heavy damage should be >= light`);
    }
  });

  it("mace multiplier increases damage by 60%", () => {
    const p = poiseFor("black_guard")!;
    const base = poiseDamage(p, { heavy: false });
    const mace = poiseDamage(p, { heavy: false, family: "mace" });
    assert.ok(Math.abs(mace - base * 1.6) < 1e-9);
  });

  it("greatsword multiplier increases damage by 60%", () => {
    const p = poiseFor("keep_knight")!;
    const base = poiseDamage(p, { heavy: true });
    const gs = poiseDamage(p, { heavy: true, family: "greatsword" });
    assert.ok(Math.abs(gs - base * 1.6) < 1e-9);
  });

  it("unknown family gives no multiplier (treated as 1)", () => {
    const p = poiseFor("bandit")!;
    const base = poiseDamage(p, { heavy: false });
    const unknown = poiseDamage(p, { heavy: false, family: "dagger" });
    assert.equal(unknown, base);
  });

  it("undefined family gives no multiplier", () => {
    const p = poiseFor("bandit")!;
    const base = poiseDamage(p, { heavy: false });
    const undef = poiseDamage(p, { heavy: false, family: undefined });
    assert.equal(undef, base);
  });
});

// ---------------------------------------------------------------------------
// poiseHit – breaking, refill, armour
// ---------------------------------------------------------------------------

describe("poiseHit", () => {
  it("a single light hit breaks wolf poise", () => {
    const p = poiseFor("wolf")!;
    assert.equal(poiseHit(p, { heavy: false }), true);
  });

  it("bar refills to max after a break", () => {
    const p = poiseFor("wolf")!;
    poiseHit(p, { heavy: false });
    assert.equal(p.cur, p.max);
  });

  it("two light hits break bandit poise, first does not", () => {
    const p = poiseFor("bandit")!;
    assert.equal(poiseHit(p, { heavy: false }), false);
    assert.equal(poiseHit(p, { heavy: false }), true);
  });

  it("one heavy hit breaks bandit poise", () => {
    const p = poiseFor("bandit")!;
    assert.equal(poiseHit(p, { heavy: true }), true);
  });

  it("five light hits break keep_knight poise", () => {
    const p = poiseFor("keep_knight")!;
    for (let i = 0; i < 4; i++) {
      assert.equal(poiseHit(p, { heavy: false }), false);
    }
    assert.equal(poiseHit(p, { heavy: false }), true);
  });

  it("three heavy hits break keep_knight poise", () => {
    const p = poiseFor("keep_knight")!;
    for (let i = 0; i < 2; i++) {
      assert.equal(poiseHit(p, { heavy: true }), false);
    }
    assert.equal(poiseHit(p, { heavy: true }), true);
  });

  it("resets since to 0 on every hit", () => {
    const p = poiseFor("bandit")!;
    p.since = 10;
    poiseHit(p, { heavy: false });
    assert.equal(p.since, 0);
  });

  it("armoured foe keeps 1 poise instead of breaking", () => {
    const p = poiseFor("wolf")!;
    const broke = poiseHit(p, { heavy: true, armoured: true });
    assert.equal(broke, false);
    assert.equal(p.cur, 1);
  });

  it("armoured foe can still be drained further but never breaks while armoured", () => {
    const p = poiseFor("bandit")!;
    // First light hit drains half
    poiseHit(p, { heavy: false, armoured: true });
    // Second light hit would break, but armoured keeps 1
    const broke = poiseHit(p, { heavy: false, armoured: true });
    assert.equal(broke, false);
    assert.equal(p.cur, 1);
  });

  it("after armoured hold at 1, a non-armoured hit breaks", () => {
    const p = poiseFor("wolf")!;
    poiseHit(p, { heavy: false, armoured: true });
    assert.equal(p.cur, 1);
    // Now a light hit should drain BAR (full bar damage) which is >> 1
    const broke = poiseHit(p, { heavy: false });
    assert.equal(broke, true);
    assert.equal(p.cur, p.max); // refilled
  });

  it("mace breaks in fewer hits (monotonicity)", () => {
    const kind = "keep_knight";
    const plain = hitsToBreak(kind, false)!;
    const mace = hitsToBreak(kind, false, "mace")!;
    assert.ok(mace < plain, `mace (${mace}) should break in fewer hits than plain (${plain})`);
  });
});

// ---------------------------------------------------------------------------
// poiseTick – regeneration
// ---------------------------------------------------------------------------

describe("poiseTick", () => {
  it("no regen before REGEN_AFTER seconds", () => {
    const p = poiseFor("bandit")!;
    poiseHit(p, { heavy: false }); // drain half, since = 0
    const after = p.cur;
    poiseTick(p, REGEN_AFTER - 0.01);
    assert.equal(p.cur, after); // unchanged
  });

  it("regen starts after REGEN_AFTER seconds", () => {
    const p = poiseFor("bandit")!;
    poiseHit(p, { heavy: false });
    const after = p.cur;
    poiseTick(p, REGEN_AFTER + 0.5);
    assert.ok(p.cur > after);
  });

  it("regen never exceeds max", () => {
    const p = poiseFor("bandit")!;
    poiseHit(p, { heavy: false });
    // Tick a very long time
    poiseTick(p, 1000);
    assert.equal(p.cur, p.max);
  });

  it("full bar stays full after tick", () => {
    const p = poiseFor("bandit")!;
    poiseTick(p, 10);
    assert.equal(p.cur, p.max);
  });

  it("since accumulates across ticks", () => {
    const p = poiseFor("bandit")!;
    poiseHit(p, { heavy: false });
    assert.equal(p.since, 0);
    poiseTick(p, 1);
    assert.equal(p.since, 1);
    poiseTick(p, 1);
    assert.equal(p.since, 2);
  });

  it("regen rate matches REGEN_RATE fraction per second", () => {
    const p = poiseFor("keep_knight")!;
    poiseHit(p, { heavy: false }); // drain 1/5 of bar
    const drained = p.cur;
    // Advance past REGEN_AFTER, then 1 more second
    poiseTick(p, REGEN_AFTER + 1);
    // The regen portion is only the time past REGEN_AFTER, which is 1 s
    const expected = Math.min(p.max, drained + p.max * REGEN_RATE * 1); // regen caps at a full bar
    assert.ok(
      Math.abs(p.cur - expected) < 1e-9,
      `expected ${expected}, got ${p.cur}`,
    );
  });

  it("a hit resets regen timer", () => {
    const p = poiseFor("keep_knight")!;
    poiseHit(p, { heavy: false });
    poiseTick(p, REGEN_AFTER + 0.5); // start regen
    const before = p.cur;
    poiseHit(p, { heavy: false }); // resets since to 0
    assert.equal(p.since, 0);
    // Tick less than REGEN_AFTER: no regen
    poiseTick(p, REGEN_AFTER - 0.01);
    assert.ok(p.cur <= before); // no regen happened (cur was drained by hit)
  });
});

// ---------------------------------------------------------------------------
// hitsToBreak
// ---------------------------------------------------------------------------

describe("hitsToBreak", () => {
  it("returns null for unknown kinds", () => {
    assert.equal(hitsToBreak("dragon_boss", false), null);
    assert.equal(hitsToBreak("", true), null);
  });

  it("matches documented light hit counts", () => {
    assert.equal(hitsToBreak("wolf", false), 1);
    assert.equal(hitsToBreak("goblin", false), 1);
    assert.equal(hitsToBreak("bandit", false), 2);
    assert.equal(hitsToBreak("drowned", false), 2);
    assert.equal(hitsToBreak("black_guard", false), 3);
    assert.equal(hitsToBreak("keep_knight", false), 5);
    assert.equal(hitsToBreak("undead_knight", false), 5);
  });

  it("matches documented heavy hit counts", () => {
    assert.equal(hitsToBreak("wolf", true), 1);
    assert.equal(hitsToBreak("goblin", true), 1);
    assert.equal(hitsToBreak("bandit", true), 1);
    assert.equal(hitsToBreak("drowned", true), 1);
    assert.equal(hitsToBreak("black_guard", true), 2);
    assert.equal(hitsToBreak("keep_knight", true), 3);
    assert.equal(hitsToBreak("undead_knight", true), 3);
  });

  it("heavy hits-to-break <= light hits-to-break for all kinds", () => {
    for (const kind of Object.keys(POISE)) {
      const light = hitsToBreak(kind, false)!;
      const heavy = hitsToBreak(kind, true)!;
      assert.ok(heavy <= light, `${kind}: heavy ${heavy} > light ${light}`);
    }
  });

  it("mace/greatsword family reduces hits-to-break or keeps equal", () => {
    for (const kind of Object.keys(POISE)) {
      for (const heavy of [false, true]) {
        const plain = hitsToBreak(kind, heavy)!;
        const mace = hitsToBreak(kind, heavy, "mace")!;
        const gs = hitsToBreak(kind, heavy, "greatsword")!;
        assert.ok(mace <= plain, `${kind} heavy=${heavy} mace`);
        assert.ok(gs <= plain, `${kind} heavy=${heavy} greatsword`);
        assert.equal(mace, gs); // same multiplier
      }
    }
  });

  it("unknown family returns same as no family", () => {
    for (const kind of Object.keys(POISE)) {
      assert.equal(hitsToBreak(kind, false, "sword"), hitsToBreak(kind, false));
      assert.equal(hitsToBreak(kind, true, "sword"), hitsToBreak(kind, true));
    }
  });
});

// ---------------------------------------------------------------------------
// Compound invariants
// ---------------------------------------------------------------------------

describe("compound invariants", () => {
  it("break-then-break requires full set of hits again", () => {
    const p = poiseFor("black_guard")!;
    // First break: 3 light hits
    for (let i = 0; i < 3; i++) poiseHit(p, { heavy: false });
    assert.equal(p.cur, p.max); // refilled
    // Second break: another 3 light hits
    let broke = false;
    for (let i = 0; i < 3; i++) {
      if (poiseHit(p, { heavy: false })) broke = true;
    }
    assert.ok(broke);
  });

  it("mixing light and heavy hits drains correctly", () => {
    const p = poiseFor("keep_knight")!;
    // 1 heavy = BAR/3, 1 light = BAR/5
    // 1 heavy + 2 light = BAR/3 + 2*BAR/5 = 5BAR/15 + 6BAR/15 = 11BAR/15 < BAR → no break
    poiseHit(p, { heavy: true });
    poiseHit(p, { heavy: false });
    const broke2 = poiseHit(p, { heavy: false });
    assert.equal(broke2, false);
    // remaining = BAR - 11BAR/15 = 4BAR/15 ≈ 160
    // 1 more heavy = BAR/3 = 200 > 160 → break
    const broke3 = poiseHit(p, { heavy: true });
    assert.equal(broke3, true);
  });

  it("partial regen means more hits needed to break", () => {
    // Drain keep_knight with 4 light hits (needs 5), then let it regen a bit, then need more than 1 to break
    const p = poiseFor("keep_knight")!;
    for (let i = 0; i < 4; i++) poiseHit(p, { heavy: false });
    // Regen for a bit past threshold
    poiseTick(p, REGEN_AFTER + 1);
    // Now one light hit should NOT break (some poise regained)
    const broke = poiseHit(p, { heavy: false });
    assert.equal(broke, false);
  });

  it("poiseFor returns independent instances", () => {
    const a = poiseFor("wolf")!;
    const b = poiseFor("wolf")!;
    poiseHit(a, { heavy: false });
    assert.equal(a.cur, a.max); // refilled after break
    assert.equal(b.cur, BAR); // untouched
    assert.notEqual(a, b);
  });
});
