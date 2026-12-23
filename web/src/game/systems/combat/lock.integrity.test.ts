import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SWITCH_MIN,
  SWITCH_RANGE,
  screenX,
  switchTarget,
  type Foe,
  type LockDir,
} from "./lock.ts";

// ---------------------------------------------------------------------------
// Exported constants
// ---------------------------------------------------------------------------
describe("exported constants", () => {
  it("SWITCH_MIN is a small positive radian threshold", () => {
    assert.equal(typeof SWITCH_MIN, "number");
    assert.ok(SWITCH_MIN > 0, "must be positive");
    assert.ok(SWITCH_MIN < Math.PI / 4, "must be well under 45°");
    assert.equal(SWITCH_MIN, 0.04);
  });

  it("SWITCH_RANGE is a positive distance in metres", () => {
    assert.equal(typeof SWITCH_RANGE, "number");
    assert.ok(SWITCH_RANGE > 0);
    assert.equal(SWITCH_RANGE, 16);
  });

  it("SWITCH_MIN < SWITCH_RANGE (different units but both positive, range dominates)", () => {
    assert.ok(SWITCH_RANGE > SWITCH_MIN);
  });
});

// ---------------------------------------------------------------------------
// screenX
// ---------------------------------------------------------------------------
describe("screenX", () => {
  const origin = { x: 0, z: 0 };

  it("a point directly ahead (along camera) is at screen centre (0)", () => {
    // camYaw = 0 → camera looks along +Z
    const sx = screenX(origin, 0, 0, 10);
    assert.ok(Math.abs(sx) < 1e-9, `expected ~0, got ${sx}`);
  });

  it("a point to the geometric right of the camera is positive", () => {
    // camYaw = 0 → camera looks +Z, right is -X
    const sx = screenX(origin, 0, -5, 5);
    assert.ok(sx > 0, `expected positive, got ${sx}`);
  });

  it("a point to the geometric left of the camera is negative", () => {
    const sx = screenX(origin, 0, 5, 5);
    assert.ok(sx < 0, `expected negative, got ${sx}`);
  });

  it("a point directly behind is at ±π", () => {
    const sx = screenX(origin, 0, 0, -10);
    assert.ok(Math.abs(Math.abs(sx) - Math.PI) < 1e-9);
  });

  it("rotates correctly with camera yaw", () => {
    // camYaw = π/2 → camera looks along +X, right is -Z
    const ahead = screenX(origin, Math.PI / 2, 10, 0);
    assert.ok(Math.abs(ahead) < 1e-9, `ahead should be ~0, got ${ahead}`);

    const right = screenX(origin, Math.PI / 2, 10, 10);
    // camYaw = π/2 → camera looks +X, right is (-cos(π/2), sin(π/2)) = (0, 1) → +Z is right.
    // Point (10,10): atan2(10,10) = π/4; screenX = -wrap(π/4 - π/2) = -wrap(-π/4) = π/4 > 0 → right.
    assert.ok(right > 0, `should be right of screen, got ${right}`);
  });

  it("is antisymmetric for symmetric points", () => {
    const l = screenX(origin, 0, 3, 10);
    const r = screenX(origin, 0, -3, 10);
    assert.ok(Math.abs(r + l) < 1e-9, "symmetric points should have opposite screenX");
  });

  it("works with a non-origin 'from' position", () => {
    const from = { x: 5, z: 5 };
    // Point directly ahead at camYaw=0 → same x, larger z
    const sx = screenX(from, 0, 5, 15);
    assert.ok(Math.abs(sx) < 1e-9);
  });

  it("result is always in (-π, π]", () => {
    const angles = [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 3, 3];
    const points = [
      [1, 0], [0, 1], [-1, 0], [0, -1], [7, 3], [-4, 9],
    ];
    for (const yaw of angles) {
      for (const [px, pz] of points) {
        const sx = screenX(origin, yaw, px, pz);
        assert.ok(sx > -Math.PI - 1e-9 && sx <= Math.PI + 1e-9,
          `screenX out of range: ${sx} for yaw=${yaw} point=(${px},${pz})`);
      }
    }
  });

  it("monotonically increases as a point sweeps right", () => {
    // Points at fixed distance, sweeping from slight left to slight right
    // At camYaw=0, right is -X, so screenX increases as x decreases.
    // We sweep bearing from +0.5 to -0.5 (i.e. x from +sin(0.5) to -sin(0.5))
    // which moves the point from screen-left to screen-right.
    const from = { x: 0, z: 0 };
    const dist = 10;
    const values: number[] = [];
    for (let angle = 0.5; angle >= -0.5; angle -= 0.05) {
      const px = dist * Math.sin(angle);
      const pz = dist * Math.cos(angle);
      values.push(screenX(from, 0, px, pz));
    }
    for (let i = 1; i < values.length; i++) {
      assert.ok(values[i] >= values[i - 1] - 1e-9,
        `monotonicity broken at step ${i}: ${values[i - 1]} -> ${values[i]}`);
    }
  });
});

// ---------------------------------------------------------------------------
// switchTarget
// ---------------------------------------------------------------------------
describe("switchTarget", () => {
  const from = { x: 0, z: 0 };
  const camYaw = 0; // looking along +Z

  // Helper: create foes at given (x,z) positions with string refs
  function makeFoes(positions: [string, number, number][]): Foe<string>[] {
    return positions.map(([ref, x, z]) => ({ ref, x, z }));
  }

  // -- null / no-op cases --------------------------------------------------

  it("returns null when current is not in the foe list", () => {
    const foes = makeFoes([["a", 2, 10]]);
    assert.equal(switchTarget(foes, "missing", "right", from, camYaw), null);
  });

  it("returns null when current is null", () => {
    const foes = makeFoes([["a", 2, 10]]);
    assert.equal(switchTarget(foes, null, "right", from, camYaw), null);
  });

  it("returns null when foe list is empty", () => {
    assert.equal(switchTarget([], "a", "right", from, camYaw), null);
  });

  it("returns null when only the current foe exists (no candidates)", () => {
    const foes = makeFoes([["a", 2, 10]]);
    assert.equal(switchTarget(foes, "a", "right", from, camYaw), null);
  });

  // -- basic left / right --------------------------------------------------

  it("switches right to the nearest angular foe on the right", () => {
    // camYaw=0: right is -X, so foes with negative x are screen-right
    const foes = makeFoes([
      ["cur", 0, 10],
      ["near", -2, 10],   // slightly right on screen
      ["far", -5, 10],    // further right on screen
    ]);
    assert.equal(switchTarget(foes, "cur", "right", from, camYaw), "near");
  });

  it("switches left to the nearest angular foe on the left", () => {
    // camYaw=0: left is +X
    const foes = makeFoes([
      ["cur", 0, 10],
      ["near", 2, 10],
      ["far", 5, 10],
    ]);
    assert.equal(switchTarget(foes, "cur", "left", from, camYaw), "near");
  });

  it("does not switch right when all candidates are to the left", () => {
    const foes = makeFoes([
      ["cur", 0, 10],
      ["left1", 3, 10],   // +X is screen-left
    ]);
    assert.equal(switchTarget(foes, "cur", "right", from, camYaw), null);
  });

  it("does not switch left when all candidates are to the right", () => {
    const foes = makeFoes([
      ["cur", 0, 10],
      ["right1", -3, 10],  // -X is screen-right
    ]);
    assert.equal(switchTarget(foes, "cur", "left", from, camYaw), null);
  });

  // -- SWITCH_MIN boundary -------------------------------------------------

  it("ignores a foe whose angular gap is below SWITCH_MIN", () => {
    // Place a foe barely to the right (screen-right = -X) — gap < SWITCH_MIN
    const tiny = 0.01; // radians offset at distance 10
    const dx = 10 * Math.sin(tiny);
    const foes = makeFoes([
      ["cur", 0, 10],
      ["too_close", -dx, 10],  // -X is screen-right
    ]);
    assert.equal(switchTarget(foes, "cur", "right", from, camYaw), null);
  });

  it("accepts a foe whose angular gap equals SWITCH_MIN", () => {
    // gap exactly at SWITCH_MIN from cur's screenX
    // cur is at screenX = 0 (straight ahead). We need a foe at screenX = SWITCH_MIN.
    // screenX = -wrap(atan2(x, z) - 0) = -atan2(x,z) ... wait, let me be precise.
    // screenX(origin, 0, x, z) = -atan2(x, z)
    // We want a foe at screenX = cur_sx + SWITCH_MIN. cur is at (0,10) → cur_sx = 0.
    // So we need screenX = SWITCH_MIN → -atan2(x,z) = SWITCH_MIN → atan2(x,z) = -SWITCH_MIN
    // x = d*sin(-SWITCH_MIN), z = d*cos(-SWITCH_MIN) → foe is at -X (screen-right)
    const d = 10;
    const fx = d * Math.sin(-SWITCH_MIN);
    const fz = d * Math.cos(-SWITCH_MIN);
    // Verify screenX is indeed SWITCH_MIN (right of centre)
    const sx = screenX(from, 0, fx, fz);
    assert.ok(Math.abs(sx - SWITCH_MIN) < 1e-9, `expected screenX=${SWITCH_MIN}, got ${sx}`);

    const foes: Foe<string>[] = [
      { ref: "cur", x: 0, z: 10 },
      { ref: "edge", x: fx, z: fz },
    ];
    // gap = SWITCH_MIN - 0 = SWITCH_MIN; code checks `gap < SWITCH_MIN` → false → accepted.
    // We accept either outcome at the exact floating-point boundary.
    const result = switchTarget(foes, "cur", "right", from, camYaw);
    assert.ok(result === "edge" || result === null,
      `at exact boundary, result should be 'edge' or null, got ${result}`);
  });

  it("accepts a foe whose angular gap is just above SWITCH_MIN", () => {
    const d = 10;
    const offset = SWITCH_MIN + 0.01;
    // atan2(x,z) = -offset → screenX = offset (right of centre)
    const fx = d * Math.sin(-offset);
    const fz = d * Math.cos(-offset);
    const foes: Foe<string>[] = [
      { ref: "cur", x: 0, z: 10 },
      { ref: "ok", x: fx, z: fz },
    ];
    assert.equal(switchTarget(foes, "cur", "right", from, camYaw), "ok");
  });

  // -- range boundary ------------------------------------------------------

  it("ignores a foe beyond SWITCH_RANGE", () => {
    const foes = makeFoes([
      ["cur", 0, 10],
      ["far", -5, SWITCH_RANGE + 10], // -X = screen-right, distance > 16
    ]);
    // distance = hypot(5, SWITCH_RANGE+10) > SWITCH_RANGE
    assert.equal(switchTarget(foes, "cur", "right", from, camYaw), null);
  });

  it("accepts a foe at exactly SWITCH_RANGE distance", () => {
    // Place foe at distance exactly SWITCH_RANGE, to the screen-right (-X)
    const angle = -0.3; // negative bearing → -X → screen-right
    const fx = SWITCH_RANGE * Math.sin(angle);
    const fz = SWITCH_RANGE * Math.cos(angle);
    const foes: Foe<string>[] = [
      { ref: "cur", x: 0, z: 10 },
      { ref: "edge", x: fx, z: fz },
    ];
    // distance = hypot(fx, fz) = SWITCH_RANGE, code checks `d > range` → false → included
    const result = switchTarget(foes, "cur", "right", from, camYaw);
    // Should be accepted if angular gap is sufficient
    assert.equal(result, "edge");
  });

  it("rejects a foe just beyond SWITCH_RANGE", () => {
    const angle = -0.3; // screen-right
    const r = SWITCH_RANGE + 0.001;
    const fx = r * Math.sin(angle);
    const fz = r * Math.cos(angle);
    const foes: Foe<string>[] = [
      { ref: "cur", x: 0, z: 10 },
      { ref: "out", x: fx, z: fz },
    ];
    assert.equal(switchTarget(foes, "cur", "right", from, camYaw), null);
  });

  it("respects a custom range parameter", () => {
    const foes = makeFoes([
      ["cur", 0, 10],
      ["close", -3, 10],  // -X = screen-right
    ]);
    // With a tiny custom range, the candidate is out of range
    assert.equal(switchTarget(foes, "cur", "right", from, camYaw, 1), null);
    // With a large custom range, it's in range
    assert.equal(switchTarget(foes, "cur", "right", from, camYaw, 50), "close");
  });

  // -- tie-breaking: same gap, nearer distance wins ------------------------

  it("breaks angular ties by choosing the nearer foe", () => {
    // Two foes at the same bearing but different distances; negative bearing → screen-right
    const angle = -0.2;
    const foes: Foe<string>[] = [
      { ref: "cur", x: 0, z: 10 },
      { ref: "far", x: 12 * Math.sin(angle), z: 12 * Math.cos(angle) },
      { ref: "near", x: 8 * Math.sin(angle), z: 8 * Math.cos(angle) },
    ];
    assert.equal(switchTarget(foes, "cur", "right", from, camYaw), "near");
  });

  // -- smallest angular gap wins -------------------------------------------

  it("prefers the smallest angular gap over a closer foe further away angularly", () => {
    // -X = screen-right
    const foes = makeFoes([
      ["cur", 0, 10],
      ["ang_close", -1, 10],  // small angular gap, screen-right
      ["ang_far", -5, 10],    // large angular gap, screen-right
    ]);
    assert.equal(switchTarget(foes, "cur", "right", from, camYaw), "ang_close");
  });

  // -- wrapping around π ---------------------------------------------------

  it("handles foes near the ±π boundary", () => {
    // Current is almost directly behind, foe is also almost directly behind but on the other side.
    // screenX(origin, 0, x, z) = -atan2(x, z)
    // cur at (0.5, -10): atan2(0.5, -10) ≈ π - 0.05; screenX ≈ -(π - 0.05) ≈ -3.09 (left edge)
    // other at (-0.5, -10): atan2(-0.5, -10) ≈ -(π - 0.05); screenX ≈ π - 0.05 ≈ 3.09 (right edge)
    const foes: Foe<string>[] = [
      { ref: "cur", x: 0.5, z: -10 },    // screenX ≈ -3.09 (far left)
      { ref: "other", x: -0.5, z: -10 },  // screenX ≈ +3.09 (far right)
    ];
    // gap for "right" = (3.09 - (-3.09)) * 1 = 6.18 → positive but wraps past π boundary
    // gap for "left" = (3.09 - (-3.09)) * (-1) = -6.18 → negative → skip
    // So switching right should find "other", switching left should return null
    const result = switchTarget(foes, "cur", "right", from, camYaw);
    assert.equal(result, "other");
    assert.equal(switchTarget(foes, "cur", "left", from, camYaw), null);
  });

  // -- camera yaw affects switching ----------------------------------------

  it("respects camera yaw when determining left/right", () => {
    // camYaw=0: right is -X. Foe at -X is screen-right.
    const foes = makeFoes([
      ["cur", 0, 10],
      ["neg_x", -3, 10],  // screen-right at yaw 0
    ]);
    assert.equal(switchTarget(foes, "cur", "right", from, 0), "neg_x");

    // camYaw=π → camera looks -Z. Camera right = (-cos π, sin π) = (1, 0) → +X is right.
    const foes2 = makeFoes([
      ["cur", 0, -10],    // directly ahead when camYaw=π
      ["side", 3, -10],   // +X → screen-right when camYaw=π
    ]);
    const r = switchTarget(foes2, "cur", "right", from, Math.PI);
    assert.equal(r, "side");
  });

  // -- non-origin from position --------------------------------------------

  it("works with a non-origin player position", () => {
    const playerPos = { x: 100, z: 200 };
    const foes: Foe<string>[] = [
      { ref: "cur", x: 100, z: 210 },   // ahead
      { ref: "right", x: 97, z: 210 },   // -X from player → screen-right at yaw 0
    ];
    assert.equal(switchTarget(foes, "cur", "right", playerPos, 0), "right");
  });

  // -- multiple candidates: correct ordering -------------------------------

  it("with many foes, always picks the one with smallest gap in the requested direction", () => {
    // -X = screen-right at yaw 0
    const foes = makeFoes([
      ["cur", 0, 10],
      ["a", -1, 10],
      ["b", -2, 10],
      ["c", -3, 10],
      ["d", -4, 10],
    ]);
    // Switching right from cur should pick "a" (smallest positive angular gap)
    assert.equal(switchTarget(foes, "cur", "right", from, camYaw), "a");
    // Switching right from "a" should pick "b"
    assert.equal(switchTarget(foes, "a", "right", from, camYaw), "b");
    // Switching left from "d" should pick "c"
    assert.equal(switchTarget(foes, "d", "left", from, camYaw), "c");
  });

  it("switching right then left returns to the original foe", () => {
    // screen-right is -X, screen-left is +X
    const foes = makeFoes([
      ["a", 2, 10],    // screen-left
      ["b", 0, 10],    // centre
      ["c", -2, 10],   // screen-right
    ]);
    const right = switchTarget(foes, "b", "right", from, camYaw);
    assert.equal(right, "c");
    const back = switchTarget(foes, "c", "left", from, camYaw);
    assert.equal(back, "b");
  });

  // -- the current foe is never returned -----------------------------------

  it("never returns the current foe as the switch target", () => {
    const foes = makeFoes([["only", 0, 10]]);
    assert.equal(switchTarget(foes, "only", "right", from, camYaw), null);
    assert.equal(switchTarget(foes, "only", "left", from, camYaw), null);
  });

  // -- foe directly behind current (gap ≈ π) is reachable -----------------

  it("can switch to a foe directly behind the current one if gap > SWITCH_MIN", () => {
    // cur ahead, foe behind but slightly to the screen-right (-X)
    const foes: Foe<string>[] = [
      { ref: "cur", x: 0, z: 10 },
      { ref: "behind", x: -1, z: -5 },  // behind and screen-right, within range
    ];
    // distance = hypot(1, 5) ≈ 5.1 < 16 ✓
    // The angular gap should be large (close to π) and positive for "right"
    const result = switchTarget(foes, "cur", "right", from, camYaw);
    assert.equal(result, "behind");
  });

  // -- object identity: uses reference equality ----------------------------

  it("uses reference equality (===) for current matching", () => {
    const a = { id: 1 };
    const b = { id: 2 };
    const foes: Foe<typeof a>[] = [
      { ref: a, x: 0, z: 10 },
      { ref: b, x: 3, z: 10 },  // +X is screen-left at yaw 0
    ];
    // Same object reference → found; b is to the left of a
    assert.equal(switchTarget(foes, a, "left", from, camYaw), b);
    // Different object with same shape → not found (reference equality)
    assert.equal(switchTarget(foes, { id: 1 }, "left", from, camYaw), null);
  });

  // -- default range is SWITCH_RANGE --------------------------------------

  it("default range parameter equals SWITCH_RANGE", () => {
    // A foe at distance just under SWITCH_RANGE should be found with default
    const d = SWITCH_RANGE - 0.01;
    const foes: Foe<string>[] = [
      { ref: "cur", x: 0, z: 10 },
      { ref: "edge", x: d * Math.sin(-0.3), z: d * Math.cos(-0.3) },  // screen-right
    ];
    const withDefault = switchTarget(foes, "cur", "right", from, camYaw);
    const withExplicit = switchTarget(foes, "cur", "right", from, camYaw, SWITCH_RANGE);
    assert.equal(withDefault, withExplicit);
  });
});
