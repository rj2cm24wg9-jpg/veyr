import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { wallDistanceField, vault } from './caveField.ts';

/* ------------------------------------------------------------------ */
/*  wallDistanceField                                                  */
/* ------------------------------------------------------------------ */
describe('wallDistanceField', () => {
  // --- basic shape & type ---

  it('returns a Float32Array of length nx * nz', () => {
    const f = wallDistanceField(5, 4, 1.0, () => true);
    assert.ok(f instanceof Float32Array);
    assert.equal(f.length, 20);
  });

  it('returns empty Float32Array for 0-sized grid', () => {
    const f = wallDistanceField(0, 0, 1.0, () => true);
    assert.equal(f.length, 0);
  });

  it('returns Float32Array of length 1 for 1×1 grid (inside)', () => {
    const f = wallDistanceField(1, 1, 1.0, () => true);
    assert.equal(f.length, 1);
    // Single inside cell: inD starts BIG, no neighbours to relax → inD = BIG
    // outD starts 0 (cell is inside so want=false → 0)
    // result = inD - step*0.5 = BIG - 0.5  (positive, inside)
    assert.ok(f[0] > 0);
  });

  it('returns Float32Array of length 1 for 1×1 grid (outside)', () => {
    const f = wallDistanceField(1, 1, 1.0, () => false);
    assert.equal(f.length, 1);
    // outD = BIG, inD = 0 → result = -(BIG - 0.5) (negative, outside)
    assert.ok(f[0] < 0);
  });

  // --- sign convention ---

  it('all-inside grid yields all positive values', () => {
    const f = wallDistanceField(3, 3, 1.0, () => true);
    for (let k = 0; k < f.length; k++) assert.ok(f[k] > 0, `index ${k}`);
  });

  it('all-outside grid yields all negative values', () => {
    const f = wallDistanceField(3, 3, 1.0, () => false);
    for (let k = 0; k < f.length; k++) assert.ok(f[k] < 0, `index ${k}`);
  });

  // --- determinism ---

  it('is deterministic across repeated calls', () => {
    const mask = (i: number, j: number) => (i + j) % 2 === 0;
    const a = wallDistanceField(6, 6, 1.0, mask);
    const b = wallDistanceField(6, 6, 1.0, mask);
    for (let k = 0; k < a.length; k++) assert.equal(a[k], b[k], `index ${k}`);
  });

  // --- step scaling ---

  it('scales distances linearly with step', () => {
    const mask = (i: number, j: number) => i >= 1 && i <= 3 && j >= 1 && j <= 3;
    const f1 = wallDistanceField(5, 5, 1.0, mask);
    const f2 = wallDistanceField(5, 5, 2.0, mask);
    // D1 and D2 both scale with step, and the -step*0.5 offset also scales,
    // so every value should scale by 2.
    for (let k = 0; k < f1.length; k++) {
      assert.ok(Math.abs(f2[k] - 2.0 * f1[k]) < 1e-3, `index ${k}: ${f2[k]} vs 2*${f1[k]}`);
    }
  });

  // --- boundary cells: inside cell adjacent to outside ---

  it('inside cell on the border has small positive distance (near half-step)', () => {
    // 5×5 grid, inside = center 3×3 block (i in [1,3], j in [1,3])
    const mask = (i: number, j: number) => i >= 1 && i <= 3 && j >= 1 && j <= 3;
    const step = 1.0;
    const f = wallDistanceField(5, 5, step, mask);
    // Cell (1,1) is inside, adjacent to outside cells → inD should be D1 = 1.0
    // result = 1.0 - 0.5 = 0.5
    const val = f[1 * 5 + 1];
    assert.ok(Math.abs(val - 0.5) < 1e-3, `got ${val}`);
  });

  it('outside cell on the border has small negative distance (near -half-step)', () => {
    const mask = (i: number, j: number) => i >= 1 && i <= 3 && j >= 1 && j <= 3;
    const step = 1.0;
    const f = wallDistanceField(5, 5, step, mask);
    // Cell (0,1) is outside, adjacent to inside cell (1,1) → outD = D1 = 1.0
    // result = -(1.0 - 0.5) = -0.5
    const val = f[1 * 5 + 0];
    assert.ok(Math.abs(val - (-0.5)) < 1e-3, `got ${val}`);
  });

  // --- center of a large inside region has the largest positive value ---

  it('center cell has the maximum distance in a symmetric inside block', () => {
    const mask = (i: number, j: number) => i >= 2 && i <= 8 && j >= 2 && j <= 8;
    const f = wallDistanceField(11, 11, 1.0, mask);
    const center = f[5 * 11 + 5];
    for (let k = 0; k < f.length; k++) {
      assert.ok(f[k] <= center + 1e-3, `index ${k}: ${f[k]} > center ${center}`);
    }
  });

  // --- monotonicity: distance increases toward center along a row ---

  it('distance increases monotonically from border toward center of inside region', () => {
    const mask = (i: number, j: number) => i >= 1 && i <= 9 && j >= 1 && j <= 9;
    const f = wallDistanceField(11, 11, 1.0, mask);
    // Row j=5 (middle), i from 1 to 5 should be non-decreasing
    for (let i = 2; i <= 5; i++) {
      const prev = f[5 * 11 + (i - 1)];
      const curr = f[5 * 11 + i];
      assert.ok(curr >= prev - 1e-3, `i=${i}: ${curr} < ${prev}`);
    }
  });

  // --- diagonal distance uses D2 = step * SQRT2 ---

  it('diagonal outside neighbour gets distance step*SQRT2', () => {
    // Single inside cell at (2,2) in a 5×5 grid
    const mask = (i: number, j: number) => i === 2 && j === 2;
    const step = 1.0;
    const f = wallDistanceField(5, 5, step, mask);
    // (3,3) is outside, diagonal from (2,2) → outD = D2 = SQRT2
    // result = -(SQRT2 - 0.5)
    const val = f[3 * 5 + 3];
    const expected = -(Math.SQRT2 - 0.5);
    assert.ok(Math.abs(val - expected) < 1e-3, `got ${val}, expected ${expected}`);
  });

  it('orthogonal outside neighbour gets distance step', () => {
    const mask = (i: number, j: number) => i === 2 && j === 2;
    const step = 1.0;
    const f = wallDistanceField(5, 5, step, mask);
    // (3,2) is outside, orthogonal → outD = D1 = 1.0, result = -(1.0 - 0.5) = -0.5
    const val = f[2 * 5 + 3];
    assert.ok(Math.abs(val - (-0.5)) < 1e-3, `got ${val}`);
  });

  // --- symmetry ---

  it('produces symmetric output for a symmetric mask', () => {
    const n = 7;
    const mask = (i: number, j: number) => i >= 2 && i <= 4 && j >= 2 && j <= 4;
    const f = wallDistanceField(n, n, 1.0, mask);
    // Horizontal symmetry around i=3
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < 3; i++) {
        const a = f[j * n + i];
        const b = f[j * n + (6 - i)];
        assert.ok(Math.abs(a - b) < 1e-3, `sym i: (${i},${j})=${a} vs (${6 - i},${j})=${b}`);
      }
    }
    // Vertical symmetry around j=3
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < n; i++) {
        const a = f[j * n + i];
        const b = f[(6 - j) * n + i];
        assert.ok(Math.abs(a - b) < 1e-3, `sym j: (${i},${j})=${a} vs (${i},${6 - j})=${b}`);
      }
    }
  });

  // --- exact value for the inside cell of a single-cell mask ---

  it('single inside cell is one step from the edge', () => {
    const f = wallDistanceField(3, 3, 1.0, (i, j) => i === 1 && j === 1);
    // chamfer relaxes the outside zeros into the centre: inD=step, result = step - step/2
    assert.equal(f[1 * 3 + 1], 0.5);
  });
});

/* ------------------------------------------------------------------ */
/*  vault                                                              */
/* ------------------------------------------------------------------ */
describe('vault', () => {
  // --- d = 0 (boundary between branches) ---

  it('returns exactly 1.7 at d=0 regardless of cap', () => {
    assert.equal(vault(0, 5), 1.7);
    assert.equal(vault(0, 100), 1.7);
    assert.equal(vault(0, 1.7), 1.7);
    assert.equal(vault(0, 0), 1.7);
  });

  // --- negative d branch: 1.7 + d * 1.55 ---

  it('returns 1.7 + d*1.55 for negative d', () => {
    const d = -0.5;
    const expected = 1.7 + d * 1.55; // 1.7 - 0.775 = 0.925
    assert.ok(Math.abs(vault(d, 10) - expected) < 1e-10);
  });

  it('negative branch is independent of cap', () => {
    const d = -1.0;
    assert.equal(vault(d, 0), vault(d, 100));
  });

  it('returns 0 at d = -1.7/1.55 (floor level)', () => {
    const d = -1.7 / 1.55;
    assert.ok(Math.abs(vault(d, 5)) < 1e-10);
  });

  it('returns negative value for very negative d', () => {
    assert.ok(vault(-5, 10) < 0);
  });

  it('negative branch is linear (midpoint check)', () => {
    const d1 = -0.2, d2 = -0.8;
    const mid = (d1 + d2) / 2;
    const expected = (vault(d1, 5) + vault(d2, 5)) / 2;
    assert.ok(Math.abs(vault(mid, 5) - expected) < 1e-10);
  });

  // --- positive d branch: 1.7 + (cap - 1.7) * (1 - exp(-d / max(0.6, cap*0.32))) ---

  it('positive branch approaches cap as d → ∞', () => {
    const cap = 8;
    const val = vault(1000, cap);
    assert.ok(Math.abs(val - cap) < 1e-3, `got ${val}`);
  });

  it('positive branch is always < cap when cap > 1.7', () => {
    const cap = 5;
    // For any finite d > 0, exp term > 0 so vault < cap
    assert.ok(vault(10, cap) < cap);
    assert.ok(vault(100, cap) <= cap); // float rounding reaches cap at large d
  });

  it('positive branch equals exact formula for a specific d and cap', () => {
    const d = 2.0, cap = 6.0;
    const denom = Math.max(0.6, cap * 0.32); // max(0.6, 1.92) = 1.92
    const expected = 1.7 + (cap - 1.7) * (1 - Math.exp(-d / denom));
    assert.ok(Math.abs(vault(d, cap) - expected) < 1e-10);
  });

  it('uses 0.6 floor for the denominator when cap*0.32 < 0.6', () => {
    // cap*0.32 < 0.6 → cap < 1.875
    const d = 1.0, cap = 1.0;
    const denom = 0.6; // max(0.6, 0.32) = 0.6
    const expected = 1.7 + (cap - 1.7) * (1 - Math.exp(-d / denom));
    assert.ok(Math.abs(vault(d, cap) - expected) < 1e-10);
  });

  it('uses cap*0.32 for the denominator when cap*0.32 >= 0.6', () => {
    // cap = 3 → cap*0.32 = 0.96 > 0.6
    const d = 1.5, cap = 3.0;
    const denom = cap * 0.32;
    const expected = 1.7 + (cap - 1.7) * (1 - Math.exp(-d / denom));
    assert.ok(Math.abs(vault(d, cap) - expected) < 1e-10);
  });

  // --- monotonicity in d for positive branch ---

  it('is monotonically increasing in d when cap > 1.7', () => {
    const cap = 5;
    let prev = vault(0, cap);
    for (let d = 0.1; d <= 10; d += 0.1) {
      const curr = vault(d, cap);
      assert.ok(curr >= prev - 1e-10, `d=${d}: ${curr} < ${prev}`);
      prev = curr;
    }
  });

  it('is monotonically decreasing in d when cap < 1.7', () => {
    const cap = 1.0;
    let prev = vault(0, cap);
    for (let d = 0.1; d <= 10; d += 0.1) {
      const curr = vault(d, cap);
      assert.ok(curr <= prev + 1e-10, `d=${d}: ${curr} > ${prev}`);
      prev = curr;
    }
  });

  // --- cap = 1.7: positive branch stays at 1.7 ---

  it('stays at 1.7 for all positive d when cap = 1.7', () => {
    assert.ok(Math.abs(vault(5, 1.7) - 1.7) < 1e-10);
    assert.ok(Math.abs(vault(0.01, 1.7) - 1.7) < 1e-10);
  });

  // --- continuity at d = 0 ---

  it('is continuous at d=0 (left and right limits match)', () => {
    const cap = 5;
    const eps = 1e-8;
    const left = vault(-eps, cap);
    const right = vault(eps, cap);
    assert.ok(Math.abs(left - 1.7) < 1e-5);
    assert.ok(Math.abs(right - 1.7) < 1e-5);
  });

  // --- determinism ---

  it('is deterministic', () => {
    assert.equal(vault(1.5, 4.0), vault(1.5, 4.0));
    assert.equal(vault(-0.3, 2.0), vault(-0.3, 2.0));
  });

  // --- cap = 0 ---

  it('handles cap = 0 in positive branch', () => {
    const d = 1.0, cap = 0;
    // denom = max(0.6, 0) = 0.6
    const expected = 1.7 + (0 - 1.7) * (1 - Math.exp(-d / 0.6));
    assert.ok(Math.abs(vault(d, cap) - expected) < 1e-10);
    // vault < 1.7 since cap < 1.7
    assert.ok(vault(d, cap) < 1.7);
  });

  // --- negative cap ---

  it('handles negative cap in positive branch', () => {
    const d = 2.0, cap = -3.0;
    // denom = max(0.6, -0.96) = 0.6
    const expected = 1.7 + (-3.0 - 1.7) * (1 - Math.exp(-d / 0.6));
    assert.ok(Math.abs(vault(d, cap) - expected) < 1e-10);
  });
});
