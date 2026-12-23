import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { Matrix4, Vector3 } from "three";
import { PENN_HOUSE, handprint } from "./hearthfen-handprint.ts";

/** The house's own frame: the same turn and place village-kit.ts gives everything on it. */
const frame = (ground: number) => {
  const m = new Matrix4().makeRotationY(PENN_HOUSE.rot).setPosition(PENN_HOUSE.x, ground, PENN_HOUSE.z);
  return { at: (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m) };
};
const at = (g: ReturnType<typeof handprint>) => Array.from({ length: g.getAttribute("position").count }, (_, i) => new Vector3().fromBufferAttribute(g.getAttribute("position"), i));

test("a child's hand, chalked flat high on Penn's door, below the eave", () => {
  const g = handprint(() => 2, [0.5, 0.5]), f = frame(2);
  const front = PENN_HOUSE.d / 2 + 0.08 + 0.091, up = 2 + 0.55 + 1.72, leafTop = 2 + 0.55 + 1.95;
  const origin = f.at(0, 0, 0), out = f.at(0, 0, 1).sub(origin), along = f.at(1, 0, 0).sub(origin);
  let low = Infinity, high = -Infinity;
  for (const p of at(g)) {
    const off = p.clone().sub(origin);
    assert.ok(off.dot(out) > front && off.dot(out) < front + 0.02, "lies just proud of the planks");
    assert.ok(Math.abs(off.dot(along)) < 0.5, "stays on the door");
    low = Math.min(low, p.y);
    high = Math.max(high, p.y);
  }
  assert.ok(high - low > 0.14 && high - low < 0.24, `child-sized (${(high - low).toFixed(2)} m)`);
  assert.ok(Math.abs((high + low) / 2 - up) < 0.05 && high < leafTop, "high on the door");
});

test("it faces the lane and stays cheap", () => {
  const g = handprint(() => 0, [0.5, 0.5]), f = frame(0);
  const out = f.at(0, 0, 1).sub(f.at(0, 0, 0)), p = at(g), ix = g.index!.array;
  assert.ok(ix.length / 3 <= 40, `${ix.length / 3} triangles`);
  for (let i = 0; i < ix.length; i += 3) {
    const n = p[ix[i + 1]].clone().sub(p[ix[i]]).cross(p[ix[i + 2]].clone().sub(p[ix[i]]));
    assert.ok(n.dot(out) > 0, "front face turned outwards");
  }
});

test("the numbers it copies are still Penn's house", () => {
  const src = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
  assert.match(src("./overworld.ts"), /buildVillageHouse\(ctx, 14\.5, -7, 6, 4\.8, -Math\.PI \/ 2 - 0\.12,/);
  assert.match(src("./village-kit.ts"), /bevelledBox\(1\.05, 1\.95, 0\.14, 0\.06\), f, x, plinth \+ 0\.98, z\)/);
});
