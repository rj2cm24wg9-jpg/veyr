import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CATS,
  tag,
  own,
  tagRest,
  tagOf,
  catOfKey,
  attribute,
} from "./tag.ts";
import type { Cat, DrawRow } from "./tag.ts";

// ---------------------------------------------------------------------------
// Helper: minimal Node-like object
// ---------------------------------------------------------------------------
interface MkNode { userData: Record<string, unknown>; parent: MkNode | null }
function mkNode(userData?: Record<string, unknown>, parent?: MkNode | null): MkNode {
  const n: MkNode = {
    userData: userData ?? {},
    parent: parent ?? null,
  };
  return n;
}

function mkMesh(userData?: Record<string, unknown>, parent?: MkNode | null) {
  return { ...mkNode(userData, parent), isMesh: true };
}

// ---------------------------------------------------------------------------
// CATS constant
// ---------------------------------------------------------------------------
describe("CATS", () => {
  it("contains exactly the nine expected categories", () => {
    assert.deepStrictEqual(
      [...CATS],
      ["terrain", "foliage", "building", "prop", "actor", "fx", "water", "sky", "ui"],
    );
  });

  it("is a readonly tuple (length 9)", () => {
    assert.equal(CATS.length, 9);
  });
});

// ---------------------------------------------------------------------------
// tag()
// ---------------------------------------------------------------------------
describe("tag()", () => {
  it("sets cat on userData", () => {
    const o = mkNode();
    tag(o, "terrain");
    assert.equal(o.userData.cat, "terrain");
  });

  it("sets owner when provided", () => {
    const o = mkNode();
    tag(o, "foliage", "zone-1");
    assert.equal(o.userData.cat, "foliage");
    assert.equal(o.userData.owner, "zone-1");
  });

  it("does not set owner when omitted", () => {
    const o = mkNode();
    tag(o, "building");
    assert.equal("owner" in o.userData, false);
  });

  it("leaves a pre-existing owner untouched when owner arg is omitted", () => {
    const o = mkNode({ owner: "old" });
    tag(o, "prop");
    assert.equal(o.userData.owner, "old");
  });

  it("overwrites a pre-existing cat", () => {
    const o = mkNode({ cat: "sky" });
    tag(o, "water");
    assert.equal(o.userData.cat, "water");
  });

  it("returns the same object reference", () => {
    const o = mkNode();
    assert.equal(tag(o, "fx"), o);
  });
});

// ---------------------------------------------------------------------------
// own()
// ---------------------------------------------------------------------------
describe("own()", () => {
  it("sets owner on userData", () => {
    const o = mkNode();
    own(o, "shared");
    assert.equal(o.userData.owner, "shared");
  });

  it("does not touch cat", () => {
    const o = mkNode({ cat: "terrain" });
    own(o, "zone-2");
    assert.equal(o.userData.cat, "terrain");
    assert.equal(o.userData.owner, "zone-2");
  });

  it("returns the same object reference", () => {
    const o = mkNode();
    assert.equal(own(o, "x"), o);
  });

  it("overwrites a pre-existing owner", () => {
    const o = mkNode({ owner: "old" });
    own(o, "new");
    assert.equal(o.userData.owner, "new");
  });
});

// ---------------------------------------------------------------------------
// tagOf()
// ---------------------------------------------------------------------------
describe("tagOf()", () => {
  it("returns nulls for a bare node", () => {
    const o = mkNode();
    assert.deepStrictEqual(tagOf(o), { cat: null, owner: null });
  });

  it("reads cat and owner from the node itself", () => {
    const o = mkNode({ cat: "actor", owner: "zone-3" });
    assert.deepStrictEqual(tagOf(o), { cat: "actor", owner: "zone-3" });
  });

  it("walks up to parent for cat", () => {
    const parent = mkNode({ cat: "sky" });
    const child = mkNode({}, parent);
    assert.deepStrictEqual(tagOf(child), { cat: "sky", owner: null });
  });

  it("walks up to parent for owner", () => {
    const parent = mkNode({ owner: "shared" });
    const child = mkNode({}, parent);
    assert.deepStrictEqual(tagOf(child), { cat: null, owner: "shared" });
  });

  it("nearest cat wins over ancestor cat", () => {
    const grandparent = mkNode({ cat: "terrain" });
    const parent = mkNode({ cat: "water" }, grandparent);
    const child = mkNode({}, parent);
    assert.equal(tagOf(child).cat, "water");
  });

  it("nearest owner wins over ancestor owner", () => {
    const grandparent = mkNode({ owner: "far" });
    const parent = mkNode({ owner: "near" }, grandparent);
    const child = mkNode({}, parent);
    assert.equal(tagOf(child).owner, "near");
  });

  it("cat and owner can come from different ancestors", () => {
    const gp = mkNode({ cat: "building", owner: "gp-owner" });
    const p = mkNode({ owner: "p-owner" }, gp);
    const c = mkNode({}, p);
    // cat comes from gp, owner comes from p (nearest)
    assert.deepStrictEqual(tagOf(c), { cat: "building", owner: "p-owner" });
  });

  it("ignores non-string cat values", () => {
    const o = mkNode({ cat: 42 });
    assert.equal(tagOf(o).cat, null);
  });

  it("ignores cat strings not in CATS", () => {
    const o = mkNode({ cat: "unknown" });
    assert.equal(tagOf(o).cat, null);
  });

  it("ignores empty-string owner", () => {
    const o = mkNode({ owner: "" });
    assert.equal(tagOf(o).owner, null);
  });

  it("ignores non-string owner values", () => {
    const o = mkNode({ owner: 99 });
    assert.equal(tagOf(o).owner, null);
  });
});

// ---------------------------------------------------------------------------
// tagRest()
// ---------------------------------------------------------------------------
describe("tagRest()", () => {
  it("tags meshes that have no category anywhere above them", () => {
    const mesh = mkMesh();
    const root = {
      traverse(f: (o: unknown) => void) { f(mesh); },
    };
    const n = tagRest(root as any, "prop");
    assert.equal(n, 1);
    assert.equal(mesh.userData.cat, "prop");
  });

  it("skips meshes that already carry a category", () => {
    const mesh = mkMesh({ cat: "terrain" });
    const root = {
      traverse(f: (o: unknown) => void) { f(mesh); },
    };
    const n = tagRest(root as any, "prop");
    assert.equal(n, 0);
    assert.equal(mesh.userData.cat, "terrain");
  });

  it("skips meshes whose ancestor carries a category", () => {
    const parent = mkNode({ cat: "building" });
    const mesh = { ...mkNode({}, parent), isMesh: true };
    const root = {
      traverse(f: (o: unknown) => void) { f(mesh); },
    };
    const n = tagRest(root as any, "prop");
    assert.equal(n, 0);
  });

  it("skips non-mesh, non-points, non-line objects", () => {
    const plain = mkNode();
    const root = {
      traverse(f: (o: unknown) => void) { f(plain); },
    };
    const n = tagRest(root as any, "prop");
    assert.equal(n, 0);
  });

  it("tags isPoints objects", () => {
    const pts = { ...mkNode(), isPoints: true };
    const root = {
      traverse(f: (o: unknown) => void) { f(pts); },
    };
    assert.equal(tagRest(root as any, "fx"), 1);
    assert.equal(pts.userData.cat, "fx");
  });

  it("tags isLine objects", () => {
    const line = { ...mkNode(), isLine: true };
    const root = {
      traverse(f: (o: unknown) => void) { f(line); },
    };
    assert.equal(tagRest(root as any, "ui"), 1);
    assert.equal(line.userData.cat, "ui");
  });

  it("returns correct count with mixed objects", () => {
    const m1 = mkMesh();
    const m2 = mkMesh({ cat: "water" });
    const m3 = mkMesh();
    const plain = mkNode();
    const root = {
      traverse(f: (o: unknown) => void) { f(m1); f(m2); f(m3); f(plain); },
    };
    assert.equal(tagRest(root as any, "prop"), 2);
  });

  it("returns 0 for an empty traversal", () => {
    const root = { traverse(_f: (o: unknown) => void) { /* nothing */ } };
    assert.equal(tagRest(root as any, "prop"), 0);
  });
});

// ---------------------------------------------------------------------------
// catOfKey()
// ---------------------------------------------------------------------------
describe("catOfKey()", () => {
  const structureKeys = [
    "stone", "planks", "shingle", "thatch", "window", "plaster",
    "flagstone", "brick", "timber", "roof", "wall", "floor",
    "slate", "tile", "cobble", "marble",
  ];

  for (const key of structureKeys) {
    it(`returns "building" for "${key}"`, () => {
      assert.equal(catOfKey(key), "building");
    });
  }

  it('returns "building" for structure key with suffix', () => {
    assert.equal(catOfKey("stone_wall_01"), "building");
  });

  it('returns "building" case-insensitively', () => {
    assert.equal(catOfKey("Stone"), "building");
    assert.equal(catOfKey("ROOF_red"), "building");
  });

  const growthKeys = [
    "leaf", "dead", "grass", "fern", "wheat", "bush",
    "hedge", "reed", "moss", "ivy", "flower",
  ];

  for (const key of growthKeys) {
    it(`returns "foliage" for "${key}"`, () => {
      assert.equal(catOfKey(key), "foliage");
    });
  }

  it('returns "foliage" for growth key with suffix', () => {
    assert.equal(catOfKey("grass_tall"), "foliage");
  });

  it('returns "foliage" case-insensitively', () => {
    assert.equal(catOfKey("Leaf_green"), "foliage");
  });

  it('returns "prop" for unrecognised keys', () => {
    assert.equal(catOfKey("flat"), "prop");
    assert.equal(catOfKey("metal"), "prop");
    assert.equal(catOfKey("bark"), "prop");
    assert.equal(catOfKey("ember"), "prop");
    assert.equal(catOfKey("paint"), "prop");
    assert.equal(catOfKey("clutter"), "prop");
  });

  it('returns "prop" for empty string', () => {
    assert.equal(catOfKey(""), "prop");
  });

  it('structure takes priority when key starts with structure word', () => {
    // "wall" is structure; even if "flower" appears later, the regex tests start of string
    assert.equal(catOfKey("wall_flower"), "building");
  });
});

// ---------------------------------------------------------------------------
// attribute()
// ---------------------------------------------------------------------------
describe("attribute()", () => {
  it("returns identity-like result for empty rows", () => {
    const result = attribute([], (r) => r.pass);
    assert.deepStrictEqual(result.by, {});
    assert.equal(result.calls, 0);
    assert.equal(result.tris, 0);
    // When calls === 0, attributedCalls should be 1 (the ternary fallback)
    assert.equal(result.attributedCalls, 1);
    assert.equal(result.attributedTris, 1);
  });

  it("sums calls and tris by key", () => {
    const rows: DrawRow[] = [
      { pass: "opaque", cat: "terrain", owner: "z1", calls: 10, tris: 100 },
      { pass: "opaque", cat: "water", owner: "z1", calls: 5, tris: 50 },
      { pass: "shadow", cat: "terrain", owner: "z1", calls: 3, tris: 30 },
    ];
    const result = attribute(rows, (r) => r.pass);
    assert.deepStrictEqual(result.by["opaque"], { calls: 15, tris: 150 });
    assert.deepStrictEqual(result.by["shadow"], { calls: 3, tris: 30 });
    assert.equal(result.calls, 18);
    assert.equal(result.tris, 180);
  });

  it("computes attributedCalls and attributedTris correctly", () => {
    const rows: DrawRow[] = [
      { pass: "a", cat: "terrain", owner: "z1", calls: 6, tris: 60 },
      { pass: "a", cat: null, owner: "z1", calls: 4, tris: 40 },
    ];
    const result = attribute(rows, (r) => r.pass);
    // Only the first row has both cat and owner
    assert.equal(result.attributedCalls, 6 / 10);
    assert.equal(result.attributedTris, 60 / 100);
  });

  it("rows with cat but no owner are not attributed", () => {
    const rows: DrawRow[] = [
      { pass: "a", cat: "terrain", owner: null, calls: 5, tris: 50 },
    ];
    const result = attribute(rows, (r) => r.pass);
    assert.equal(result.attributedCalls, 0);
    assert.equal(result.attributedTris, 0);
  });

  it("rows with owner but no cat are not attributed", () => {
    const rows: DrawRow[] = [
      { pass: "a", cat: null, owner: "z1", calls: 5, tris: 50 },
    ];
    const result = attribute(rows, (r) => r.pass);
    assert.equal(result.attributedCalls, 0);
    assert.equal(result.attributedTris, 0);
  });

  it("all rows attributed yields 1.0", () => {
    const rows: DrawRow[] = [
      { pass: "a", cat: "fx", owner: "z1", calls: 3, tris: 30 },
      { pass: "b", cat: "sky", owner: "z2", calls: 7, tris: 70 },
    ];
    const result = attribute(rows, (r) => r.pass);
    assert.equal(result.attributedCalls, 1);
    assert.equal(result.attributedTris, 1);
  });

  it("uses the provided key function to group", () => {
    const rows: DrawRow[] = [
      { pass: "opaque", cat: "terrain", owner: "z1", calls: 1, tris: 10 },
      { pass: "shadow", cat: "terrain", owner: "z1", calls: 2, tris: 20 },
    ];
    // Group by cat instead of pass
    const result = attribute(rows, (r) => r.cat ?? "none");
    assert.deepStrictEqual(result.by["terrain"], { calls: 3, tris: 30 });
    assert.equal(Object.keys(result.by).length, 1);
  });
});
