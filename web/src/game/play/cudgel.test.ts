import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Vector3, type Mesh } from "three";
import { weaponModel } from "./weapons.ts";

test("the bandits' cudgel is a man's size, dark, and one draw", () => {
  const g = weaponModel("cudgel"), size = new Box3().setFromObject(g).getSize(new Vector3()), meshes: Mesh[] = [];
  g.traverse((o) => { if ((o as Mesh).isMesh) meshes.push(o as Mesh); });
  assert.equal(meshes.length, 1);
  assert.ok(size.y > 0.5 && size.y < 0.65 && Math.max(size.x, size.z) < 0.11, JSON.stringify(size));
  const c = meshes[0].geometry.getAttribute("color");
  let lum = 0;
  for (let i = 0; i < c.count; i++) lum += (c.getX(i) + c.getY(i) + c.getZ(i)) / 3 / c.count;
  assert.ok(lum < 0.25, `mean light ${lum}`);
});
