import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Euler, Matrix4, type BufferAttribute } from "three";
import { banditCrate, type Plunder } from "./bandit-crate.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

function pack(how: Plunder) {
  const keys = new Set<string>(), box = new Box3();
  let tris = 0;
  const put = ((_c, key, g, _f, x, y, z, rx = 0, ry = 0, rz = 0) => {
    g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(x, y, z));
    keys.add(key);
    tris += (g.index?.count ?? g.getAttribute("position").count) / 3;
    box.union(new Box3().setFromBufferAttribute(g.getAttribute("position") as BufferAttribute));
  }) as typeof Put;
  banditCrate(put, {} as Ctx, {} as Frame, how);
  return { keys: [...keys].sort(), box, tris };
}

for (const how of ["roped", "open", "ajar"] as const) test(`a crate left ${how} uses the plain crate's two meshes and its place on the ground`, () => {
  const { keys, box, tris } = pack(how);
  assert.deepEqual(keys, ["flat", "planks"]);
  assert.ok(tris < 700, `${tris} triangles`);
  assert.ok(box.min.y > -0.06 && box.max.y < 0.85, `${box.min.y} to ${box.max.y}`);
  assert.ok(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) < 0.7, JSON.stringify(box));
});
