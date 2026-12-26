import assert from "node:assert/strict";
import { test } from "node:test";
import { BufferGeometry, Group, Matrix4, SphereGeometry, Vector3, type InstancedBufferGeometry, type Mesh } from "three";
import { DEN_HOLE, YARD_SLITS, buildKennelLight, lanternLight, openDome } from "./kennel-light.ts";

const X = 7000;
/** props.ts Frame, which node cannot load (parameter properties) */
const F = (x: number, z: number, rot = 0, y = 0) => {
  const m = new Matrix4().makeRotationY(rot).setPosition(X + x, y, z);
  return { x: X + x, y, z, rot, m, at: (a: number, b: number, c: number) => new Vector3(a, b, c).applyMatrix4(m) } as never;
};
function build() {
  const root = new Group(), parts: Record<string, number> = {}, blocked: unknown[] = [];
  const ctx = { h: () => 0, glows: [], smoke: [], fires: [], lamps: [], col: { circle: (...c: unknown[]) => blocked.push(c), box: (...c: unknown[]) => blocked.push(c) } };
  const put = (_c: unknown, key: string, g: BufferGeometry) => void (parts[key] = (parts[key] ?? 0) + (g.index?.count ?? g.getAttribute("position").count) / 3);
  const light = buildKennelLight(put as never, ctx as never, F as never, root, { x: 0, z: 116 }, [new Vector3(X + 15, 4, 116)], []);
  return { root, parts, blocked, ctx, light };
}

test("the kennels' light is two draws, blocks nothing, and spends no real lamp or fire", () => {
  const { root, parts, blocked, ctx } = build();
  assert.equal(root.children.length, 2, "the light, and the sky behind the openings");
  assert.deepEqual(Object.keys(parts), ["flat"]);
  assert.ok(parts.flat < 900);
  assert.equal(blocked.length + ctx.fires.length + ctx.lamps.length + ctx.glows.length, 0);
});

test("the light is culled away from the first rooms, and keeps time", () => {
  const { light } = build();
  const ball = (light.mesh as Mesh<InstancedBufferGeometry>).geometry.boundingSphere!;
  for (const s of YARD_SLITS) assert.ok(ball.containsPoint(new Vector3(X + s.tx, 0, s.tz)));
  assert.ok(ball.containsPoint(new Vector3(X, DEN_HOLE.y, 116)));
  assert.ok(!ball.containsPoint(new Vector3(X, 1, 40)));
  light.update(5);
  assert.equal(light.mesh.material.uniforms.uTime.value, 5);
});

test("the roof is open only over the middle of the den", () => {
  const dome = new SphereGeometry(17.4, 32, 9, 0, Math.PI * 2, 0, Math.PI / 2), before = dome.index!.count;
  openDome(dome);
  const p = dome.getAttribute("position"), idx = dome.index!;
  assert.ok(idx.count < before && idx.count > before * 0.8);
  for (let i = 0; i < idx.count; i += 3) assert.ok([0, 1, 2].some((k) => Math.hypot(p.getX(idx.getX(i + k)), p.getZ(idx.getX(i + k))) > DEN_HOLE.r));
});

test("a lantern warms the rock beside it, not the rock across the den", () => {
  const near = lanternLight(16, 3.9, 0, 16, [0]).clone(), far = lanternLight(-16, 3.9, 0, 16, [0]).clone();
  assert.ok(near.r > 1 && near.r > near.b * 3 && far.r < 0.01);
});
