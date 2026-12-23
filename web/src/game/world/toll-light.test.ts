import assert from "node:assert/strict";
import { test } from "node:test";
import { BufferGeometry, Float32BufferAttribute, Group, Matrix4, Points, ShaderMaterial, Vector3, type InstancedBufferGeometry } from "three";
import { BURGER_TRACK } from "./burgerPlaces.ts";
import { SHAFTS, buildTollLight } from "./toll-light.ts";

const SPOT = { x: -102.5, z: 5.7, rot: Math.PI + 0.45 };

/** props.ts Frame, which node cannot load (parameter properties) */
const frame = () => {
  const m = new Matrix4().makeRotationY(SPOT.rot).setPosition(SPOT.x, 2, SPOT.z);
  return { x: SPOT.x, y: 2, z: SPOT.z, rot: SPOT.rot, m, at: (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m) } as never;
};

function build(halos = 3) {
  const root = new Group(), parts: Record<string, BufferGeometry[]> = {}, circles: number[][] = [];
  const ctx = { h: (x: number) => 3 + x * 0.01, glows: [], smoke: [], fires: [], lamps: [], col: { circle: (...c: number[]) => circles.push(c) } };
  const put = (_c: unknown, key: string, g: BufferGeometry) => void (parts[key] ??= []).push(g);
  const toll = buildTollLight(put as never, ctx as never, frame(), root);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(Array(halos * 3).fill(1), 3));
  geo.setAttribute("gcolor", new Float32BufferAttribute(Array(halos * 3).fill(0.5), 3));
  geo.setAttribute("gsize", new Float32BufferAttribute(Array(halos).fill(4), 1));
  const lamps = new Points(geo, new ShaderMaterial({ uniforms: { uI: { value: 0.7 }, uScale: { value: 500 } } }));
  return { root, parts, circles, ctx, toll, lamps };
}
const drawn = (root: Group) => root.children.filter((o) => o.visible).length;

test("the light takes the zone's lamp halos over, so it adds no draw", () => {
  const { root, toll, lamps } = build();
  toll.update(0);
  assert.equal(drawn(root), 0, "nothing of its own before the halos exist");
  root.add(lamps);
  toll.update(1);
  assert.equal(drawn(root), 1);
  assert.equal(lamps.visible, false);
  const kinds = (toll.mesh.geometry as InstancedBufferGeometry).getAttribute("kind"), all = Array.from({ length: kinds.count }, (_, i) => kinds.getX(i));
  assert.equal(all.filter((k) => k === 4).length, 3, "every lamp keeps its halo");
  assert.equal(all.filter((k) => k === 0).length, SHAFTS.length);
  assert.equal(toll.mesh.material.uniforms.uI, lamps.material.uniforms.uI, "and follows the same night");
  toll.update(2);
  assert.equal((toll.mesh.geometry as InstancedBufferGeometry).instanceCount, kinds.count, "taken over once");
});

test("the bell-house only uses materials the Kingsroad already draws, and stays small", () => {
  const { parts, ctx } = build();
  assert.deepEqual(Object.keys(parts).sort(), ["ember", "flat"]);
  assert.ok(parts.flat[0].getAttribute("position").count / 3 < 1300);
  assert.equal(ctx.fires.length, 0, "a fire would bring its own draws");
});

test("it stands clear of the road, the burger track and the Keeper's yard", () => {
  const { circles } = build();
  const [[x, z, r]] = circles;
  assert.ok(z - r > 4, "off the Kingsroad, whose middle is within 2 of z = 0 here");
  assert.ok(Math.hypot(x + 113, z - 16) > 12 + r, "outside the yard (centre -113, 16, radius 12)");
  for (const [tx, tz] of BURGER_TRACK.points) assert.ok(Math.hypot(x - tx, z - tz) > 10);
});
