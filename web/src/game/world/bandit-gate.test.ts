import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Euler, Matrix4, Vector3, type BufferGeometry } from "three";
import { banditGatePole, CLOTH } from "./bandit-gate.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

function raise(side: 1 | -1) {
  const parts: { key: string; g: BufferGeometry }[] = [], ctx = { glows: [], fires: [], smoke: [], lamps: [] } as unknown as Ctx;
  const put = ((_c, key, g, _f, x, y, z, rx = 0, ry = 0, rz = 0) => {
    g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(x, y, z));
    parts.push({ key, g });
  }) as typeof Put;
  banditGatePole(put, ctx, { at: (x: number, y: number, z: number) => new Vector3(x, y, z) } as Frame, side);
  return { parts, ctx };
}
const tris = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute("position").count) / 3;

test("a gate pole uses only meshes the camp already draws, lights no new fire, and is cheap", () => {
  const { parts, ctx } = raise(1);
  assert.deepEqual([...new Set(parts.map((p) => p.key))].sort(), ["bark", "ember", "flat", "metal"]);
  assert.equal(ctx.fires.length + ctx.lamps.length + ctx.smoke.length, 0);
  assert.equal(ctx.glows.length, 1);
  const n = parts.reduce((s, p) => s + tris(p.g), 0);
  assert.ok(n < 1100, `${n} triangles`);
});

test("the cloth hangs towards the road clear of heads, and its mark faces the traveller in front of it", () => {
  for (const side of [1, -1] as const) {
    const flat = raise(side).parts.filter((p) => p.key === "flat").map((p) => p.g);
    assert.equal(flat.length, 2);
    for (const g of flat) {
      const b = new Box3().setFromBufferAttribute(g.getAttribute("position") as never);
      assert.ok(b.min.y > 0.9 && b.max.y <= CLOTH.top + 0.01, `${b.min.y} to ${b.max.y}`);
      assert.ok(-side * (b.min.z + b.max.z) > 0.5, "on the road's side of the pole");
    }
    const normals = flat[1].getAttribute("normal");
    for (let i = 0; i < normals.count; i++) assert.ok(normals.getX(i) < -0.5, `daub ${i} is turned away`);
    // the outer face of the cloth is its first half
    const cloth = flat[0].getAttribute("normal");
    let out = 0;
    for (let i = 0; i < cloth.count / 2; i++) out += cloth.getX(i);
    assert.ok(out < 0, "the red side is to the road");
  }
});
