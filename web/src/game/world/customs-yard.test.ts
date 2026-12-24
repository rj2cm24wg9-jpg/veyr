import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Euler, Matrix4, Mesh, Object3D, Vector3, type BufferAttribute, type BufferGeometry } from "three";
import type { PlayerState } from "../play/env.ts";
import { CART } from "./bandit-cart.ts";
import { Colliders } from "./collide.ts";
import { buildCustomsYard, inYard, TRAIL, YARD } from "./customs-yard.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

const OX = 1000;
// props.ts cannot be loaded here: a frame and its put, just as they are there
const frame = (x: number, y: number, z: number, rot: number) => {
  const m = new Matrix4().makeRotationY(rot).setPosition(x, y, z);
  return { x, y, z, rot, m, at: (a: number, b: number, c: number) => new Vector3(a, b, c).applyMatrix4(m) } as Frame;
};
const put = ((ctx, key, g, f, x, y, z, rx = 0, ry = 0, rz = 0) => {
  g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(f.m);
  ctx.batch.add(key, ctx.M[key], g);
}) as typeof Put;
function yard() {
  const parts: { key: string; g: BufferGeometry }[] = [], col = new Colliders(), said: string[] = [], heard: string[] = [];
  const ctx = { M: {}, col, h: () => 3, glows: [], fires: [], smoke: [], lamps: [], batch: { add: (key: string, _m: unknown, g: BufferGeometry) => parts.push({ key, g }) } } as unknown as Ctx;
  const f = frame(OX + YARD.x, 3, YARD.z, YARD.rot), hero = { x: OX, z: 0, dead: false, regenT: 0 } as unknown as PlayerState & { regenT: number }, bandit = { near: false };
  const made = buildCustomsYard(put, ctx, f, frame(0, 0, 0, 0), OX, { players: () => [hero], say: (s) => said.push(s), audio: { thud: () => heard.push("thud"), step: () => heard.push("step") } }, () => bandit.near, () => bandit.near);
  const root = new Object3D();
  for (const { key, g } of parts) { const m = new Mesh(g); m.name = key; root.add(m); }
  const run = (s: number) => { for (let i = 0; i < s * 30; i++) made.tend(root, 1 / 30); };
  const tris = parts.reduce((n, { g }) => n + (g.index?.count ?? g.getAttribute("position").count) / 3, 0);
  return { made, parts, ctx, col, f, hero, bandit, said, heard, run, tris, track: made.interacts[0], look: made.interacts[1] };
}
const bounds = (g: BufferGeometry) => new Box3().setFromBufferAttribute(g.getAttribute("position") as BufferAttribute);

test("it joins meshes the Kingdom already draws, lights nothing, and is cheap", () => {
  const y = yard();
  assert.deepEqual([...new Set(y.parts.map((p) => p.key))].sort(), ["flat", "planksDark", "shingle", "stone"]);
  assert.equal(y.ctx.glows.length + y.ctx.fires.length + y.ctx.lamps.length, 0);
  assert.ok(y.tris < 6500, `${y.tris}`);
});

test("there is no way in: nobody walks through the walls, and whoever is inside is put outside", () => {
  const y = yard(), inside = (x: number, z: number) => Math.abs(x - OX - YARD.x) < YARD.half - 0.6 && z > YARD.z + 0.4 && z < YARD.z + YARD.deep - 0.4;
  for (let a = 0; a < 48; a++) {
    const way = new Vector3(Math.cos((a / 48) * Math.PI * 2), 0, Math.sin((a / 48) * Math.PI * 2));
    let at = { x: OX + YARD.x - way.x * 14, z: YARD.z + 4.5 - way.z * 14 };
    for (let i = 0; i < 280; i++) { at = y.col.resolve(at.x + way.x * 0.1, at.z + way.z * 0.1, 0.4); assert.ok(!inside(at.x, at.z), `${a}`); }
  }
});

test("the second cart's ruts lead from the camp, by the south gate and the west, and in under the bricks", () => {
  assert.ok(Math.hypot(TRAIL[0][0][0] - 86.5, TRAIL[0][0][1] + 75.6) < 2, "from the first cart's track");
  for (let i = 1; i < TRAIL.length; i++) {
    const a = TRAIL[i - 1].at(-1)!, b = TRAIL[i][0], town = Math.abs(a[0]) < 2 && b[0] < -48;
    assert.ok(town || Math.hypot(a[0] - b[0], a[1] - b[1]) < 16, `the next stretch is in sight: ${i}`);
  }
  const last = TRAIL.at(-1)!.at(-1)!;
  assert.ok(Math.abs(last[0] - YARD.x) + CART.axle < 1.5 && YARD.z - last[1] < 0.3);
});

test("arrive, look, and the chapter's line comes with a brick out of the wall; then only dark", () => {
  const y = yard();
  y.run(0.1);
  assert.equal(y.said.length, 0);
  assert.equal(y.track.label(), "Look at the second track");
  y.track.act();
  assert.match(y.said[0], /Kingsroad/);
  assert.equal(y.track.label(), null);
  Object.assign(y.hero, { x: y.look.x, z: y.look.z - 1 });
  y.run(0.1);
  assert.match(y.said[1], /bricked gate/);
  const brick = y.parts.find(({ g }) => { const b = bounds(g); return Math.abs(b.getCenter(new Vector3()).y - 3 - YARD.hole[1]) < 0.01 && b.max.y - b.min.y < 0.25; })!;
  assert.equal(y.look.label(), "Look at the bricked gate");
  y.look.act();
  assert.match(y.said[2], /^Two families paid, but only one cart was recorded\./);
  assert.equal(y.look.label(), null, "while it falls");
  y.run(1);
  assert.deepEqual(y.heard, ["step", "thud"]);
  const lies = bounds(brick.g);
  assert.ok(lies.min.y > 2.95 && lies.max.y < 3.3, "on the ground");
  assert.ok(lies.max.z < YARD.z - 0.3, "clear of the wall, on the road's side");
  assert.equal(y.look.label(), "Look through the gap");
  y.look.act();
  assert.match(y.said[3], /no way in/);
  y.run(1);
  assert.equal(y.said.length, 4, "it says each thing once");
});

test("not with a bandit near, nor when struck or dead", () => {
  const y = yard();
  y.run(0.1);
  for (const i of [y.track, y.look]) {
    y.bandit.near = true;
    assert.equal(i.label(), null);
    y.bandit.near = false;
    y.hero.regenT = 2;
    assert.equal(i.label(), null);
    y.hero.regenT = 0;
    y.hero.dead = true;
    assert.equal(i.label(), null);
    y.hero.dead = false;
    assert.ok(i.label());
  }
});

test("no wheat grows in the yard or before its gate, and the fields beyond keep theirs", () => {
  assert.ok(inYard(YARD.x, YARD.z - 3) && inYard(YARD.x + 6, YARD.z + 8));
  assert.ok(!inYard(YARD.x + 9, YARD.z) && !inYard(YARD.x, YARD.z + 12) && !inYard(YARD.x, -10));
});
