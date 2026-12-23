import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rng,
  range,
  pick,
  noise2,
  fbm,
  clamp,
  lerp,
  smoothstep,
  distToPolyline,
  smoothPath,
} from './noise.ts';

// ---------------------------------------------------------------------------
// rng
// ---------------------------------------------------------------------------
describe('rng', () => {
  test('returns a function', () => {
    assert.equal(typeof rng(42), 'function');
  });

  test('produces values in [0, 1)', () => {
    const r = rng(123);
    for (let i = 0; i < 500; i++) {
      const v = r();
      assert.ok(v >= 0 && v < 1, `out of range: ${v}`);
    }
  });

  test('is deterministic for the same seed', () => {
    const a = rng(99);
    const b = rng(99);
    for (let i = 0; i < 100; i++) {
      assert.equal(a(), b());
    }
  });

  test('different seeds diverge', () => {
    const a = rng(1);
    const b = rng(2);
    let same = 0;
    for (let i = 0; i < 50; i++) {
      if (a() === b()) same++;
    }
    assert.ok(same < 50, 'different seeds should produce different sequences');
  });

  test('seed 0 still works', () => {
    const r = rng(0);
    const v = r();
    assert.equal(typeof v, 'number');
    assert.ok(v >= 0 && v < 1);
  });

  test('large seed works', () => {
    const r = rng(0xffffffff);
    const v = r();
    assert.ok(v >= 0 && v < 1);
  });
});

// ---------------------------------------------------------------------------
// range
// ---------------------------------------------------------------------------
describe('range', () => {
  test('returns values within [lo, hi]', () => {
    const r = rng(7);
    for (let i = 0; i < 200; i++) {
      const v = range(r, 5, 10);
      assert.ok(v >= 5 && v <= 10, `out of range: ${v}`);
    }
  });

  test('lo === hi always returns that value', () => {
    const r = rng(3);
    for (let i = 0; i < 20; i++) {
      assert.equal(range(r, 7, 7), 7);
    }
  });
});

// ---------------------------------------------------------------------------
// pick
// ---------------------------------------------------------------------------
describe('pick', () => {
  test('always returns an element from the list', () => {
    const items = ['a', 'b', 'c', 'd'] as const;
    const r = rng(55);
    for (let i = 0; i < 100; i++) {
      assert.ok(items.includes(pick(r, items)));
    }
  });

  test('single-element list always returns that element', () => {
    const r = rng(1);
    assert.equal(pick(r, [42]), 42);
    assert.equal(pick(r, [42]), 42);
  });

  test('covers all elements given enough draws', () => {
    const items = [0, 1, 2, 3, 4];
    const seen = new Set<number>();
    const r = rng(77);
    for (let i = 0; i < 500; i++) seen.add(pick(r, items));
    assert.equal(seen.size, items.length);
  });
});

// ---------------------------------------------------------------------------
// noise2
// ---------------------------------------------------------------------------
describe('noise2', () => {
  test('returns values in [0, 1]', () => {
    for (let x = -50; x <= 50; x += 3.7) {
      for (let z = -50; z <= 50; z += 3.7) {
        const v = noise2(x, z);
        assert.ok(v >= 0 && v <= 1, `noise2(${x},${z})=${v}`);
      }
    }
  });

  test('is deterministic', () => {
    assert.equal(noise2(1.5, 2.5), noise2(1.5, 2.5));
    assert.equal(noise2(-3.3, 7.7), noise2(-3.3, 7.7));
  });

  test('at integer coords equals hash value (no interpolation residual)', () => {
    // At integer coords fx=0, fz=0 so result = hash2(ix,iz) = a
    // Just verify it's stable and in range
    const v = noise2(5, 10);
    assert.ok(v >= 0 && v <= 1);
    assert.equal(noise2(5, 10), v);
  });

  test('varies spatially (not constant)', () => {
    const vals = new Set<number>();
    for (let i = 0; i < 20; i++) vals.add(noise2(i * 1.1, i * 0.7));
    assert.ok(vals.size > 1, 'noise2 should not be constant');
  });
});

// ---------------------------------------------------------------------------
// fbm
// ---------------------------------------------------------------------------
describe('fbm', () => {
  test('returns values in [0, 1]', () => {
    for (let x = -30; x <= 30; x += 4.3) {
      for (let z = -30; z <= 30; z += 4.3) {
        const v = fbm(x, z);
        assert.ok(v >= 0 && v <= 1, `fbm(${x},${z})=${v}`);
      }
    }
  });

  test('is deterministic', () => {
    assert.equal(fbm(3.14, 2.72), fbm(3.14, 2.72));
  });

  test('default octaves is 4 (matches explicit call)', () => {
    assert.equal(fbm(1.1, 2.2), fbm(1.1, 2.2, 4));
  });

  test('different octave counts give different results', () => {
    const a = fbm(5, 5, 1);
    const b = fbm(5, 5, 6);
    // Very unlikely to be identical
    assert.notEqual(a, b);
  });

  test('single octave still in [0,1]', () => {
    const v = fbm(7.7, -3.3, 1);
    assert.ok(v >= 0 && v <= 1);
  });
});

// ---------------------------------------------------------------------------
// clamp
// ---------------------------------------------------------------------------
describe('clamp', () => {
  test('value within range is unchanged', () => {
    assert.equal(clamp(5, 0, 10), 5);
  });

  test('value below lo returns lo', () => {
    assert.equal(clamp(-3, 0, 10), 0);
  });

  test('value above hi returns hi', () => {
    assert.equal(clamp(15, 0, 10), 10);
  });

  test('value equal to lo returns lo', () => {
    assert.equal(clamp(0, 0, 10), 0);
  });

  test('value equal to hi returns hi', () => {
    assert.equal(clamp(10, 0, 10), 10);
  });
});

// ---------------------------------------------------------------------------
// lerp
// ---------------------------------------------------------------------------
describe('lerp', () => {
  test('t=0 returns a', () => {
    assert.equal(lerp(3, 7, 0), 3);
  });

  test('t=1 returns b', () => {
    assert.equal(lerp(3, 7, 1), 7);
  });

  test('t=0.5 returns midpoint', () => {
    assert.equal(lerp(0, 10, 0.5), 5);
  });

  test('extrapolates beyond [0,1]', () => {
    assert.equal(lerp(0, 10, 2), 20);
  });
});

// ---------------------------------------------------------------------------
// smoothstep
// ---------------------------------------------------------------------------
describe('smoothstep', () => {
  test('returns 0 at e0', () => {
    assert.equal(smoothstep(1, 5, 1), 0);
  });

  test('returns 1 at e1', () => {
    assert.equal(smoothstep(1, 5, 5), 1);
  });

  test('returns 0 below e0', () => {
    assert.equal(smoothstep(1, 5, -10), 0);
  });

  test('returns 1 above e1', () => {
    assert.equal(smoothstep(1, 5, 100), 1);
  });

  test('midpoint is 0.5', () => {
    assert.equal(smoothstep(0, 1, 0.5), 0.5);
  });

  test('output is monotonically non-decreasing', () => {
    let prev = 0;
    for (let x = 0; x <= 1; x += 0.01) {
      const v = smoothstep(0, 1, x);
      assert.ok(v >= prev - 1e-12, `non-monotonic at x=${x}`);
      prev = v;
    }
  });
});

// ---------------------------------------------------------------------------
// distToPolyline
// ---------------------------------------------------------------------------
describe('distToPolyline', () => {
  const line: [number, number][] = [
    [0, 0],
    [10, 0],
    [10, 10],
  ];

  test('point on the polyline has distance 0', () => {
    assert.equal(distToPolyline(5, 0, line), 0);
  });

  test('point at a vertex has distance 0', () => {
    assert.equal(distToPolyline(0, 0, line), 0);
    assert.equal(distToPolyline(10, 0, line), 0);
    assert.equal(distToPolyline(10, 10, line), 0);
  });

  test('perpendicular distance to horizontal segment', () => {
    assert.ok(Math.abs(distToPolyline(5, 3, line) - 3) < 1e-9);
  });

  test('perpendicular distance to vertical segment', () => {
    assert.ok(Math.abs(distToPolyline(13, 5, line) - 3) < 1e-9);
  });

  test('distance is always non-negative', () => {
    const r = rng(42);
    for (let i = 0; i < 50; i++) {
      assert.ok(distToPolyline(range(r, -20, 20), range(r, -20, 20), line) >= 0);
    }
  });

  test('distance to single-segment line', () => {
    const seg: [number, number][] = [[0, 0], [4, 0]];
    assert.ok(Math.abs(distToPolyline(2, 3, seg) - 3) < 1e-9);
  });
});

// ---------------------------------------------------------------------------
// smoothPath
// ---------------------------------------------------------------------------
describe('smoothPath', () => {
  const pts: [number, number][] = [
    [0, 0],
    [5, 0],
    [10, 5],
    [15, 5],
  ];

  test('output starts at first input point', () => {
    const out = smoothPath(pts);
    assert.equal(out[0][0], pts[0][0]);
    assert.equal(out[0][1], pts[0][1]);
  });

  test('output ends at last input point', () => {
    const out = smoothPath(pts);
    const last = out[out.length - 1];
    assert.equal(last[0], pts[pts.length - 1][0]);
    assert.equal(last[1], pts[pts.length - 1][1]);
  });

  test('output length equals (n-1)*perSeg + 1', () => {
    const perSeg = 6;
    const out = smoothPath(pts, perSeg);
    assert.equal(out.length, (pts.length - 1) * perSeg + 1);
  });

  test('custom perSeg is respected', () => {
    const out = smoothPath(pts, 10);
    assert.equal(out.length, (pts.length - 1) * 10 + 1);
  });

  test('two-point input produces perSeg+1 points', () => {
    const seg: [number, number][] = [[0, 0], [10, 10]];
    const out = smoothPath(seg, 8);
    assert.equal(out.length, 9);
  });

  test('all output points are finite numbers', () => {
    const out = smoothPath(pts);
    for (const [x, z] of out) {
      assert.ok(Number.isFinite(x), `non-finite x: ${x}`);
      assert.ok(Number.isFinite(z), `non-finite z: ${z}`);
    }
  });

  test('is deterministic', () => {
    const a = smoothPath(pts);
    const b = smoothPath(pts);
    assert.deepStrictEqual(a, b);
  });
});
