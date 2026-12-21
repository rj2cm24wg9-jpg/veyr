import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  reactSide,
  reactEnvelope,
  reactOffset,
  reactDone,
  Flinch,
  REACT_LIGHT,
  REACT_HEAVY,
  REACT_TIME,
  REACT_STAGGER_TIME,
  REACT_MAX,
  BOSS_REACT_SCALE,
  type ReactSide as ReactSideType,
} from "./react.ts";

/* ------------------------------------------------------------------ */
/*  Constants                                                         */
/* ------------------------------------------------------------------ */

describe("exported constants", () => {
  it("REACT_LIGHT < REACT_HEAVY", () => {
    assert.ok(REACT_LIGHT < REACT_HEAVY);
  });

  it("REACT_LIGHT and REACT_HEAVY are exact", () => {
    assert.equal(REACT_LIGHT, 0.18);
    assert.equal(REACT_HEAVY, 0.34);
  });

  it("REACT_TIME < REACT_STAGGER_TIME", () => {
    assert.ok(REACT_TIME < REACT_STAGGER_TIME);
  });

  it("REACT_TIME and REACT_STAGGER_TIME are exact", () => {
    assert.equal(REACT_TIME, 0.3);
    assert.equal(REACT_STAGGER_TIME, 0.5);
  });

  it("REACT_MAX is 0.45", () => {
    assert.equal(REACT_MAX, 0.45);
  });

  it("BOSS_REACT_SCALE is 0.6", () => {
    assert.equal(BOSS_REACT_SCALE, 0.6);
  });
});

/* ------------------------------------------------------------------ */
/*  reactSide                                                         */
/* ------------------------------------------------------------------ */

describe("reactSide", () => {
  // Foe at origin facing +z (yaw=0 → sin0=0, cos0=1 → faces (0,1))
  const foe0 = { x: 0, z: 0, yaw: 0 };

  it("attacker directly in front → front", () => {
    assert.equal(reactSide(foe0, { x: 0, z: 5 }), "front");
  });

  it("attacker directly behind → back", () => {
    assert.equal(reactSide(foe0, { x: 0, z: -5 }), "back");
  });

  it("attacker to the left → left", () => {
    // left vector = (cos0, -sin0) = (1, 0), so positive x is left
    assert.equal(reactSide(foe0, { x: 5, z: 0 }), "left");
  });

  it("attacker to the right → right", () => {
    assert.equal(reactSide(foe0, { x: -5, z: 0 }), "right");
  });

  it("tie between front and left resolves to front (|f|==|l|, f>=0, l>=0)", () => {
    // f = dx*sin(yaw)+dz*cos(yaw), l = dx*cos(yaw)-dz*sin(yaw)
    // yaw=0: f=dz, l=dx. Equal when dx==dz. |f|>=|l| is true → front.
    assert.equal(reactSide(foe0, { x: 5, z: 5 }), "front");
  });

  it("tie between back and right resolves to back (|f|==|l|, f<0, l<0)", () => {
    assert.equal(reactSide(foe0, { x: -5, z: -5 }), "back");
  });

  it("tie between front and right resolves to front", () => {
    assert.equal(reactSide(foe0, { x: -5, z: 5 }), "front");
  });

  it("tie between back and left resolves to back", () => {
    assert.equal(reactSide(foe0, { x: 5, z: -5 }), "back");
  });

  it("works with non-zero foe position", () => {
    const foe = { x: 10, z: 10, yaw: 0 };
    assert.equal(reactSide(foe, { x: 10, z: 15 }), "front");
  });

  it("works with rotated foe (yaw = π/2)", () => {
    // yaw=π/2 → faces (sin π/2, cos π/2) = (1, 0)
    // f = dx*1 + dz*0 = dx, l = dx*0 - dz*1 = -dz
    const foe = { x: 0, z: 0, yaw: Math.PI / 2 };
    assert.equal(reactSide(foe, { x: 5, z: 0 }), "front");
    assert.equal(reactSide(foe, { x: -5, z: 0 }), "back");
    assert.equal(reactSide(foe, { x: 0, z: -5 }), "left");
    assert.equal(reactSide(foe, { x: 0, z: 5 }), "right");
  });

  it("is deterministic", () => {
    const a = reactSide(foe0, { x: 3, z: 7 });
    const b = reactSide(foe0, { x: 3, z: 7 });
    assert.equal(a, b);
  });
});

/* ------------------------------------------------------------------ */
/*  reactEnvelope                                                     */
/* ------------------------------------------------------------------ */

describe("reactEnvelope", () => {
  it("returns 0 for t < 0 (guard: !(t >= 0))", () => {
    assert.equal(reactEnvelope(-0.01), 0);
    assert.equal(reactEnvelope(-100), 0);
  });

  it("returns 0 for NaN t (!(NaN >= 0) is true)", () => {
    assert.equal(reactEnvelope(NaN), 0);
  });

  it("returns 0 at t == 0 (rise phase: 0/rise = 0)", () => {
    assert.equal(reactEnvelope(0), 0);
  });

  it("returns 1 at the end of the rise phase (t = 0.05)", () => {
    assert.equal(reactEnvelope(0.05), 1);
  });

  it("returns 0 at t == dur (default REACT_TIME)", () => {
    assert.equal(reactEnvelope(REACT_TIME), 0);
  });

  it("returns 0 for t > dur", () => {
    assert.equal(reactEnvelope(1.0), 0);
  });

  it("monotonically rises during [0, 0.05]", () => {
    let prev = reactEnvelope(0);
    for (let t = 0.005; t <= 0.05; t += 0.005) {
      const cur = reactEnvelope(t);
      assert.ok(cur >= prev, `envelope should rise: t=${t}`);
      prev = cur;
    }
  });

  it("monotonically falls during [0.05, REACT_TIME]", () => {
    let prev = reactEnvelope(0.05);
    for (let t = 0.06; t <= REACT_TIME - 0.001; t += 0.01) {
      const cur = reactEnvelope(t);
      assert.ok(cur <= prev, `envelope should fall: t=${t}`);
      prev = cur;
    }
  });

  it("respects custom dur parameter", () => {
    const dur = 1.0;
    assert.equal(reactEnvelope(dur, dur), 0);
    assert.ok(reactEnvelope(0.05, dur) === 1); // peak of rise
    assert.ok(reactEnvelope(0.5, dur) > 0); // mid-decay still positive
  });

  it("all values in [0, 1] for the default duration", () => {
    for (let t = 0; t <= REACT_TIME; t += 0.001) {
      const v = reactEnvelope(t);
      assert.ok(v >= 0 && v <= 1, `out of range at t=${t}: ${v}`);
    }
  });

  it("is deterministic", () => {
    assert.equal(reactEnvelope(0.1), reactEnvelope(0.1));
  });
});

/* ------------------------------------------------------------------ */
/*  reactOffset                                                       */
/* ------------------------------------------------------------------ */

describe("reactOffset", () => {
  it("front hit → negative pitch, zero roll", () => {
    const o = reactOffset("front", 0.05);
    assert.ok(o.pitch < 0);
    assert.equal(o.roll, 0);
  });

  it("back hit → positive pitch, zero roll", () => {
    const o = reactOffset("back", 0.05);
    assert.ok(o.pitch > 0);
    assert.equal(o.roll, 0);
  });

  it("left hit → zero pitch, positive roll", () => {
    const o = reactOffset("left", 0.05);
    assert.equal(o.pitch, 0);
    assert.ok(o.roll > 0);
  });

  it("right hit → zero pitch, negative roll", () => {
    const o = reactOffset("right", 0.05);
    assert.equal(o.pitch, 0);
    assert.ok(o.roll < 0);
  });

  it("at t=0 returns zero (envelope is 0)", () => {
    const o = reactOffset("front", 0);
    assert.ok(o.pitch === 0); // may be -0
    assert.equal(o.roll, 0);
  });

  it("at t >= REACT_TIME returns zero (envelope is 0)", () => {
    const o = reactOffset("front", REACT_TIME);
    assert.ok(o.pitch === 0); // may be -0
    assert.equal(o.roll, 0);
  });

  it("light hit amplitude at peak equals REACT_LIGHT", () => {
    // At t=0.05 envelope=1, light, not staggered → a = min(REACT_MAX, REACT_LIGHT) * 1
    const o = reactOffset("front", 0.05);
    assert.equal(o.pitch, -REACT_LIGHT);
  });

  it("heavy hit amplitude at peak equals REACT_HEAVY", () => {
    const o = reactOffset("front", 0.05, { heavy: true });
    assert.equal(o.pitch, -REACT_HEAVY);
  });

  it("staggered multiplier is 1.3× at peak (light)", () => {
    const o = reactOffset("front", 0.05, { staggered: true });
    const expected = Math.min(REACT_MAX, REACT_LIGHT * 1.3);
    assert.equal(o.pitch, -expected);
  });

  it("heavy + staggered is clamped to REACT_MAX", () => {
    // REACT_HEAVY * 1.3 = 0.442, < REACT_MAX 0.45 → not clamped
    const o = reactOffset("front", 0.05, { heavy: true, staggered: true });
    const expected = Math.min(REACT_MAX, REACT_HEAVY * 1.3);
    assert.equal(o.pitch, -expected);
  });

  it("magnitude never exceeds REACT_MAX", () => {
    const sides: ReactSideType[] = ["front", "back", "left", "right"];
    for (const side of sides) {
      for (let t = 0; t <= REACT_STAGGER_TIME; t += 0.01) {
        const o = reactOffset(side, t, { heavy: true, staggered: true });
        assert.ok(Math.abs(o.pitch) <= REACT_MAX + 1e-12);
        assert.ok(Math.abs(o.roll) <= REACT_MAX + 1e-12);
      }
    }
  });

  it("staggered uses REACT_STAGGER_TIME as duration (still nonzero past REACT_TIME)", () => {
    const o = reactOffset("front", REACT_TIME + 0.05, { staggered: true });
    assert.ok(o.pitch < 0, "should still be leaning during stagger window");
  });
});

/* ------------------------------------------------------------------ */
/*  reactDone                                                         */
/* ------------------------------------------------------------------ */

describe("reactDone", () => {
  it("not done before REACT_TIME (non-staggered)", () => {
    assert.equal(reactDone(REACT_TIME - 0.001), false);
  });

  it("done at exactly REACT_TIME (non-staggered)", () => {
    assert.equal(reactDone(REACT_TIME), true);
  });

  it("done past REACT_TIME (non-staggered)", () => {
    assert.equal(reactDone(1.0), true);
  });

  it("not done at REACT_TIME when staggered", () => {
    assert.equal(reactDone(REACT_TIME, true), false);
  });

  it("done at REACT_STAGGER_TIME when staggered", () => {
    assert.equal(reactDone(REACT_STAGGER_TIME, true), true);
  });
});

/* ------------------------------------------------------------------ */
/*  Flinch (boss helper)                                              */
/* ------------------------------------------------------------------ */

describe("Flinch", () => {
  it("step returns null when no hit has been recorded", () => {
    const f = new Flinch();
    assert.equal(f.step(0.016, false), null);
  });

  it("hit then step returns a lean scaled by BOSS_REACT_SCALE", () => {
    const f = new Flinch();
    const foe = { x: 0, z: 0, yaw: 0 };
    f.hit(foe, { x: 0, z: 5 }, false); // front
    const r = f.step(0.05, false); // at envelope peak
    assert.ok(r !== null);
    const plain = reactOffset("front", 0.05, { heavy: false, staggered: false });
    assert.equal(r!.pitch, plain.pitch * BOSS_REACT_SCALE);
    assert.equal(r!.roll, plain.roll * BOSS_REACT_SCALE);
  });

  it("returns {0,0} on the frame the flinch finishes, then null", () => {
    const f = new Flinch();
    f.hit({ x: 0, z: 0, yaw: 0 }, { x: 0, z: 5 }, false);
    // Advance past REACT_TIME in one big step
    const r = f.step(REACT_TIME + 0.01, false);
    assert.deepEqual(r, { pitch: 0, roll: 0 });
    // Next step should be null (cleared)
    assert.equal(f.step(0.016, false), null);
  });

  it("clear cancels an active flinch", () => {
    const f = new Flinch();
    f.hit({ x: 0, z: 0, yaw: 0 }, { x: 0, z: 5 }, false);
    f.clear();
    assert.equal(f.step(0.016, false), null);
  });

  it("a new hit replaces the previous one", () => {
    const f = new Flinch();
    const foe = { x: 0, z: 0, yaw: 0 };
    f.hit(foe, { x: 0, z: 5 }, false); // front
    f.step(0.1, false); // advance partway
    f.hit(foe, { x: 0, z: -5 }, true); // back, heavy — replaces
    const r = f.step(0.05, false); // at peak of new flinch
    assert.ok(r !== null);
    // back hit → positive pitch
    assert.ok(r!.pitch > 0);
  });

  it("staggered flinch lasts longer than non-staggered", () => {
    const f = new Flinch();
    f.hit({ x: 0, z: 0, yaw: 0 }, { x: 0, z: 5 }, false);
    // At REACT_TIME + small delta, non-staggered would be done but staggered should not be
    const r = f.step(REACT_TIME + 0.05, true);
    // Not done yet for staggered — should still return a lean (not the terminal {0,0})
    assert.ok(r !== null);
    // The flinch is still active (pitch should be nonzero since envelope > 0)
    assert.ok(r!.pitch !== 0);
  });

  it("heavy flag is forwarded to reactOffset", () => {
    const foe = { x: 0, z: 0, yaw: 0 };
    const from = { x: 0, z: 5 }; // front

    const fLight = new Flinch();
    fLight.hit(foe, from, false);
    const rLight = fLight.step(0.05, false);

    const fHeavy = new Flinch();
    fHeavy.hit(foe, from, true);
    const rHeavy = fHeavy.step(0.05, false);

    assert.ok(rLight !== null && rHeavy !== null);
    assert.ok(Math.abs(rHeavy!.pitch) > Math.abs(rLight!.pitch));
  });
});
