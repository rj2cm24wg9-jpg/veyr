import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { registerHooks } from "node:module";
import type { NodeDef } from "./world/nodes.ts";
import { treeGeo } from "./engine/kit.ts";
import { NODE_DEFS } from "./data/world.ts";
import { setLowTierModels } from "./engine/lowTier.ts";
import { FALL_SECONDS, GATHER_SIGHT, MARK_RANGE, Woodcutting, fallAngle, gatherSize, markGeo, newGrowth, notchGeo, seedlingGeo } from "./woodcutting.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
});
const { treeNodes } = await import("./world/nodes.ts");

const wood = NODE_DEFS.filter((d) => d.kind === "wood" && d.zone === "over");
const M = { foliage: new THREE.MeshBasicMaterial(), grass: new THREE.MeshBasicMaterial() } as never;

function grove() {
  const nodes = treeNodes(M, new THREE.Group(), { circle() {} } as never, wood.map((d, i) => ({ d, x: i * 200, y: 1, z: 0 })));
  const state = new Map<string, number>();
  const seen = { bursts: 0, landed: 0 };
  const w = new Woodcutting({ burst: () => void seen.bursts++, landed: () => void seen.landed++ });
  const hero = { x: 1.5, y: 1, z: 0 };
  let regrow = 75;
  const left = (n: NodeDef) => state.get(n.id) ?? n.max;
  const run = (s: number, chopping = false) => {
    for (let t = 0; t < s; t += 1 / 30) {
      for (const n of nodes) n.growTree!(left(n), 1 / 30);
      w.update(1 / 30, nodes, left, () => regrow, hero, chopping);
    }
  };
  const m = new THREE.Matrix4();
  const tree = (i: number) => { (nodes[i] as unknown as { mesh: THREE.InstancedMesh }).mesh.getMatrixAt(i, m); return m.toArray(); };
  const shown = () => Array.from({ length: w.root.instanceCount }, (_, i) => i).filter((i) => w.root.getVisibleAt(i)).length;
  return { nodes, state, seen, w, hero, run, tree, shown, setRegrow: (v: number) => (regrow = v) };
}
const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-4);

test("woodcutting: a marked tree stands exactly where its builder put it, and only near trees draw", () => {
  const g = grove(), was = g.nodes.map((_, i) => g.tree(i));
  g.run(0.2);
  assert.ok(was.every((b, i) => near(b, g.tree(i))));
  assert.equal(g.shown(), 1);
  g.hero.x = MARK_RANGE + 20;
  g.run(0.1);
  assert.equal(g.w.root.visible, false);
});

test("woodcutting: each cut shows, then the tree falls, lies, goes, sprouts and stands again", () => {
  const g = grove(), id = g.nodes[0].id, whole = g.tree(0);
  g.run(0.1);
  g.state.set(id, 2);
  g.run(0.1, true);
  assert.equal(g.shown(), 3, "mark, cut and log");
  assert.ok(!near(whole, g.tree(0)), "the tree shudders");
  g.run(3.1); // a log waits this long for the next to join it
  assert.ok(near(whole, g.tree(0)), "and settles exactly");
  assert.equal(g.shown(), 2, "the log came to hand");
  g.state.set(id, 0);
  g.run(FALL_SECONDS - 0.4, true);
  assert.ok(Math.abs(g.tree(0)[5]) > 0.05, "still coming down, not gone");
  assert.equal(g.seen.landed, 0);
  g.run(0.6);
  assert.equal(g.seen.landed, 1);
  g.run(4);
  assert.ok(Math.abs(g.tree(0)[5]) < 1e-6, "the crown is gone");
  assert.equal(g.shown(), 1, "new growth on the stump");
  g.state.delete(id);
  g.run(0.2);
  assert.ok(g.tree(0)[5] > 0 && g.tree(0)[5] < whole[5]);
  g.run(3);
  assert.ok(near(whole, g.tree(0)));
  assert.equal(g.seen.landed, 1);
});

test("woodcutting: a model planted on a tree that can be felled is cleared away, however late it loads; its neighbours stay", () => {
  const g = grove(), home = (g.nodes[0] as unknown as { mesh: THREE.Object3D }).mesh.parent!;
  g.run(0.1);
  const put = (x: number) => { const o = new THREE.Group(); o.position.set(x, 1, 0); home.add(o); return o; };
  const on = put(200), beside = put(203);
  g.run(0.1);
  assert.equal(on.visible, false);
  assert.ok(beside.visible && g.nodes.every((n) => (n as unknown as { mesh: THREE.Object3D }).mesh.visible));
});

test("woodcutting: another player's log is left on the ground, and a tree already cut on arrival does not fall again", () => {
  const g = grove();
  g.state.set(g.nodes[1].id, 0);
  g.run(0.1);
  g.state.set(g.nodes[0].id, 2);
  g.run(3);
  assert.equal(g.shown(), 3, "their log still lies there");
  g.run(3);
  assert.equal(g.shown(), 2);
  g.hero.x = 200;
  g.run(2);
  assert.equal(g.seen.landed, 0);
});

type Inner = { logs: ({ hop: number; body: { x: number; y: number; z: number; size: number; asleep: boolean } } | null)[] };
const lying = (g: ReturnType<typeof grove>) => (g.w as unknown as Inner).logs.flatMap((l) => (l && l.hop < 0 ? [l.body] : []));
/** Fells the first tree as a player does: `gap` seconds from one cut to the next, each with the realm for a moment first. */
function chop(g: ReturnType<typeof grove>, gap: number) {
  g.run(0.1);
  for (let left = 2; left >= 0; left--) {
    g.run(0.15, true);
    g.state.set(g.nodes[0].id, left);
    g.run(0.05, true);
    if (left) g.run(gap - 0.2);
  }
}

for (const gap of [0.7, 0.9, 1.2, 1.6, 2.4]) test(`woodcutting: your own logs heap up while you chop every ${gap} s, then come to hand from the top`, () => {
  const g = grove();
  chop(g, gap);
  assert.equal(lying(g).length, 3, "all three are down together");
  g.run(2.6);
  const heap = lying(g), r = 0.12;
  assert.equal(heap.length, 3);
  assert.ok(heap.every((b) => b.asleep), "settled before any is taken");
  assert.ok(heap.some((b) => b.y - 1 > r * b.size * 1.4), "one lies up on the others");
  const top = heap.reduce((a, b) => (b.y > a.y ? b : a));
  g.run(0.45);
  assert.ok(lying(g).length < 3 && !lying(g).includes(top), "the top one goes first");
  g.run(1.2);
  assert.equal((g.w as unknown as Inner).logs.filter(Boolean).length, 0, "and all of them come");
});

test("woodcutting: your heap lies in front of you, inside the view, whichever way you face the tree", () => {
  for (let k = 0; k < 8; k++) {
    const g = grove(), ax = Math.cos(k * 0.785 + 0.1), az = Math.sin(k * 0.785 + 0.1);
    g.hero.x = ax * 1.6; g.hero.z = az * 1.6;
    chop(g, 0.9);
    g.run(2.5);
    for (const b of lying(g)) {
      const dx = b.x - g.hero.x, dz = b.z - g.hero.z, ahead = -(dx * ax + dz * az), aside = Math.abs(dz * ax - dx * az);
      assert.ok(Math.atan2(aside, ahead) < 0.88, `${(Math.atan2(aside, ahead) * 57.3).toFixed(0)} degrees to the side`);
    }
  }
});

test("woodcutting: with others felling all round, none of your own logs is lost from the heap", () => {
  const g = grove();
  g.nodes.slice(1, 4).forEach((n, i) => { n.x = 8 + i * 4; n.z = 6; });
  g.run(0.1);
  for (let left = 2; left >= 0; left--) {
    g.run(0.1, true);
    g.state.set(g.nodes[0].id, left);
    g.run(0.05, true);
    for (const n of g.nodes.slice(1, 4)) g.state.set(n.id, left);
    g.run(0.8);
  }
  assert.equal((g.w as unknown as { logs: ({ mine: boolean } | null)[] }).logs.filter((l) => l?.mine).length, 3);
});

test("woodcutting: walking off part-way brings your logs along", () => {
  const g = grove();
  g.run(0.1);
  g.state.set(g.nodes[0].id, 1);
  g.run(0.8, true);
  assert.equal(lying(g).length, 1);
  g.hero.x = 6;
  g.run(0.1, true);
  assert.equal(lying(g).length, 0);
  g.run(0.5);
  assert.equal((g.w as unknown as Inner).logs.filter(Boolean).length, 0);
});

test("woodcutting: leaving mid-fall puts the trees back as their builder has them", () => {
  const g = grove(), whole = g.tree(0);
  g.run(0.1);
  g.state.set(g.nodes[0].id, 2);
  g.run(0.1, true);
  g.w.update(0.03, undefined, () => 0, () => 0, g.hero, false);
  assert.ok(near(whole, g.tree(0)));
  assert.equal(g.w.root.visible, false);
});

test("woodcutting: the fall only goes over, and paint and cut sit just proud of the trunk", () => {
  for (let t = 0; t < FALL_SECONDS; t += 0.05) assert.ok(fallAngle(t + 0.05) >= fallAngle(t));
  assert.ok(fallAngle(9) < Math.PI / 2);
  const trunk = new THREE.Mesh(treeGeo("young", 47).trunk, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
  for (const g of [markGeo([1, 1, 1]), notchGeo()]) {
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i), c = new THREE.Vector3(-0.0125 * v.y, v.y, 0.0155 * v.y);
      ray.set(c, v.clone().sub(c).normalize());
      const gap = v.distanceTo(c) - Math.max(...ray.intersectObject(trunk).map((h) => h.distance));
      assert.ok(gap > 0.001 && gap < 0.05, `gap ${gap}`);
    }
  }
});

test("Low: a rock to gather shrinks away in the distance and is whole again up close, whatever its count did to its size", () => {
  const body = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshBasicMaterial()), holder = new THREE.Group();
  holder.add(body);
  holder.scale.setScalar(0.35); // spent: the game sizes the holder
  const node = { id: "stone", tier: 0, x: 0, y: 0, z: 0, max: 3, mesh: holder };
  const w = new Woodcutting({ burst() {}, landed() {} });
  const at = (x: number) => { w.update(1 / 30, [node], () => 3, () => 0, { x, y: 0, z: 0 }, false); return body.visible ? body.scale.x : 0; };
  setLowTierModels(() => true);
  try {
    const list = [node];
    const walk = (x: number) => { w.update(1 / 30, list, () => 3, () => 0, { x, y: 0, z: 0 }, false); return body.visible ? body.scale.x : 0; };
    assert.equal(walk(GATHER_SIGHT * 1.1), 0);
    let was = 0;
    for (let x = GATHER_SIGHT * 1.1; x > 2; x -= 0.25) { const now = walk(x); assert.ok(now - was < 0.05 && now >= was); was = now; }
    assert.equal(was, 1);
    assert.equal(holder.scale.x, 0.35);
    assert.ok(gatherSize(60, 2) > gatherSize(60, 1), "bigger ones show from further off");
  } finally {
    setLowTierModels(() => false);
  }
  assert.equal(at(500), 1, "other tiers always show it");
});

test("woodcutting: new growth sprouts, only gains height while the tree is away, and gives way without a jump", () => {
  let was = 0, fell = 0, regrow = 75, seen = false;
  const step = (now: number) => { assert.ok(Math.abs(now - was) < 0.06, `${was} to ${now}`); was = now; };
  for (; regrow > 0; regrow -= 1 / 30, fell += 1 / 30) {
    const now = newGrowth(false, fell, 99, regrow);
    if (fell < FALL_SECONDS + 4) assert.equal(now, 0, "not while the felled tree lies there");
    assert.ok(now >= was - 1e-9);
    seen ||= now > 0;
    step(now);
  }
  assert.ok(seen && was > 0.98);
  for (let rise = 0; rise < 2.6; rise += 1 / 30) { const now = newGrowth(true, fell, rise, 0); assert.ok(now <= was + 0.02); step(now); }
  assert.equal(newGrowth(true, 99, 99, 0), 0, "none under a standing tree");
  assert.ok(newGrowth(false, 99, 99, 30) > newGrowth(false, 99, 99, 60), "someone who walks up later sees how far along it is");
  const g = seedlingGeo();
  g.computeBoundingBox();
  assert.ok(g.boundingBox!.min.y === 0 && Math.abs(g.boundingBox!.max.y - 1) < 1e-6);
});

test("woodcutting: wind takes new growth and the loose ends of the cloth, never the trunk's paint or the cut", () => {
  const flex = (g: THREE.BufferGeometry) => [...g.getAttribute("aFlex").array as Float32Array];
  assert.ok(flex(notchGeo()).every((f) => f === 0));
  const mark = markGeo([1, 1, 1]), loose = flex(mark).filter((f) => f !== 0);
  assert.ok(loose.length === 8 && loose.every((f) => f === -1), "two corners of each of the four tails");
  const g = seedlingGeo(), y = g.getAttribute("position");
  flex(g).forEach((f, i) => assert.ok(Math.abs(f - y.getY(i)) < 1e-6, "rooted, and freer the higher it is"));
});
