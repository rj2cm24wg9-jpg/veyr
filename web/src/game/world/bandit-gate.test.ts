import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, BufferAttribute, BufferGeometry, Euler, Matrix4, Mesh, Object3D, Points, Vector3 } from "three";
import type { PlayerState } from "../play/env.ts";
import { BASKET, banditGatePole, CLOTH, GATE, tendGate } from "./bandit-gate.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

function raise(side: 1 | -1, z0 = 0) {
  const parts: { key: string; g: BufferGeometry }[] = [], ctx = { glows: [], fires: [], smoke: [], lamps: [], h: () => 0 } as unknown as Ctx;
  const put = ((_c, key, g, _f, x, y, z, rx = 0, ry = 0, rz = 0) => {
    g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(x, y, z + z0));
    parts.push({ key, g });
  }) as typeof Put;
  const pole = banditGatePole(put, ctx, { m: new Matrix4().setPosition(0, 0, z0), at: (x: number, y: number, z: number) => new Vector3(x, y, z + z0) } as Frame, side);
  return { parts, ctx, pole };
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

/** Both poles, the camp's fire 14 m on, and one traveller before the first of them. */
function gate() {
  const both = [raise(1, 4), raise(-1, -4)], said: string[] = [], bandits = { up: true, known: true };
  const hero = { x: -1, y: 0, z: 3.4, dead: false, regenT: 0 } as unknown as PlayerState & { regenT: number };
  const root = new Object3D(), of = (n: number, key: string) => both[n].parts.filter((p) => p.key === key).map((p) => p.g);
  for (const key of ["flat", "ember"]) for (const n of [0, 1]) for (const g of of(n, key)) { const m = new Mesh(g); m.name = key; root.add(m); }
  const spots = both.flatMap((b) => b.ctx.glows), halo = new BufferGeometry();
  halo.setAttribute("position", new BufferAttribute(new Float32Array([9, 9, 9, ...spots.flatMap((s) => [s.x, s.y, s.z])]), 3));
  halo.setAttribute("gsize", new BufferAttribute(new Float32Array([5, ...spots.map((s) => s.size)]), 1));
  root.add(new Points(halo));
  const made = tendGate(both.map((b) => b.pole), new Vector3(14, 0, 0), { players: () => [hero], say: (s) => said.push(s), audio: { clack() {} } }, () => bandits.up || !bandits.known, () => bandits.up);
  const run = (s: number) => { for (let i = 0; i < s * 30; i++) made.tend(root, 1 / 30); };
  const box = (gs: BufferGeometry[]) => gs.reduce((b, g) => b.union(new Box3().setFromBufferAttribute(g.getAttribute("position") as BufferAttribute)), new Box3());
  run(0.1);
  return { made, said, bandits, hero, run, root, both, cloth: (n: number) => box(of(n, "flat")), coal: (n: number) => of(n, "ember").reduce((s, g) => s + box([g]).getSize(new Vector3()).length(), 0), size: () => Array.from(halo.getAttribute("gsize").array),
    all: () => [0, 1].flatMap((n) => [...of(n, "flat"), ...of(n, "ember")].flatMap((g) => Array.from(g.getAttribute("position").array))) };
}

test("held, it blazes and flies as it was built, and nothing can be pulled down; nor while a bandit is not yet known", () => {
  const c = gate(), first = c.all();
  c.run(3);
  c.bandits.up = c.bandits.known = false;
  c.run(3);
  assert.deepEqual(c.all(), first);
  assert.ok(c.made.interacts.every((i) => i.label() === null));
  assert.equal(c.said.length, 0);
});

test("won, both baskets burn low, by themselves, and other lights are left alone", () => {
  const c = gate(), hot = c.coal(0), size = c.size();
  c.bandits.up = false;
  c.run(GATE.low + 1);
  for (const n of [0, 1]) assert.ok(c.coal(n) > 0 && c.coal(n) < hot * 0.2, `${c.coal(n)} of ${hot}`);
  const now = c.size();
  assert.equal(now[0], size[0]);
  assert.ok(now[1] < size[1] / 2 && now[2] < size[2] / 2);
  assert.ok(c.cloth(0).max.y > 2.5 && c.cloth(1).max.y > 2.5, "the colours fly until somebody pulls them down");
});

test("each cloth is pulled down by itself, once, and lies on the ground towards the road", () => {
  const c = gate();
  c.bandits.up = false;
  c.run(1);
  const [a, b] = c.made.interacts;
  assert.equal(a.label(), "Pull down their colours");
  a.act();
  c.run(1);
  const down = c.cloth(0);
  assert.ok(down.min.y > 0 && down.max.y < 0.4 && down.max.x < 0.1, `${down.min.y} to ${down.max.y}`);
  assert.ok(c.cloth(1).max.y > 2.5);
  assert.match(c.said.at(-1)!, /other still flies/);
  assert.equal(a.label(), null);
  b.act();
  c.run(1);
  assert.ok(c.cloth(1).max.y < 0.4);
  assert.match(c.said.at(-1)!, /Both down/);
  a.act();
  assert.equal(c.said.length, 2);
  // the mark lies face up: it is painted on one side only
  for (const { parts } of c.both) { const n = parts.filter((p) => p.key === "flat")[1].g.getAttribute("normal"); let up = 0; for (let i = 0; i < n.count; i++) up += n.getY(i); assert.ok(up / n.count > 0.4, `${up / n.count}`); }
});

test("not while a blow still smarts, or dead", () => {
  const c = gate();
  c.bandits.up = false;
  c.run(1);
  c.hero.regenT = 2;
  assert.equal(c.made.interacts[0].label(), null);
  c.hero.regenT = 0;
  c.hero.dead = true;
  assert.equal(c.made.interacts[0].label(), null);
});

test("retaken behind your back: lit again, knotted up askew, told once as you come near, and it can all be done again", () => {
  const c = gate(), hot = c.coal(0), flew = c.cloth(0);
  c.bandits.up = false;
  c.run(6);
  c.made.interacts[0].act();
  c.run(1);
  c.bandits.up = true;
  c.run(1);
  assert.ok(c.made.won && c.cloth(0).max.y < 0.4, "not before your eyes");
  c.hero.x = -60;
  c.run(GATE.low + 1);
  assert.ok(!c.made.won);
  assert.ok(Math.abs(c.coal(0) - hot) < 1e-3);
  const again = c.cloth(0);
  assert.ok(again.max.y > 2.4 && again.min.y > 0.5, `${again.min.y}`);
  assert.ok(Math.abs(again.min.y - flew.min.y) > 0.1, "not as it hung before");
  assert.equal(c.said.length, 1);
  c.hero.x = -40;
  c.run(1);
  assert.match(c.said.at(-1)!, /knotted up again. The bandits are back/);
  c.run(5);
  assert.equal(c.said.length, 2);
  c.hero.x = -1;
  c.bandits.up = false;
  c.run(1);
  c.made.interacts[0].act();
  c.run(1);
  assert.ok(c.cloth(0).max.y < 0.4);
});

test("a zone built anew shows what was done to it", () => {
  const c = gate(), fresh = new Object3D();
  c.bandits.up = false;
  c.run(6);
  c.made.interacts[0].act();
  c.run(1);
  const was = c.all();
  // the same corners where they were first put, under a new root
  for (const o of c.root.children) if (o instanceof Mesh) {
    const m = new Mesh(o.geometry.clone()), all = c.both.flatMap((b) => [...b.pole.coals, ...b.pole.cloths]), p = all.find((q) => q.at?.pos === o.geometry.getAttribute("position"));
    if (p) (m.geometry.getAttribute("position") as BufferAttribute).set(p.from);
    m.name = o.name;
    fresh.add(m);
  }
  c.made.tend(fresh, 0);
  assert.deepEqual(fresh.children.map((o) => Array.from((o as Mesh).geometry.getAttribute("position").array)).flat().length, was.length);
  const cloth = new Box3().setFromBufferAttribute((fresh.children[0] as Mesh).geometry.getAttribute("position") as BufferAttribute);
  assert.ok(cloth.max.y < 0.4 && BASKET > 3);
});
