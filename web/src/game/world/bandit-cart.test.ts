import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Euler, Matrix4, Mesh, Object3D, Vector3, type BufferAttribute, type BufferGeometry } from "three";
import type { PlayerState } from "../play/env.ts";
import { buildTollCart, CART, wheelTrack } from "./bandit-cart.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

const bounds = (g: BufferGeometry) => new Box3().setFromBufferAttribute(g.getAttribute("position") as BufferAttribute);
const DAUB = 0xd2bd94;

function make<T>(what: (put: typeof Put, ctx: Ctx, f: Frame) => T, h = (_x: number, _z: number) => 0) {
  const parts: { key: string; g: BufferGeometry; color: unknown }[] = [], ctx = { glows: [], fires: [], smoke: [], lamps: [], h } as unknown as Ctx;
  const put = ((_c, key, g, _f, x, y, z, rx = 0, ry = 0, rz = 0, color) => {
    g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(x, y, z));
    parts.push({ key, g, color });
  }) as typeof Put;
  const made = what(put, ctx, { m: new Matrix4(), at: (x: number, y: number, z: number) => new Vector3(x, y, z) } as Frame);
  return { made, parts, ctx, tris: parts.reduce((s, { g }) => s + (g.index?.count ?? g.getAttribute("position").count) / 3, 0) };
}

function cart() {
  const hero = { x: 0, y: 0, z: -2, yaw: 0, dead: false, regenT: 0 } as unknown as PlayerState & { regenT: number }, bandit = { near: false, known: true }, said: string[] = [];
  const m = make((put, ctx, f) => buildTollCart(put, ctx, f, { players: () => [hero], say: (s) => said.push(s), audio: { clack() {} } }, () => bandit.near || !bandit.known, () => bandit.near));
  const hide = new Mesh(m.parts.at(-1)!.g), root = new Object3D();
  hide.name = "flat";
  root.add(hide);
  const run = (s: number) => { for (let i = 0; i < s * 30; i++) m.made.tend(root, 1 / 30); };
  run(0.1);
  return { ...m, hero, bandit, said, run, hide: () => bounds(hide.geometry), all: () => Array.from(hide.geometry.getAttribute("position").array) };
}

test("cart and track use only meshes the camp already draws, light nothing, and are cheap", () => {
  const c = cart(), t = make((put, ctx, f) => wheelTrack(put, ctx, f, [[0, 0], [9, 1], [18, -1]]));
  assert.deepEqual([...new Set([...c.parts, ...t.parts].map((p) => p.key))].sort(), ["flat", "metal", "planksDark"]);
  assert.equal(c.ctx.glows.length + c.ctx.fires.length + t.ctx.glows.length, 0);
  assert.ok(c.tris + t.tris < 2300, `${c.tris} and ${t.tris}`);
});

test("the ruts lie on the ground, whatever its shape, a cart's width apart", () => {
  const h = (x: number, z: number) => Math.sin(x * 0.3) + z * 0.1, { parts } = make((put, ctx, f) => wheelTrack(put, ctx, f, [[0, 0], [9, 1], [18, -1]]), h);
  const off: number[] = [], xs: number[] = [];
  for (const { g } of parts) {
    const p = g.getAttribute("position"), n = g.getAttribute("normal");
    for (let i = 0; i < p.count; i++) {
      assert.ok(Math.abs(p.getY(i) - h(p.getX(i), p.getZ(i))) < 0.03 && n.getY(i) === 1);
      xs.push(p.getX(i));
      if (Math.abs(p.getX(i) - 9) < 1) off.push(p.getZ(i) - 1);
    }
  }
  assert.ok(Math.min(...xs) < 1 && Math.max(...xs) > 17, "from one end to the other");
  for (const o of off) assert.ok(Math.abs(Math.abs(o) - CART.axle) < 0.3, `${o}`);
  assert.ok(off.some((o) => o < 0) && off.some((o) => o > 0));
});

test("two marks, side by side on the tail, under the hide until it is pulled; then it lies on the ground clear of them", () => {
  const c = cart(), marks = c.parts.filter((p) => p.color === DAUB).map((p) => bounds(p.g));
  assert.equal(marks.length, 6);
  const [a, b] = [marks[0], marks[3]];
  assert.ok(!a.intersectsBox(b), "apart");
  const over = c.hide();
  for (const m of marks) assert.ok(over.min.x < m.min.x && over.max.x > m.max.x && over.min.y < m.min.y && over.max.y > m.max.y && over.min.z < m.min.z);
  assert.equal(c.made.interact.label(), "Pull the hide off the cart");
  assert.ok(!c.made.seen);
  c.made.interact.act();
  assert.ok(c.made.seen);
  assert.match(c.said[0], /Two toll marks.*tally/);
  c.run(1);
  const down = c.hide();
  assert.ok(down.max.y < 0.3 && down.min.y > 0 && down.max.y < Math.min(...marks.map((m) => m.min.y)));
  assert.equal(c.made.interact.label(), null, "once");
  c.made.interact.act();
  assert.equal(c.said.length, 1);
});

test("not beside a bandit, one not yet known, just after a blow, or dead; and covered again only behind your back", () => {
  const c = cart(), first = c.all();
  for (const [set, clear] of [[() => (c.bandit.near = true), () => (c.bandit.near = false)], [() => (c.bandit.known = false), () => (c.bandit.known = true)], [() => (c.hero.regenT = 3), () => (c.hero.regenT = 0)], [() => (c.hero.dead = true), () => (c.hero.dead = false)]]) {
    set();
    assert.equal(c.made.interact.label(), null);
    c.made.interact.act();
    assert.ok(!c.made.seen);
    clear();
  }
  c.made.interact.act();
  c.run(1);
  c.bandit.near = true;
  c.run(1);
  assert.ok(c.made.seen, "you are still here");
  c.hero.x = CART.gone + 1;
  c.run(0.1);
  assert.ok(!c.made.seen);
  assert.deepEqual(c.all(), first);
});
