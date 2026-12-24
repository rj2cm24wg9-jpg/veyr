import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Euler, Matrix4, Mesh, Object3D, Vector3, type BufferAttribute, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { PlayerState } from "../play/env.ts";
import { banditCoffer, buildTollTable, TOLL } from "./bandit-toll.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

const CHALK = 0xd8d0be, SLATE = 0x54463c;
const bounds = (g: BufferGeometry) => new Box3().setFromBufferAttribute(g.getAttribute("position") as BufferAttribute);

function make<T>(what: (put: typeof Put, ctx: Ctx, f: Frame) => T) {
  const parts: { key: string; g: BufferGeometry; color: unknown }[] = [], ctx = { glows: [], fires: [], smoke: [], lamps: [] } as unknown as Ctx;
  const put = ((_c, key, g, _f, x, y, z, rx = 0, ry = 0, rz = 0, color) => {
    g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(x, y, z));
    parts.push({ key, g, color });
  }) as typeof Put;
  const made = what(put, ctx, { m: new Matrix4(), at: (x: number, y: number, z: number) => new Vector3(x, y, z) } as Frame);
  const box = new Box3();
  for (const p of parts) box.union(bounds(p.g));
  return { made, parts, ctx, box, tris: parts.reduce((s, { g }) => s + (g.index?.count ?? g.getAttribute("position").count) / 3, 0) };
}

/** The table in a zone whose metal and cloth are each one mesh, as the game merges them. */
function table() {
  const hero = { x: 0, y: 0, z: 1.2, yaw: 0, dead: false, regenT: 0 } as unknown as PlayerState & { regenT: number };
  const bandit = { near: false, known: true, marks: false, busy: false }, said: string[] = [];
  const m = make((put, ctx, f) => buildTollTable(put, ctx, f, { players: () => [hero], say: (s) => said.push(s), audio: { clack() {}, bell() {} } }, () => bandit.near || !bandit.known, () => bandit.near, () => bandit.marks, () => bandit.busy));
  const root = new Object3D(), mesh: Record<string, Mesh> = {};
  for (const key of ["metal", "flat"]) {
    mesh[key] = new Mesh(mergeGeometries(m.parts.filter((p) => p.key === key).map((p) => (p.g.index ? p.g : p.g.clone().setIndex([...Array(p.g.getAttribute("position").count).keys()]))), false)!);
    mesh[key].name = key;
    root.add(mesh[key]);
  }
  const toll = m.made, all = () => ["metal", "flat"].map((k) => Array.from(mesh[k].geometry.getAttribute("position").array));
  /** each piece as it now lies in the shared mesh */
  const now = (key: string, pick: (p: { color: unknown; g: BufferGeometry }) => boolean) => {
    const out: Box3[] = [], pos = mesh[key].geometry.getAttribute("position"), v = new Vector3();
    let at = 0;
    for (const p of m.parts.filter((q) => q.key === key)) {
      const n = p.g.getAttribute("position").count, b = new Box3();
      for (let i = 0; i < n; i++) b.expandByPoint(v.fromBufferAttribute(pos, at + i));
      if (pick(p)) out.push(b);
      at += n;
    }
    return out;
  };
  const run = (s: number) => { for (let i = 0; i < s * 30; i++) toll.tend(root, 1 / 30); };
  run(0.1);
  return { ...m, toll, hero, bandit, said, all, run, strokes: () => now("flat", (p) => p.color === CHALK).filter((b) => b.getSize(new Vector3()).length() > 0.05), coins: () => now("metal", () => true) };
}

test("coffer and table use only meshes the camp already draws, light no fire, and are cheap", () => {
  const a = make(banditCoffer), b = table();
  assert.deepEqual([...new Set([...a.parts, ...b.parts].map((p) => p.key))].sort(), ["bark", "ember", "flat", "metal", "planks", "planksDark"]);
  for (const { ctx } of [a, b]) assert.equal(ctx.fires.length + ctx.lamps.length + ctx.smoke.length, 0);
  assert.ok(a.tris + b.tris < 2400, `${a.tris} and ${b.tris} triangles`);
});

test("the coffer stands on the ground inside the space the strongbox always kept, its lock to the front", () => {
  const { box, parts } = make(banditCoffer);
  assert.ok(Math.abs(box.min.y) < 0.01 && box.max.y > 0.75 && box.max.y < 0.95, `${box.min.y} to ${box.max.y}`);
  assert.ok(box.min.x > -0.7 && box.max.x < 0.7 && box.min.z > -0.45 && box.max.z < 0.47);
  // every arch bulges up, none hangs under the lid's edge
  for (const { g } of parts.filter((p) => p.key === "metal")) assert.ok(new Box3().setFromBufferAttribute(g.getAttribute("position") as never).min.y > 0.05);
});

test("the money lies on the table and the tally faces whoever pays, before the counting and after it", () => {
  const c = table();
  assert.ok(Math.abs(c.box.min.y) < 0.03, `${c.box.min.y}`);
  const board = bounds(c.parts.find((p) => p.color === SLATE)!.g);
  const check = (strokes: number) => {
    for (const b of c.coins()) assert.ok(b.min.y > 0.7 && b.max.y < 0.95 && b.min.x > -0.78 && b.max.x < 0.78 && b.max.z < 0.37 && b.min.z > -0.37, `${b.min.toArray()} ${b.max.toArray()}`);
    assert.equal(c.strokes().length, strokes);
    for (const s of c.strokes()) assert.ok(board.min.x < s.min.x && board.max.x > s.max.x && board.min.y < s.min.y && board.max.y > s.max.y && s.max.z > board.getCenter(new Vector3()).z, "on the board, on its outer side");
  };
  check(TOLL.counted);
  for (let i = 0; i < 10; i++) c.toll.interact.act();
  c.run(1);
  check(TOLL.carts);
});

test("each press counts one cart: three coins leave the heap, one stroke goes up, and the prompt keeps the count", () => {
  const c = table(), heap = () => c.coins().filter((b) => b.getCenter(new Vector3()).z < 0.1).length;
  assert.equal(heap(), 30);
  for (let n = TOLL.counted; n < TOLL.carts; n++) {
    assert.equal(c.toll.interact.label(), `Count the tolls: ${n} of 20`);
    c.toll.interact.act();
    c.run(1);
    assert.equal(c.strokes().length, n + 1);
    assert.equal(heap(), (TOLL.carts - n - 1) * TOLL.coins);
  }
  assert.equal(c.toll.interact.label(), null, "nothing left to count");
  c.toll.interact.act();
  assert.equal(c.toll.count, TOLL.carts);
  assert.equal(c.said.length, 2);
  // no coin is left in the air or inside another
  const stacks = c.coins().slice(-30).map((b) => b.min.y).sort((a, b) => a - b);
  assert.ok(Math.abs(stacks[0] - 0.74) < 1e-4 && Math.abs(stacks[29] - 0.81) < 1e-4, `${stacks[0]} ${stacks[29]}`);
});

test("presses may come faster than the coins fall", () => {
  const slow = table(), fast = table();
  for (let i = 0; i < 10; i++) { slow.toll.interact.act(); slow.run(1); fast.toll.interact.act(); }
  fast.run(1);
  assert.deepEqual(fast.all(), slow.all());
});

test("no counting beside a bandit, one not yet known, just after a blow, or dead", () => {
  const c = table();
  for (const [set, clear] of [[() => (c.bandit.near = true), () => (c.bandit.near = false)], [() => (c.bandit.known = false), () => (c.bandit.known = true)], [() => (c.hero.regenT = 3), () => (c.hero.regenT = 0)], [() => (c.hero.dead = true), () => (c.hero.dead = false)]]) {
    set();
    assert.equal(c.toll.interact.label(), null);
    c.toll.interact.act();
    assert.equal(c.toll.count, TOLL.counted);
    clear();
  }
  assert.ok(c.toll.interact.label());
});

test("the heap is back only once bandits are, and never before your eyes", () => {
  const c = table(), first = c.all();
  for (let i = 0; i < 4; i++) c.toll.interact.act();
  c.run(1);
  c.bandit.near = true;
  c.run(1);
  assert.equal(c.toll.count, 14, "you are still here");
  c.bandit.near = false;
  c.bandit.known = false;
  c.hero.x = TOLL.gone + 1;
  c.run(1);
  assert.equal(c.toll.count, 14, "a bandit nobody has seen heaps no table");
  c.bandit.near = c.bandit.known = true;
  c.run(1);
  assert.equal(c.toll.count, TOLL.counted);
  assert.deepEqual(c.all(), first);
});

test("the last of them falls: you are told the camp is yours, once, and where to go; not for a camp you never saw held", () => {
  const c = table();
  c.run(3);
  assert.equal(c.said.length, 0);
  c.bandit.near = true;
  c.run(1);
  c.bandit.near = false;
  c.run(0.8);
  assert.equal(c.said.length, 0, "not before it is sure");
  c.run(2);
  assert.equal(c.said.length, 1);
  assert.match(c.said[0], /camp is yours.*table/);
  assert.ok(!c.toll.done);
  for (let i = 0; i < 10; i++) c.toll.interact.act();
  assert.ok(c.toll.done);
  assert.match(c.said.at(-1)!, /Wheel marks lead off/);
  // led away or not yet known is not won
  const d = table();
  d.bandit.near = true;
  d.run(1);
  d.bandit.near = d.bandit.known = false;
  d.run(5);
  assert.equal(d.said.length, 0);
});

test("with the cart's two marks seen, its one stroke can be found on the tally, once, and is ringed", () => {
  const RED = 0xb8482c, c = table(), ring = () => { const p = c.parts.filter((q) => q.key === "flat"), i = p.findIndex((q) => q.color === RED); let at = 0; for (const q of p.slice(0, i)) at += q.g.getAttribute("position").count; const a = c.all()[1].slice(at * 3, (at + p[i].g.getAttribute("position").count) * 3), b = new Box3(); for (let k = 0; k < a.length; k += 3) b.expandByPoint(new Vector3(a[k], a[k + 1], a[k + 2])); return b; };
  const first = c.all();
  for (let i = 0; i < 10; i++) c.toll.interact.act();
  c.run(1);
  assert.equal(c.toll.interact.label(), null, "nothing to look for yet");
  c.bandit.marks = true;
  assert.equal(c.toll.interact.label(), "Find that cart on the tally");
  assert.ok(ring().getSize(new Vector3()).length() < 0.01);
  c.toll.interact.act();
  c.run(1);
  assert.match(c.said.at(-1)!, /Paid twice, counted once.*cut their line/);
  assert.equal(c.toll.interact.label(), null);
  const r = ring();
  assert.equal(c.strokes().filter((s) => r.min.x < s.min.x && r.max.x > s.max.x && r.min.y < s.min.y && r.max.y > s.max.y).length, 1, "about one stroke, all of it");
  // bandits again, and he far off: it is wiped with the rest
  c.bandit.near = true;
  c.hero.x = TOLL.gone + 1;
  c.run(0.1);
  assert.deepEqual(c.all(), first);
});

test("the cart seen first: the counting comes before the finding, and says so", () => {
  const c = table();
  c.bandit.marks = true;
  for (let i = 0; i < 10; i++) { assert.match(c.toll.interact.label()!, /^Count the tolls/); c.toll.interact.act(); }
  assert.match(c.said.at(-1)!, /One of them bore two marks/);
  assert.equal(c.toll.interact.label(), "Find that cart on the tally");
});

test("with receipts in hand the counting waits", () => {
  const c = table();
  c.bandit.busy = true;
  assert.equal(c.toll.interact.label(), null);
  c.toll.interact.act();
  assert.equal(c.toll.count, TOLL.counted);
  c.bandit.busy = false;
  assert.match(c.toll.interact.label()!, /^Count/);
});
