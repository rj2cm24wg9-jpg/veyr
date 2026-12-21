import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";

import { buildGraveKingArenaKit, type GraveKingArena } from "./grave-king-arena-kit.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeMats(): any {
  const handler: ProxyHandler<Record<string, any>> = {
    get(_t, prop) { return `mat_${String(prop)}`; },
  };
  return new Proxy({}, handler);
}

function makeColliders(): any {
  const calls: { x: number; z: number; r: number }[] = [];
  return {
    calls,
    circle(x: number, z: number, r: number) { calls.push({ x, z, r }); },
  };
}

const H_CONST = 5;
const hFlat = (_x: number, _z: number) => H_CONST;

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("buildGraveKingArenaKit exports", () => {
  it("is a function", () => {
    assert.equal(typeof buildGraveKingArenaKit, "function");
  });

  it("has expected arity (M, col, x, z, h, radius?)", () => {
    // 5 required params; radius is optional so .length may be 5 or 6
    assert.ok(buildGraveKingArenaKit.length >= 5 && buildGraveKingArenaKit.length <= 6);
  });
});

describe("buildGraveKingArenaKit return shape", () => {
  const M = makeMats();
  const col = makeColliders();
  const result = buildGraveKingArenaKit(M, col, 10, 20, hFlat);

  it("returns an object with root, center, radius", () => {
    assert.ok(result !== null && typeof result === "object");
    assert.ok("root" in result);
    assert.ok("center" in result);
    assert.ok("radius" in result);
  });

  it("root is a THREE.Group", () => {
    assert.ok(result.root instanceof THREE.Group);
  });

  it("root.name is 'grave-king-arena-kit'", () => {
    assert.equal(result.root.name, "grave-king-arena-kit");
  });

  it("center is a Vector3 at supplied x, h(x,z), z", () => {
    assert.equal(result.center.x, 10);
    assert.equal(result.center.y, H_CONST);
    assert.equal(result.center.z, 20);
  });

  it("radius defaults to 13", () => {
    assert.equal(result.radius, 13);
  });
});

describe("buildGraveKingArenaKit with custom radius", () => {
  const col = makeColliders();
  const result = buildGraveKingArenaKit(makeMats(), col, 0, 0, hFlat, 25);

  it("returns the custom radius", () => {
    assert.equal(result.radius, 25);
  });

  it("registers collider with custom radius", () => {
    const last = col.calls[col.calls.length - 1];
    assert.equal(last.r, 25);
  });
});

describe("collider registration", () => {
  const col = makeColliders();
  buildGraveKingArenaKit(makeMats(), col, 7, 11, hFlat);

  it("calls col.circle exactly once", () => {
    assert.equal(col.calls.length, 1);
  });

  it("passes correct x, z, radius to col.circle", () => {
    const c = col.calls[0];
    assert.equal(c.x, 7);
    assert.equal(c.z, 11);
    assert.equal(c.r, 13);
  });
});

describe("arena floor", () => {
  const result = buildGraveKingArenaKit(makeMats(), makeColliders(), 0, 0, hFlat);
  // floor is the first child added to root
  const floor = result.root.children[0] as any;

  it("floor exists and is a Mesh", () => {
    assert.ok(floor);
    assert.ok(floor.geometry);
  });

  it("floor is positioned at (x, y+0.02, z)", () => {
    assert.equal(floor.position.x, 0);
    assert.ok(Math.abs(floor.position.y - (H_CONST + 0.02)) < 1e-9);
    assert.equal(floor.position.z, 0);
  });

  it("floor rotation.x is -PI/2 (horizontal)", () => {
    assert.ok(Math.abs(floor.rotation.x - (-Math.PI / 2)) < 1e-9);
  });

  it("floor geometry radius matches arena radius", () => {
    // CircleGeometry first arg is radius
    assert.equal((floor.geometry as any).parameters.radius, 13);
  });
});

describe("ring (torus)", () => {
  const result = buildGraveKingArenaKit(makeMats(), makeColliders(), 3, 4, hFlat);
  const ring = result.root.children[1] as any;

  it("ring position matches arena center", () => {
    assert.equal(ring.position.x, 3);
    assert.equal(ring.position.z, 4);
  });

  it("ring y is y + 0.35", () => {
    assert.ok(Math.abs(ring.position.y - (H_CONST + 0.35)) < 1e-9);
  });
});

describe("gate group", () => {
  const result = buildGraveKingArenaKit(makeMats(), makeColliders(), 0, 0, hFlat);
  // gate is the third child (index 2)
  const gate = result.root.children[2] as any;

  it("gate is a Group with 3 children (2 posts + seal)", () => {
    assert.equal(gate.children.length, 3);
  });

  it("gate z position is z - radius + 0.5", () => {
    assert.ok(Math.abs(gate.position.z - (0 - 13 + 0.5)) < 1e-9);
  });
});

describe("throne group", () => {
  const result = buildGraveKingArenaKit(makeMats(), makeColliders(), 0, 0, hFlat);
  // throne is the fourth child (index 3)
  const throne = result.root.children[3] as any;

  it("throne is a Group with 4 children (seat + 2 arms + back)", () => {
    assert.equal(throne.children.length, 4);
  });

  it("throne z position is z + radius * 0.42", () => {
    assert.ok(Math.abs(throne.position.z - 13 * 0.42) < 1e-9);
  });
});

describe("bone scatter", () => {
  const result = buildGraveKingArenaKit(makeMats(), makeColliders(), 0, 0, hFlat);
  // First 4 children: floor, ring, gate, throne. Rest are 22 bones.
  const boneCount = result.root.children.length - 4;

  it("exactly 22 bone meshes are added", () => {
    assert.equal(boneCount, 22);
  });

  it("total root children = 26 (floor + ring + gate + throne + 22 bones)", () => {
    assert.equal(result.root.children.length, 26);
  });
});

describe("height function integration", () => {
  const hSlope = (x: number, z: number) => x + z;
  const col = makeColliders();
  const result = buildGraveKingArenaKit(makeMats(), col, 3, 7, hSlope);

  it("center.y equals h(x,z)", () => {
    assert.equal(result.center.y, 10);
  });

  it("floor y equals h(x,z) + 0.02", () => {
    const floor = result.root.children[0] as any;
    assert.ok(Math.abs(floor.position.y - 10.02) < 1e-9);
  });
});

describe("determinism – two calls with same args yield same structure", () => {
  const a = buildGraveKingArenaKit(makeMats(), makeColliders(), 5, 5, hFlat);
  const b = buildGraveKingArenaKit(makeMats(), makeColliders(), 5, 5, hFlat);

  it("same child count", () => {
    assert.equal(a.root.children.length, b.root.children.length);
  });

  it("same center", () => {
    assert.equal(a.center.x, b.center.x);
    assert.equal(a.center.y, b.center.y);
    assert.equal(a.center.z, b.center.z);
  });

  it("same radius", () => {
    assert.equal(a.radius, b.radius);
  });
});

describe("materials are applied from Mats", () => {
  const M = makeMats();
  const result = buildGraveKingArenaKit(M, makeColliders(), 0, 0, hFlat);
  const floor = result.root.children[0] as any;
  const ring = result.root.children[1] as any;

  it("floor uses M.flagstone", () => {
    assert.equal(floor.material, "mat_flagstone");
  });

  it("ring uses M.stoneDark", () => {
    assert.equal(ring.material, "mat_stoneDark");
  });
});
