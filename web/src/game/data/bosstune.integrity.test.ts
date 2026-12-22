import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  bossTune,
  fightersOf,
  Pressure,
  BossPoise,
  BOSS_POISE,
  PRESS_MIN_TELL,
  type BossTune,
  type PressPattern,
} from "./bosstune.ts";

/* ------------------------------------------------------------------ */
/*  Valid enum values derived from the PressPattern union              */
/* ------------------------------------------------------------------ */
const VALID_PATTERNS: PressPattern[] = [
  "far",
  "near",
  "all",
  "volley",
  "tide",
  "split",
];

/* ------------------------------------------------------------------ */
/*  The six known boss ids (derived from BASE keys in the source)     */
/* ------------------------------------------------------------------ */
const BOSS_IDS = [
  "cookie",
  "boe",
  "bram",
  "finlay",
  "stevie",
  "grave_king",
];

/* ------------------------------------------------------------------ */
/*  fightersOf – clamping / edge-case helper                          */
/* ------------------------------------------------------------------ */
describe("fightersOf", () => {
  it("clamps below 1 to 1", () => {
    assert.equal(fightersOf(0), 1);
    assert.equal(fightersOf(-5), 1);
  });

  it("clamps above 4 to 4", () => {
    assert.equal(fightersOf(5), 4);
    assert.equal(fightersOf(100), 4);
  });

  it("rounds fractional values", () => {
    assert.equal(fightersOf(1.4), 1);
    assert.equal(fightersOf(1.6), 2);
    assert.equal(fightersOf(3.5), 4);
  });

  it("treats NaN as 1", () => {
    assert.equal(fightersOf(NaN), 1);
  });

  it("passes through valid integers 1-4 unchanged", () => {
    for (let n = 1; n <= 4; n++) assert.equal(fightersOf(n), n);
  });
});

/* ------------------------------------------------------------------ */
/*  bossTune – unknown id returns null                                */
/* ------------------------------------------------------------------ */
describe("bossTune", () => {
  it("returns null for an unknown boss id", () => {
    assert.equal(bossTune("nonexistent", 1), null);
    assert.equal(bossTune("", 2), null);
  });

  it("returns a non-null BossTune for every known boss id", () => {
    for (const id of BOSS_IDS) {
      const t = bossTune(id, 1);
      assert.notEqual(t, null, `${id} should produce a tune`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  BASE registry – numeric fields finite & positive, valid patterns  */
/* ------------------------------------------------------------------ */
describe("BASE registry numeric sanity (via bossTune)", () => {
  for (const id of BOSS_IDS) {
    describe(id, () => {
      it("dmg is finite and > 0 for every party size", () => {
        for (let n = 1; n <= 4; n++) {
          const t = bossTune(id, n)!;
          assert.ok(Number.isFinite(t.dmg) && t.dmg > 0, `dmg=${t.dmg} n=${n}`);
        }
      });

      it("pace is finite, > 0, and ≤ 1", () => {
        for (let n = 1; n <= 4; n++) {
          const t = bossTune(id, n)!;
          assert.ok(Number.isFinite(t.pace) && t.pace > 0 && t.pace <= 1, `pace=${t.pace} n=${n}`);
        }
      });

      it("press.pattern is a valid PressPattern", () => {
        const t = bossTune(id, 1)!;
        assert.ok(
          VALID_PATTERNS.includes(t.press.pattern),
          `pattern=${t.press.pattern}`,
        );
      });

      it("press numeric fields are finite and positive", () => {
        for (let n = 1; n <= 4; n++) {
          const p = bossTune(id, n)!.press;
          for (const key of ["every", "r", "t", "dmg", "chain", "targets"] as const) {
            const v = p[key] as number;
            assert.ok(Number.isFinite(v) && v > 0, `${key}=${v} n=${n}`);
          }
          assert.ok(Number.isFinite(p.gap) && p.gap >= 0, `gap=${p.gap} n=${n}`);
          assert.ok(Number.isFinite(p.from) && p.from >= 1, `from=${p.from} n=${n}`);
        }
      });

      it("press.text is a non-empty string", () => {
        const t = bossTune(id, 1)!;
        assert.ok(typeof t.press.text === "string" && t.press.text.length > 0);
      });

      it("press.t never drops below PRESS_MIN_TELL", () => {
        for (let n = 1; n <= 4; n++) {
          const t = bossTune(id, n)!;
          assert.ok(t.press.t >= PRESS_MIN_TELL, `t=${t.press.t} < min=${PRESS_MIN_TELL}`);
        }
      });
    });
  }
});

/* ------------------------------------------------------------------ */
/*  Monotonicity: more fighters → faster pace, more (or equal) dmg   */
/* ------------------------------------------------------------------ */
describe("party-size monotonicity", () => {
  for (const id of BOSS_IDS) {
    it(`${id}: pace decreases (or stays) as fighters grow`, () => {
      let prev = bossTune(id, 1)!.pace;
      for (let n = 2; n <= 4; n++) {
        const cur = bossTune(id, n)!.pace;
        assert.ok(cur <= prev, `pace n=${n} (${cur}) > n=${n - 1} (${prev})`);
        prev = cur;
      }
    });

    it(`${id}: dmg increases (or stays) as fighters grow (non-realm)`, () => {
      let prev = bossTune(id, 1)!.dmg;
      for (let n = 2; n <= 4; n++) {
        const cur = bossTune(id, n)!.dmg;
        assert.ok(cur >= prev, `dmg n=${n} (${cur}) < n=${n - 1} (${prev})`);
        prev = cur;
      }
    });

    it(`${id}: press.every decreases (or stays) as fighters grow`, () => {
      let prev = bossTune(id, 1)!.press.every;
      for (let n = 2; n <= 4; n++) {
        const cur = bossTune(id, n)!.press.every;
        assert.ok(cur <= prev, `every n=${n} (${cur}) > n=${n - 1} (${prev})`);
        prev = cur;
      }
    });

    it(`${id}: press.targets increases (or stays) as fighters grow`, () => {
      let prev = bossTune(id, 1)!.press.targets;
      for (let n = 2; n <= 4; n++) {
        const cur = bossTune(id, n)!.press.targets;
        assert.ok(cur >= prev, `targets n=${n} (${cur}) < n=${n - 1} (${prev})`);
        prev = cur;
      }
    });
  }
});

/* ------------------------------------------------------------------ */
/*  realmDmg flag: dmg equals the base (no party scaling)             */
/* ------------------------------------------------------------------ */
describe("realmDmg strips party scaling from dmg", () => {
  for (const id of BOSS_IDS) {
    it(`${id}: realmDmg=true gives same dmg for all party sizes`, () => {
      const base = bossTune(id, 1, 1, true)!.dmg;
      for (let n = 2; n <= 4; n++) {
        assert.equal(bossTune(id, n, 1, true)!.dmg, base, `n=${n}`);
      }
    });
  }
});

/* ------------------------------------------------------------------ */
/*  tide pattern: chain grows with phase                              */
/* ------------------------------------------------------------------ */
describe("tide chain grows with phase", () => {
  it("grave_king chain increases each phase", () => {
    const c1 = bossTune("grave_king", 2, 1)!.press.chain;
    const c2 = bossTune("grave_king", 2, 2)!.press.chain;
    const c3 = bossTune("grave_king", 2, 3)!.press.chain;
    assert.ok(c2 > c1, `phase2 chain (${c2}) should exceed phase1 (${c1})`);
    assert.ok(c3 > c2, `phase3 chain (${c3}) should exceed phase2 (${c2})`);
  });

  it("non-tide bosses keep constant chain across phases", () => {
    for (const id of BOSS_IDS.filter((i) => i !== "grave_king")) {
      const c1 = bossTune(id, 2, 1)!.press.chain;
      const c3 = bossTune(id, 2, 3)!.press.chain;
      assert.equal(c1, c3, `${id} chain should be constant`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  BOSS_POISE registry                                               */
/* ------------------------------------------------------------------ */
describe("BOSS_POISE registry", () => {
  const poiseIds = Object.keys(BOSS_POISE);

  it("every poise id is a known boss id", () => {
    for (const id of poiseIds) {
      assert.ok(BOSS_IDS.includes(id), `${id} not in BOSS_IDS`);
    }
  });

  it("all numeric fields are finite and positive", () => {
    for (const [id, def] of Object.entries(BOSS_POISE)) {
      for (const key of [
        "max",
        "light",
        "heavy",
        "regenAfter",
        "regen",
        "immune",
        "stagger",
        "grow",
      ] as const) {
        const v = def[key];
        assert.ok(Number.isFinite(v) && v > 0, `${id}.${key}=${v}`);
      }
    }
  });

  it("heavy > light for every boss", () => {
    for (const [id, def] of Object.entries(BOSS_POISE)) {
      assert.ok(def.heavy > def.light, `${id}: heavy (${def.heavy}) <= light (${def.light})`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  BossPoise class                                                   */
/* ------------------------------------------------------------------ */
describe("BossPoise", () => {
  it("has=false for a boss without poise", () => {
    const bp = new BossPoise("cookie");
    assert.equal(bp.has, false);
    assert.equal(bp.max(1), 0);
  });

  it("has=true for a boss with poise", () => {
    const bp = new BossPoise("bram");
    assert.equal(bp.has, true);
    assert.ok(bp.max(1) > 0);
  });

  it("max grows with phase", () => {
    const bp = new BossPoise("grave_king");
    const m1 = bp.max(1);
    const m2 = bp.max(2);
    const m3 = bp.max(3);
    assert.ok(m2 > m1, `phase2 max (${m2}) should exceed phase1 (${m1})`);
    assert.ok(m3 > m2, `phase3 max (${m3}) should exceed phase2 (${m2})`);
  });

  it("hit returns false when immune, true on break", () => {
    const bp = new BossPoise("bram");
    const def = BOSS_POISE["bram"];
    // Drain the bar with heavy hits until it breaks
    let broke = false;
    for (let i = 0; i < 100; i++) {
      if (bp.hit(true, 1)) {
        broke = true;
        break;
      }
    }
    assert.ok(broke, "bar should eventually break");
    // Immediately after break, another hit should be immune (returns false)
    assert.equal(bp.hit(true, 1), false);
  });
});

/* ------------------------------------------------------------------ */
/*  Pressure class – basic wiring                                     */
/* ------------------------------------------------------------------ */
describe("Pressure", () => {
  it("tune returns null for unknown id", () => {
    const p = new Pressure("unknown");
    assert.equal(p.tune(), null);
  });

  it("step returns empty array when no alive foes", () => {
    const p = new Pressure("cookie");
    const hits = p.step(1, 2, [], 0, 0);
    assert.deepEqual(hits, []);
  });

  it("does not fire press before its from-phase", () => {
    const p = new Pressure("cookie", () => 0.5);
    const foes = [{ x: 5, z: 0 }];
    // cookie press.from = 2, so phase 1 should never produce hits
    const allHits: unknown[] = [];
    for (let i = 0; i < 200; i++) {
      allHits.push(...p.step(0.1, 1, foes, 0, 0));
    }
    assert.equal(allHits.length, 0);
  });

  it("party high-water mark never decreases", () => {
    const p = new Pressure("boe");
    const foes3 = [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 2, z: 0 }];
    p.step(0.1, 1, foes3, 0, 0);
    assert.equal(p.party, 3);
    const foes1 = [{ x: 0, z: 0 }];
    p.step(0.1, 1, foes1, 0, 0);
    assert.equal(p.party, 3, "party should not decrease");
  });

  it("reset brings party back to 1", () => {
    const p = new Pressure("boe");
    p.step(0.1, 1, [{ x: 0, z: 0 }, { x: 1, z: 0 }], 0, 0);
    assert.equal(p.party, 2);
    p.reset();
    assert.equal(p.party, 1);
  });
});

/* ------------------------------------------------------------------ */
/*  PRESS_MIN_TELL is a sane positive constant                        */
/* ------------------------------------------------------------------ */
describe("PRESS_MIN_TELL", () => {
  it("is a finite positive number ≥ 1 second", () => {
    assert.ok(Number.isFinite(PRESS_MIN_TELL) && PRESS_MIN_TELL >= 1);
  });
});
