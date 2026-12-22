/**
 * Integrity tests for FootstepDriver and surfaceFromHint.
 *
 * Pins ACTUAL behaviour read from the source code.  Where the header comment
 * says "walk ≈ 0.8 m, sprint ≈ 1.25 m" those are the defaults in DEF, so
 * they match.  Where the header says "landing after ≥ 0.25 s airborne" the
 * code uses `>=` — pinned below.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  surfaceFromHint,
  FootstepDriver,
  type FootstepInput,
  type FootstepOptions,
} from './footsteps.ts';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface PlayCall {
  key: string;
  opts: Record<string, unknown>;
}

function fakeSfx() {
  const calls: PlayCall[] = [];
  return {
    calls,
    play(key: string, opts: Record<string, unknown> = {}) {
      calls.push({ key, opts });
    },
    reset() {
      calls.length = 0;
    },
  };
}

type FakeSfx = ReturnType<typeof fakeSfx>;

function vec3(x: number, y: number, z: number) {
  return { x, y, z };
}

/** Build a FootstepDriver with a controllable clock. */
function makeDriver(sfx: FakeSfx, overrides: FootstepOptions = {}) {
  let clock = 0;
  const now = () => clock;
  const driver = new FootstepDriver(sfx as unknown as ConstructorParameters<typeof FootstepDriver>[0], { now, ...overrides });
  return { driver, sfx, setClock(t: number) { clock = t; } };
}

// ---------------------------------------------------------------------------
// surfaceFromHint
// ---------------------------------------------------------------------------

describe('surfaceFromHint', () => {
  it('returns "dirt" for undefined', () => {
    assert.equal(surfaceFromHint(undefined), 'dirt');
  });

  it('returns "dirt" for null', () => {
    assert.equal(surfaceFromHint(null), 'dirt');
  });

  it('returns "dirt" for empty string', () => {
    assert.equal(surfaceFromHint(''), 'dirt');
  });

  it('returns "dirt" for an unrecognised string', () => {
    assert.equal(surfaceFromHint('alien_metal'), 'dirt');
  });

  it('maps water-family words to "water"', () => {
    for (const w of ['water', 'shallow', 'river', 'stream', 'puddle', 'swamp']) {
      assert.equal(surfaceFromHint(w), 'water', `expected "water" for "${w}"`);
    }
  });

  it('maps snow-family words to "snow"', () => {
    for (const w of ['snow', 'ice', 'frost']) {
      assert.equal(surfaceFromHint(w), 'snow', `expected "snow" for "${w}"`);
    }
  });

  it('maps sand-family words to "sand"', () => {
    for (const w of ['sand', 'beach', 'desert', 'dune']) {
      assert.equal(surfaceFromHint(w), 'sand', `expected "sand" for "${w}"`);
    }
  });

  it('maps wood-family words to "wood"', () => {
    for (const w of ['wood', 'plank', 'bridge', 'deck', 'floorboard', 'timber', 'boat']) {
      assert.equal(surfaceFromHint(w), 'wood', `expected "wood" for "${w}"`);
    }
  });

  it('maps stone-family words to "stone"', () => {
    for (const w of ['stone', 'rock', 'cobble', 'cave', 'castle', 'brick', 'mountain', 'cliff', 'ruin', 'tile']) {
      assert.equal(surfaceFromHint(w), 'stone', `expected "stone" for "${w}"`);
    }
  });

  it('maps grass-family words to "grass"', () => {
    for (const w of ['grass', 'meadow', 'forest', 'field', 'moss', 'leaf', 'leaves', 'lawn']) {
      assert.equal(surfaceFromHint(w), 'grass', `expected "grass" for "${w}"`);
    }
  });

  it('maps dirt-family words to "dirt"', () => {
    for (const w of ['dirt', 'mud', 'path', 'soil', 'road', 'earth', 'gravel', 'farm']) {
      assert.equal(surfaceFromHint(w), 'dirt', `expected "dirt" for "${w}"`);
    }
  });

  it('is case-insensitive', () => {
    assert.equal(surfaceFromHint('WATER'), 'water');
    assert.equal(surfaceFromHint('Snow'), 'snow');
    assert.equal(surfaceFromHint('GRASS'), 'grass');
  });

  it('matches substrings (e.g. "shallow_river")', () => {
    assert.equal(surfaceFromHint('shallow_river'), 'water');
  });

  it('first matching surface wins (water before snow, etc.)', () => {
    // "ice_water" contains both water and ice — water regex is checked first
    assert.equal(surfaceFromHint('ice_water'), 'water');
  });
});

// ---------------------------------------------------------------------------
// FootstepDriver — construction & strideAt
// ---------------------------------------------------------------------------

describe('FootstepDriver', () => {
  let sfx: FakeSfx;

  beforeEach(() => {
    sfx = fakeSfx();
  });

  describe('strideAt', () => {
    it('returns walkStride at walkSpeed', () => {
      const { driver } = makeDriver(sfx);
      assert.equal(driver.strideAt(1.6), 0.8);
    });

    it('returns runStride at runSpeed', () => {
      const { driver } = makeDriver(sfx);
      assert.equal(driver.strideAt(5.5), 1.25);
    });

    it('returns walkStride below walkSpeed (clamped)', () => {
      const { driver } = makeDriver(sfx);
      assert.equal(driver.strideAt(0), 0.8);
    });

    it('returns runStride above runSpeed (clamped)', () => {
      const { driver } = makeDriver(sfx);
      assert.equal(driver.strideAt(100), 1.25);
    });

    it('interpolates linearly at midpoint', () => {
      const { driver } = makeDriver(sfx);
      const mid = (1.6 + 5.5) / 2;
      const expected = 0.8 + (1.25 - 0.8) * 0.5;
      assert.ok(Math.abs(driver.strideAt(mid) - expected) < 1e-9);
    });

    it('respects custom walkStride / runStride', () => {
      const { driver } = makeDriver(sfx, { walkStride: 1, runStride: 2, walkSpeed: 1, runSpeed: 3 });
      assert.equal(driver.strideAt(1), 1);
      assert.equal(driver.strideAt(3), 2);
      assert.equal(driver.strideAt(2), 1.5);
    });
  });

  // -------------------------------------------------------------------------
  // Basic stepping by distance
  // -------------------------------------------------------------------------

  describe('stepping by distance', () => {
    it('first update registers position but plays nothing', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 0);
    });

    it('fires a footstep after travelling >= walkStride (0.8 m)', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'grass' });
      // Move 0.85 m in +x at walkSpeed (1.6 m/s) → dt = 0.85/1.6 ≈ 0.53 s
      setClock(0.85 / 1.6);
      driver.update('p1', { position: vec3(0.85, 0, 0), grounded: true, surface: 'grass' });
      assert.equal(sfx.calls.length, 1);
      assert.equal(sfx.calls[0].key, 'footstep.grass');
    });

    it('does NOT fire a footstep before reaching stride distance', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Move only 0.5 m at walkSpeed
      setClock(0.5 / 1.6);
      driver.update('p1', { position: vec3(0.5, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 0);
    });

    it('accumulates distance across multiple small updates', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'stone' });
      // 4 steps of 0.25 m each at walkSpeed
      for (let i = 1; i <= 4; i++) {
        setClock(i * 0.25 / 1.6);
        driver.update('p1', { position: vec3(i * 0.25, 0, 0), grounded: true, surface: 'stone' });
      }
      // total = 1.0 m > 0.8 stride → exactly 1 footstep
      assert.equal(sfx.calls.length, 1);
      assert.equal(sfx.calls[0].key, 'footstep.stone');
    });

    it('uses horizontal distance only (ignores Y)', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Move 10 m purely in Y — no horizontal distance
      setClock(1);
      driver.update('p1', { position: vec3(0, 10, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 0);
    });

    it('fires multiple footsteps over a long walk', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Walk 2.5 m at walkSpeed → should fire floor(2.5/0.8) = 3 steps
      // But code subtracts stride once per update, so we need multiple updates.
      // Move in 0.1 m increments at walkSpeed.
      for (let i = 1; i <= 25; i++) {
        setClock(i * 0.1 / 1.6);
        driver.update('p1', { position: vec3(i * 0.1, 0, 0), grounded: true, surface: 'dirt' });
      }
      // 2.5 / 0.8 = 3.125 → 3 footsteps
      assert.equal(sfx.calls.length, 3);
    });
  });

  // -------------------------------------------------------------------------
  // Alternate-foot pitch
  // -------------------------------------------------------------------------

  describe('alternate-foot pitch', () => {
    it('alternates pitch between +0.25 and -0.25', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Fire two footsteps
      for (let i = 1; i <= 20; i++) {
        setClock(i * 0.1 / 1.6);
        driver.update('p1', { position: vec3(i * 0.1, 0, 0), grounded: true, surface: 'dirt' });
      }
      assert.ok(sfx.calls.length >= 2);
      // stepIndex starts at 0, incremented before play → first step is index 1
      // Code: s.stepIndex++ then s.stepIndex % 2 === 0 ? 0.25 : -0.25
      // step 1 → 1%2=1 → -0.25; step 2 → 2%2=0 → 0.25
      assert.equal(sfx.calls[0].opts.pitch, -0.25);
      assert.equal(sfx.calls[1].opts.pitch, 0.25);
    });
  });

  // -------------------------------------------------------------------------
  // Volume scaling with speed
  // -------------------------------------------------------------------------

  describe('volume scaling', () => {
    it('volume at walkSpeed is 0.7 (run factor 0)', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Move exactly 0.8 m in exactly 0.5 s → speed = 1.6 m/s = walkSpeed
      setClock(0.5);
      driver.update('p1', { position: vec3(0.8, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 1);
      assert.ok(Math.abs((sfx.calls[0].opts.volume as number) - 0.7) < 1e-9);
    });

    it('volume at runSpeed is 1.15 (0.7 + 0.45*1)', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Move 1.25 m (runStride) in time that gives speed = 5.5 m/s
      const dt = 1.25 / 5.5;
      setClock(dt);
      driver.update('p1', { position: vec3(1.25, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 1);
      assert.ok(Math.abs((sfx.calls[0].opts.volume as number) - 1.15) < 1e-6);
    });
  });

  // -------------------------------------------------------------------------
  // Loudness multiplier
  // -------------------------------------------------------------------------

  describe('loudness', () => {
    it('loudness defaults to 1', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      setClock(0.5);
      driver.update('p1', { position: vec3(0.8, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 1);
      // volume = 1 * 0.7 = 0.7
      assert.ok(Math.abs((sfx.calls[0].opts.volume as number) - 0.7) < 1e-9);
    });

    it('loudness scales footstep volume', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt', loudness: 0.4 });
      setClock(0.5);
      driver.update('p1', { position: vec3(0.8, 0, 0), grounded: true, surface: 'dirt', loudness: 0.4 });
      assert.equal(sfx.calls.length, 1);
      // volume = 0.4 * 0.7 = 0.28
      assert.ok(Math.abs((sfx.calls[0].opts.volume as number) - 0.28) < 1e-9);
    });

    it('loudness scales landing volume', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt', loudness: 0.5 });
      // Go airborne
      setClock(0.1);
      driver.update('p1', { position: vec3(0, 1, 0), grounded: false, surface: 'dirt', loudness: 0.5 });
      // Land after 0.3 s airborne (>= 0.25)
      setClock(0.4);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt', loudness: 0.5 });
      assert.equal(sfx.calls.length, 1);
      assert.match(sfx.calls[0].key, /^land\./);
      // volume = 0.5 * min(1.2, 0.7 + 0.3*0.5) = 0.5 * 0.85 = 0.425
      assert.ok(Math.abs((sfx.calls[0].opts.volume as number) - 0.425) < 1e-9);
    });
  });

  // -------------------------------------------------------------------------
  // Airborne → no footsteps
  // -------------------------------------------------------------------------

  describe('airborne', () => {
    it('does not fire footsteps while airborne', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Move 2 m while airborne
      setClock(1);
      driver.update('p1', { position: vec3(2, 5, 0), grounded: false, surface: 'dirt' });
      assert.equal(sfx.calls.length, 0);
    });
  });

  // -------------------------------------------------------------------------
  // Landing
  // -------------------------------------------------------------------------

  describe('landing', () => {
    it('plays land.<surface> after >= minAirTimeForLand (0.25 s)', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'grass' });
      setClock(0.1);
      driver.update('p1', { position: vec3(0, 2, 0), grounded: false, surface: 'grass' });
      // Land just over 0.25 s airborne (0.35-0.1 is 0.24999... in float)
      setClock(0.36);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'grass' });
      assert.equal(sfx.calls.length, 1);
      assert.equal(sfx.calls[0].key, 'land.grass');
    });

    it('does NOT play land if airborne < minAirTimeForLand', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      setClock(0.1);
      driver.update('p1', { position: vec3(0, 1, 0), grounded: false, surface: 'dirt' });
      // Land after only 0.1 s airborne
      setClock(0.2);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 0);
    });

    it('landing resets travelled distance', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Walk 0.5 m
      setClock(0.5 / 1.6);
      driver.update('p1', { position: vec3(0.5, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 0);
      // Go airborne
      setClock(1);
      driver.update('p1', { position: vec3(0.5, 3, 0), grounded: false, surface: 'dirt' });
      // Land after 0.3 s
      setClock(1.3);
      driver.update('p1', { position: vec3(0.5, 0, 0), grounded: true, surface: 'dirt' });
      sfx.reset(); // clear the land sound
      // Now walk 0.5 m again — should NOT fire because travelled was reset
      setClock(1.3 + 0.5 / 1.6);
      driver.update('p1', { position: vec3(1.0, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 0);
    });

    it('land volume scales with air time: min(1.2, 0.7 + air*0.5)', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      setClock(0.1);
      driver.update('p1', { position: vec3(0, 5, 0), grounded: false, surface: 'dirt' });
      // 2 s airborne → volume = min(1.2, 0.7 + 2*0.5) = min(1.2, 1.7) = 1.2
      setClock(2.1);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 1);
      assert.ok(Math.abs((sfx.calls[0].opts.volume as number) - 1.2) < 1e-9);
    });
  });

  // -------------------------------------------------------------------------
  // Teleport reset
  // -------------------------------------------------------------------------

  describe('teleport reset', () => {
    it('resets travelled when horizontal jump > teleportDistance (4 m)', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Teleport 10 m
      setClock(0.016);
      driver.update('p1', { position: vec3(10, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 0); // no burst of steps
      // Now walk 0.5 m — should not fire (travelled was reset to 0)
      setClock(0.016 + 0.5 / 1.6);
      driver.update('p1', { position: vec3(10.5, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 0);
    });

    it('does NOT reset at exactly teleportDistance (boundary: > not >=)', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Move exactly 4.0 m — not a teleport per code (horiz > 4, not >=)
      setClock(4.0 / 5.5);
      driver.update('p1', { position: vec3(4.0, 0, 0), grounded: true, surface: 'dirt' });
      // Should have fired footsteps (not reset)
      assert.ok(sfx.calls.length > 0);
    });

    it('teleport returns early — no land or footstep even if grounded', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Go airborne
      setClock(0.1);
      driver.update('p1', { position: vec3(0, 5, 0), grounded: false, surface: 'dirt' });
      // Teleport while landing after long air time
      setClock(1.0);
      driver.update('p1', { position: vec3(50, 0, 0), grounded: true, surface: 'dirt' });
      // Code checks teleport BEFORE land/footstep logic, so nothing plays
      assert.equal(sfx.calls.length, 0);
    });
  });

  // -------------------------------------------------------------------------
  // forget / trackedCount
  // -------------------------------------------------------------------------

  describe('forget & trackedCount', () => {
    it('trackedCount starts at 0', () => {
      const { driver } = makeDriver(sfx);
      assert.equal(driver.trackedCount(), 0);
    });

    it('trackedCount increments per unique id', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('a', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      driver.update('b', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(driver.trackedCount(), 2);
    });

    it('forget removes a tracked id', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('a', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      driver.forget('a');
      assert.equal(driver.trackedCount(), 0);
    });

    it('forget is safe for unknown ids', () => {
      const { driver } = makeDriver(sfx);
      driver.forget('nonexistent'); // should not throw
      assert.equal(driver.trackedCount(), 0);
    });

    it('after forget, next update re-initialises (no stale state)', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Accumulate 0.5 m
      setClock(0.5 / 1.6);
      driver.update('p1', { position: vec3(0.5, 0, 0), grounded: true, surface: 'dirt' });
      driver.forget('p1');
      // Re-register at new position
      setClock(1);
      driver.update('p1', { position: vec3(0.5, 0, 0), grounded: true, surface: 'dirt' });
      // Walk 0.5 m — should NOT fire because travelled was reset on re-init
      setClock(1 + 0.5 / 1.6);
      driver.update('p1', { position: vec3(1.0, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 0);
    });
  });

  // -------------------------------------------------------------------------
  // Multiple characters
  // -------------------------------------------------------------------------

  describe('multiple characters', () => {
    it('tracks characters independently', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('a', { position: vec3(0, 0, 0), grounded: true, surface: 'grass' });
      driver.update('b', { position: vec3(0, 0, 0), grounded: true, surface: 'stone' });
      // Move 'a' past stride, 'b' stays still
      setClock(0.5);
      driver.update('a', { position: vec3(0.85, 0, 0), grounded: true, surface: 'grass' });
      driver.update('b', { position: vec3(0, 0, 0), grounded: true, surface: 'stone' });
      assert.equal(sfx.calls.length, 1);
      assert.equal(sfx.calls[0].key, 'footstep.grass');
      assert.equal(sfx.calls[0].opts.sourceId, 'a');
    });
  });

  // -------------------------------------------------------------------------
  // Surface passed through to sfx key
  // -------------------------------------------------------------------------

  describe('surface in sfx key', () => {
    it('footstep key includes the surface', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'snow' });
      setClock(0.5);
      driver.update('p1', { position: vec3(0.85, 0, 0), grounded: true, surface: 'snow' });
      assert.equal(sfx.calls[0].key, 'footstep.snow');
    });

    it('land key includes the surface', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'wood' });
      setClock(0.1);
      driver.update('p1', { position: vec3(0, 2, 0), grounded: false, surface: 'wood' });
      setClock(0.4);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'wood' });
      assert.equal(sfx.calls[0].key, 'land.wood');
    });
  });

  // -------------------------------------------------------------------------
  // Position passed through to sfx
  // -------------------------------------------------------------------------

  describe('position in sfx opts', () => {
    it('footstep play call includes current position', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      setClock(0.5);
      const pos = vec3(0.85, 1, 2);
      driver.update('p1', { position: pos, grounded: true, surface: 'dirt' });
      assert.deepEqual(sfx.calls[0].opts.pos, pos);
    });
  });

  // -------------------------------------------------------------------------
  // Backlog prevention
  // -------------------------------------------------------------------------

  describe('backlog prevention', () => {
    it('never fires more than one footstep per update call', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Move 3.5 m in one frame (below teleport threshold of 4)
      // At walkSpeed this would be many strides, but code only fires once
      setClock(3.5 / 3.0);
      driver.update('p1', { position: vec3(3.5, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 1);
    });

    it('resets travelled to 0 when remainder exceeds stride (backlog guard)', () => {
      const { driver, setClock } = makeDriver(sfx);
      setClock(0);
      driver.update('p1', { position: vec3(0, 0, 0), grounded: true, surface: 'dirt' });
      // Move 3.0 m in one frame — remainder after subtracting stride would be
      // large. Code: if (s.travelled > stride) s.travelled = 0
      setClock(3.0 / 3.0);
      driver.update('p1', { position: vec3(3.0, 0, 0), grounded: true, surface: 'dirt' });
      sfx.reset();
      // Now walk another 0.85 m — should fire because travelled was reset to 0
      setClock(3.0 / 3.0 + 0.85 / 1.6);
      driver.update('p1', { position: vec3(3.85, 0, 0), grounded: true, surface: 'dirt' });
      assert.equal(sfx.calls.length, 1);
    });
  });
});
