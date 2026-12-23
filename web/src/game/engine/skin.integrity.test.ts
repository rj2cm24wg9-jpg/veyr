// Integrity tests for web/src/game/engine/skin.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Matrix4, BufferGeometry, BufferAttribute } from "three";
import { foldBind, usedBones } from "./skin.ts";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

/** Build a Matrix4 from a flat 16-element column-major array. */
function mat4(elements: number[]): Matrix4 {
  const m = new Matrix4();
  m.fromArray(elements);
  return m;
}

/** Identity matrix elements (column-major). */
const I16 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Build a simple geometry with skinIndex + skinWeight attributes. */
function skinnedGeometry(
  indices: number[][],
  weights: number[][],
): BufferGeometry {
  const geo = new BufferGeometry();
  const count = indices.length;
  const itemSize = indices[0]?.length ?? 4;
  const idxFlat = new Float32Array(count * itemSize);
  const wgtFlat = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < itemSize; j++) {
      idxFlat[i * itemSize + j] = indices[i][j];
      wgtFlat[i * itemSize + j] = weights[i][j];
    }
  }
  geo.setAttribute("skinIndex", new BufferAttribute(idxFlat, itemSize));
  geo.setAttribute("skinWeight", new BufferAttribute(wgtFlat, itemSize));
  return geo;
}

// ===========================================================================
// foldBind
// ===========================================================================

describe("foldBind", () => {
  it("returns null when shared and part arrays have different lengths", () => {
    const a = [new Matrix4()];
    const b = [new Matrix4(), new Matrix4()];
    assert.equal(foldBind(a, b, new Matrix4(), [0]), null);
  });

  it("returns null when both arrays are empty but used contains an index", () => {
    assert.equal(foldBind([], [], new Matrix4(), [0]), null);
  });

  it("returns null for used set that is empty (no iterations → folded stays null)", () => {
    const a = [new Matrix4()];
    const b = [new Matrix4()];
    assert.equal(foldBind(a, b, new Matrix4(), []), null);
  });

  it("returns a Matrix4 for a single used bone with identity matrices", () => {
    const id = new Matrix4(); // identity
    const result = foldBind([id], [id], id, [0]);
    assert.notEqual(result, null);
    // shared⁻¹ * part * bind = I⁻¹ * I * I = I
    for (let j = 0; j < 16; j++) {
      assert.equal(result!.elements[j], I16[j]);
    }
  });

  it("correctly computes shared⁻¹ · part · bind for a single bone", () => {
    const shared0 = new Matrix4().makeScale(2, 2, 2);
    const part0 = new Matrix4().makeScale(6, 6, 6);
    const bind = new Matrix4().makeScale(0.5, 0.5, 0.5);
    // expected: (2I)⁻¹ · (6I) · (0.5I) = 0.5 · 6 · 0.5 = 1.5 on diagonal
    const result = foldBind([shared0], [part0], bind, [0]);
    assert.notEqual(result, null);
    // diagonal should be 1.5
    assert.ok(Math.abs(result!.elements[0] - 1.5) < 1e-10);
    assert.ok(Math.abs(result!.elements[5] - 1.5) < 1e-10);
    assert.ok(Math.abs(result!.elements[10] - 1.5) < 1e-10);
    assert.ok(Math.abs(result!.elements[15] - 1) < 1e-10);
  });

  it("returns the matrix when multiple used bones yield the same result", () => {
    const s = new Matrix4().makeScale(2, 2, 2);
    const p = new Matrix4().makeScale(4, 4, 4);
    const bind = new Matrix4(); // identity
    // each bone: (2I)⁻¹ · (4I) · I = 2I
    const result = foldBind([s, s], [p, p], bind, [0, 1]);
    assert.notEqual(result, null);
    assert.ok(Math.abs(result!.elements[0] - 2) < 1e-10);
  });

  it("returns null when multiple used bones yield different results", () => {
    const s0 = new Matrix4().makeScale(2, 2, 2);
    const s1 = new Matrix4().makeScale(3, 3, 3);
    const p = new Matrix4().makeScale(4, 4, 4);
    const bind = new Matrix4();
    // bone 0: 0.5·4·1 = 2, bone 1: (1/3)·4·1 ≈ 1.333 → mismatch
    const result = foldBind([s0, s1], [p, p], bind, [0, 1]);
    assert.equal(result, null);
  });

  it("returns null for an out-of-range positive index", () => {
    const a = [new Matrix4()];
    assert.equal(foldBind(a, a, new Matrix4(), [5]), null);
  });

  it("returns null for a negative index", () => {
    const a = [new Matrix4(), new Matrix4()];
    assert.equal(foldBind(a, a, new Matrix4(), [-1]), null);
  });

  it("returns null for a non-integer index", () => {
    const a = [new Matrix4(), new Matrix4()];
    assert.equal(foldBind(a, a, new Matrix4(), [0.5]), null);
  });

  it("returns null when a matrix element is NaN", () => {
    const good = new Matrix4();
    const bad = mat4(I16.slice());
    bad.elements[0] = NaN;
    // shared⁻¹ will propagate NaN → isFinite check triggers
    const result = foldBind([good, good], [good, bad], new Matrix4(), [0, 1]);
    assert.equal(result, null);
  });

  it("returns null when a matrix element is Infinity", () => {
    const good = new Matrix4();
    const bad = mat4(I16.slice());
    bad.elements[0] = Infinity;
    const result = foldBind([good, good], [good, bad], new Matrix4(), [0, 1]);
    assert.equal(result, null);
  });

  it("respects a custom tolerance parameter", () => {
    const s = new Matrix4();
    const p1 = new Matrix4().makeScale(1, 1, 1);
    const p2 = new Matrix4().makeScale(1.001, 1, 1);
    const bind = new Matrix4();
    // With tight tol the 0.001 diff should cause null
    assert.equal(foldBind([s, s], [p1, p2], bind, [0, 1], 1e-5), null);
    // With loose tol it should succeed
    assert.notEqual(foldBind([s, s], [p1, p2], bind, [0, 1], 0.01), null);
  });

  it("default tolerance is 1e-5 (matches within that range)", () => {
    const s = new Matrix4();
    const p1 = new Matrix4();
    const p2 = mat4(I16.slice());
    p2.elements[0] = 1 + 1e-6; // within 1e-5
    const bind = new Matrix4();
    const result = foldBind([s, s], [p1, p2], bind, [0, 1]);
    assert.notEqual(result, null);
  });

  it("does not mutate the input matrices", () => {
    const s = new Matrix4().makeScale(2, 2, 2);
    const p = new Matrix4().makeScale(4, 4, 4);
    const bind = new Matrix4();
    const sBefore = s.elements.slice();
    const pBefore = p.elements.slice();
    const bBefore = bind.elements.slice();
    foldBind([s], [p], bind, [0]);
    assert.deepEqual(Array.from(s.elements), Array.from(sBefore));
    assert.deepEqual(Array.from(p.elements), Array.from(pBefore));
    assert.deepEqual(Array.from(bind.elements), Array.from(bBefore));
  });

  it("works when used is a Set", () => {
    const id = new Matrix4();
    const result = foldBind([id], [id], id, new Set([0]));
    assert.notEqual(result, null);
  });
});

// ===========================================================================
// usedBones
// ===========================================================================

describe("usedBones", () => {
  it("returns an empty set for a bare BufferGeometry (no skin attributes)", () => {
    const geo = new BufferGeometry();
    const result = usedBones(geo);
    assert.ok(result instanceof Set);
    assert.equal(result.size, 0);
  });

  it("returns an empty set when all weights are zero", () => {
    const geo = skinnedGeometry(
      [[0, 1, 2, 3]],
      [[0, 0, 0, 0]],
    );
    assert.equal(usedBones(geo).size, 0);
  });

  it("includes bones whose weight is > 0", () => {
    const geo = skinnedGeometry(
      [[5, 0, 0, 0]],
      [[1, 0, 0, 0]],
    );
    const result = usedBones(geo);
    assert.ok(result.has(5));
    assert.equal(result.size, 1);
  });

  it("collects bones from multiple vertices", () => {
    const geo = skinnedGeometry(
      [
        [0, 1, 2, 3],
        [4, 5, 6, 7],
      ],
      [
        [1, 0, 0, 0],
        [0, 0, 1, 0],
      ],
    );
    const result = usedBones(geo);
    assert.ok(result.has(0));
    assert.ok(result.has(6));
    assert.equal(result.size, 2);
  });

  it("collects multiple bones from the same vertex", () => {
    const geo = skinnedGeometry(
      [[10, 20, 30, 40]],
      [[0.25, 0.25, 0.25, 0.25]],
    );
    const result = usedBones(geo);
    assert.equal(result.size, 4);
    for (const b of [10, 20, 30, 40]) assert.ok(result.has(b));
  });

  it("excludes bones at positions where weight is exactly 0", () => {
    const geo = skinnedGeometry(
      [[1, 2, 3, 4]],
      [[0.5, 0, 0.5, 0]],
    );
    const result = usedBones(geo);
    assert.ok(result.has(1));
    assert.ok(result.has(3));
    assert.ok(!result.has(2));
    assert.ok(!result.has(4));
  });

  it("returns a Set (deduplicates bone indices across vertices)", () => {
    const geo = skinnedGeometry(
      [
        [7, 0, 0, 0],
        [7, 0, 0, 0],
      ],
      [
        [1, 0, 0, 0],
        [1, 0, 0, 0],
      ],
    );
    const result = usedBones(geo);
    assert.equal(result.size, 1);
    assert.ok(result.has(7));
  });

  it("handles geometry with only skinIndex but no skinWeight (returns empty)", () => {
    const geo = new BufferGeometry();
    geo.setAttribute("skinIndex", new BufferAttribute(new Float32Array([0, 1, 2, 3]), 4));
    const result = usedBones(geo);
    assert.equal(result.size, 0);
  });

  it("handles geometry with only skinWeight but no skinIndex (returns empty)", () => {
    const geo = new BufferGeometry();
    geo.setAttribute("skinWeight", new BufferAttribute(new Float32Array([1, 0, 0, 0]), 4));
    const result = usedBones(geo);
    assert.equal(result.size, 0);
  });
});
