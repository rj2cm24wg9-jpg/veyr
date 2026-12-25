import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { shared } from "./engine/kit.ts";
import { WIND_DIR, gustFront } from "./engine/wind.ts";
import { bushesOf, kinOf } from "./look/grove.ts";
import { Woodland } from "./look/woodland.ts";
import { DROP, LEAD, LIMBS, PROMPT, SNAP, Windfall, crownsUpwind, limbGeo } from "./windfall.ts";
import { Woodcutting, type ChopTree } from "./woodcutting.ts";

const node = { id: "wood_0", kind: "wood", tier: 0, x: -9, y: 0, z: 35, max: 3 } as unknown as ChopTree;

/** The realm's side of it: a count, and a wait that puts the count back. */
function wood(start = 3) {
  const realm = { left: start, wait: start < 3 ? 75 : 0 }, seen = { drops: 0 }, hero = { x: -9, y: 0, z: 33 };
  const w = new Windfall(() => 0, { burst() {}, dropped: () => void seen.drops++ });
  const at: (THREE.Vector3 | null)[] = [];
  w.enter(node, () => realm.left);
  const step = (dt = 1 / 30) => {
    shared.time.value += dt;
    realm.wait = Math.max(0, realm.wait - dt);
    if (!realm.wait) realm.left = 3;
    return w.update(dt, () => realm.left, () => realm.wait, hero, () => 1, (i, m) => { at[i] = m && new THREE.Vector3().setFromMatrixPosition(m); });
  };
  const run = (s: number, each?: () => void) => { for (let t = 0; t < s; t += 1 / 30) { step(); each?.(); } };
  const count = (...states: string[]) => w.limbs.filter((l) => states.includes(l.state)).length;
  const gather = () => { realm.left--; realm.wait = 75; };
  return { w, realm, seen, hero, at, run, step, count, gather };
}
const calm = () => { while (gustFront(node.x, node.z, shared.time.value) > 0.05) shared.time.value += 0.05; };

test("windfall: a loose limb hangs in the calm and the first gust brings it down to lie still", () => {
  calm();
  const g = wood();
  g.step();
  assert.equal(g.count("lying"), 2);
  assert.ok(g.at.some((p) => p && p.y > 3), "one is up in the crown");
  let snapped = 0;
  g.run(12, () => { if (!snapped && g.count("falling")) snapped = gustFront(node.x, node.z, shared.time.value); });
  assert.ok(snapped >= SNAP, "it let go in a gust");
  assert.equal(g.seen.drops, 1);
  assert.equal(g.count("lying"), LIMBS);
  assert.ok(g.at.every((p) => p && p.y < 0.2));
});

test("windfall: with nobody near it waits for company", () => {
  const g = wood();
  g.hero.z = 0;
  g.run(20);
  assert.equal(g.count("lying"), 2);
});

test("windfall: each gather takes one, and the spent patch stays bare until the realm allows more", () => {
  const g = wood();
  g.run(12);
  for (let i = 1; i <= 3; i++) {
    g.gather();
    g.run(1);
    assert.equal(g.count("lying"), LIMBS - i);
  }
  g.run(75 - DROP - 3, () => assert.equal(g.count("falling", "lying"), 0));
  assert.ok(g.at.every((p) => p && p.y > 3), "the next hang ready");
});

test("windfall: the first new limb lands as the prompt comes up, never before it can be taken", () => {
  for (const [start, uneven] of [[0, 0], [1.7, 0], [3.1, 0.02], [4.4, 0.05], [5.2, 0.09]]) { // whatever the gusts and the frame rate
    shared.time.value = start;
    const g = wood(0);
    let n = 0;
    while (g.realm.left < 3) {
      assert.ok(g.at.every((p, i) => !p || p.y > g.w.limbs[i].y), "nothing on the ground while the wait lasts");
      assert.equal(g.seen.drops, 0);
      g.step(1 / 60 + uneven * (n++ % 3));
    }
    const first = g.w.limbs.find((l) => l.state === "falling")!, others = g.w.limbs.filter((l) => l !== first);
    assert.ok(first && !first.landed, "it is on its way down as the wait ends");
    let since = 0;
    while (!first.landed) { g.step(1 / 60); since += 1 / 60; }
    assert.ok(since >= 0.1 && since < PROMPT + 0.04, `it lands once the prompt is up, ${since.toFixed(2)} s on`);
    let snapped = 1;
    g.run(14, () => { if (others.some((l) => l.state === "falling" && l.t < 0.02)) snapped = Math.min(snapped, gustFront(node.x, node.z, shared.time.value)); });
    assert.ok(snapped >= SNAP && g.count("lying") === LIMBS, "gusts bring the other two");
  }
});

test("windfall: what lies there can always be taken, even if the realm lengthens the wait or time jumps", () => {
  const g = wood(0);
  g.realm.wait = DROP / 2;
  g.step();
  assert.equal(g.count("falling"), 1);
  g.realm.wait = 75;
  g.step();
  assert.equal(g.count("falling", "lying"), 0);
  g.step(80);
  assert.ok(g.realm.left === 3 && g.at.some((p) => p && p.y < 0.2), "back from a pause, one is already down");
});

test("windfall: there is always one on the ground to take, whoever takes the others and whenever", () => {
  for (const wait of [0, 0.3, 3, 12]) {
    const g = wood();
    g.run(wait);
    while (g.realm.left > 0) {
      g.gather();
      g.run(0.3);
      assert.ok(g.realm.left === 0 || g.count("falling", "lying") > 0);
      assert.ok(g.count("falling", "lying") <= g.realm.left);
    }
  }
  const spent = wood(0);
  spent.step();
  assert.equal(spent.count("lying"), 0, "someone arriving at a spent patch finds it bare");
});

test("windfall: the limbs take the log's place inside the woodcutting layer's one draw, and are light", () => {
  const body = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), mesh = new THREE.Group();
  mesh.add(body);
  const w = new Woodcutting({ burst() {}, landed() {} });
  w.update(1 / 30, [{ ...node, mesh }], () => 3, () => 0, { x: -9, y: 0, z: 33 }, false);
  assert.equal(body.visible, false);
  assert.equal(w.root.visible, true);
  assert.equal(Array.from({ length: w.root.instanceCount }, (_, i) => i).filter((i) => w.root.getVisibleAt(i)).length, LIMBS);
  assert.ok(limbGeo().index!.count / 3 < 170);
  w.update(1 / 30, [], () => 3, () => 0, { x: -9, y: 0, z: 33 }, false);
  assert.equal(w.root.visible, false, "gone with the zone");
});

/** A line of crowns running upwind from the tree, baked the way the wood is: a trunk at the atlas corner and leaves off it. */
function canopy() {
  const pos: number[] = [], uv: number[] = [], [wx, wz] = WIND_DIR;
  for (let up = 6; up <= 60; up += 6) for (const [y, u] of [[1, 0.012], [4, 0.012], [5, 0.3], [9, 0.3]])
    for (let i = 0; i < 4; i++) { pos.push(node.x - wx * up, y, node.z - wz * up); uv.push(u, u); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("aSway", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1));
  const wood = new THREE.Group(), mesh = new THREE.Group();
  wood.add(new THREE.Mesh(g), mesh);
  return { wood, node: { ...node, mesh } as unknown as ChopTree };
}

test("windfall: leaves come off the lowest boughs upwind, not off trunks, nor from the far side of the wood", () => {
  const at = crownsUpwind(canopy().wood, node.x, node.z, 0);
  assert.equal(at.length, 6);
  assert.ok(at.every((c) => c.y === 5));
});

test("windfall: a gust is seen crossing the wood, crown by crown towards the tree, before it brings a limb down", () => {
  calm();
  const { node: tree } = canopy(), puffs: { up: number; t: number; vx: number; vz: number }[] = [];
  const w = new Windfall(() => 0, { burst: (...a) => { const o = a[8] as { vx?: number; vz?: number }; if (o.vx) puffs.push({ up: Math.round(-((a[1] - node.x) * WIND_DIR[0] + (a[3] - node.z) * WIND_DIR[1])), t: shared.time.value, vx: o.vx, vz: o.vz! }); } });
  const run = (hero: { x: number; y: number; z: number }) => { shared.time.value += 1 / 30; w.update(1 / 30, () => 3, () => 0, hero, () => 1, () => {}); };
  w.enter(tree, () => 3);
  for (let i = 0; i < 300; i++) run({ x: 200, y: 0, z: 0 });
  assert.equal(puffs.length, 0, "nobody there to see it");
  calm();
  const hero = { x: node.x, y: 0, z: node.z - 3 };
  let fell = 0;
  for (let i = 0; i < 600 && !fell; i++) { run(hero); if (w.limbs.some((l) => l.state === "falling")) fell = shared.time.value; }
  assert.ok(fell, "it did bring one down");
  const last = puffs.filter((q) => q.t <= fell && q.t > fell - 4.5 && q.up >= 6).sort((a, b) => a.t - b.t);
  // a ripple rides on the gust, so two crowns side by side may trade places; the front itself only ever comes nearer
  for (const a of last) for (const b of last) if (a.up - b.up >= 12) assert.ok(a.t < b.t, `the crown ${a.up} m off goes before the one at ${b.up} m`);
  assert.ok(last.length >= 5 && fell - last[0].t > 2, `seen ${(fell - last[0].t).toFixed(1)} s ahead`);
  assert.ok(puffs.every((q) => q.vx * WIND_DIR[0] + q.vz * WIND_DIR[1] > 0), "blown downwind");
});

test("windfall: walking up in the middle of a gust, the limb waits for the next, which can be seen to come", () => {
  while (gustFront(node.x, node.z, shared.time.value) < 0.9 * SNAP + 0.1) shared.time.value += 0.02;
  const g = wood();
  let t = 0;
  while (g.count("falling") === 0 && t < 30) { g.step(); t += 1 / 30; }
  assert.ok(t >= LEAD && t < 20, `${t.toFixed(1)} s`);
});

test("windfall: the tree leans downwind with the gust, stands up again in the calm, and is left as it was planted", () => {
  calm();
  const { wood, node: tree } = canopy(), model = new THREE.Group();
  const w = new Windfall(() => 0, { burst() {} }), hero = { x: node.x, y: 0, z: node.z - 3 }, top = new THREE.Vector3();
  let least = 9, most = -9, inGust = 0, was = 0, fastest = 0;
  const step = () => { shared.time.value += 1 / 30; w.update(1 / 30, () => 3, () => 0, hero, () => 1, () => {}); };
  w.enter(tree, () => 3);
  step(); // its model has yet to load
  model.position.set(node.x, 0, node.z);
  model.rotation.y = 1.1;
  const planted = model.quaternion.clone();
  wood.add(model);
  for (let i = 0; i < 1200; i++) {
    step();
    top.set(0, 1, 0).applyQuaternion(model.quaternion);
    const over = top.x * WIND_DIR[0] + top.z * WIND_DIR[1];
    assert.ok(Math.abs(top.x * WIND_DIR[1] - top.z * WIND_DIR[0]) < 1e-6, "straight downwind");
    if (i) fastest = Math.max(fastest, Math.abs(over - was));
    was = over;
    least = Math.min(least, over);
    if (over > most) { most = over; inGust = gustFront(node.x, node.z, shared.time.value); }
  }
  assert.ok(most > 0.035 && most < 0.11, `leans ${most.toFixed(3)}`);
  assert.ok(inGust > 0.4 && least < 0.02, "in the gust, not in the calm");
  assert.ok(fastest < 0.01, "never jerks");
  w.enter(null, () => 0);
  assert.ok(model.quaternion.angleTo(planted) < 1e-6);
});

/** The patch with everything it asks of the game kept: puffs, rustles and where each limb is drawn. */
function watched(at: ChopTree = node as unknown as ChopTree) {
  const seen = { left: 3, wait: 0, puffs: [] as { t: number; n: number; y: number; blown: boolean }[], heard: [] as { t: number; loud: number }[], drawn: [] as (THREE.Matrix4 | null)[] };
  const hero = { x: node.x, y: 0, z: node.z - 2 };
  const w = new Windfall(() => 0, {
    burst: (...a) => { seen.puffs.push({ t: shared.time.value, n: a[0], y: a[2], blown: !!(a[8] as { vx?: number })?.vx }); },
    rustle: (_at, loud) => { seen.heard.push({ t: shared.time.value, loud }); },
  });
  w.enter(at, () => seen.left);
  const step = () => {
    shared.time.value += 1 / 60;
    seen.wait = Math.max(0, seen.wait - 1 / 60);
    if (!seen.left && !seen.wait) seen.left = 3;
    w.update(1 / 60, () => seen.left, () => seen.wait, hero, () => 1, (i, m) => { seen.drawn[i] = m && m.clone(); });
  };
  return { w, seen, hero, step };
}
const tells = (g: ReturnType<typeof watched>, fell: number) => g.seen.heard.filter((h) => h.t < fell - 0.01 && h.t > fell - LEAD - 0.1);

test("windfall: the limb a gust will bring down counts the last three seconds, and tears further on each", () => {
  calm();
  const g = watched();
  let fell = 0, was = 0;
  for (let i = 0; i < 1500 && !fell; i++) {
    const hung = g.w.limbs[2].slip;
    g.step();
    if (g.w.limbs[2].state === "falling") fell = shared.time.value;
    else { assert.ok(Math.abs(g.w.limbs[2].slip - hung) < 0.03, "no jump"); was = g.w.limbs[2].slip; }
  }
  assert.ok(fell && was > 0.9, `hung by a thread at the end: ${was.toFixed(2)}`);
  const t = tells(g, fell);
  assert.equal(t.length, 3);
  t.forEach((h, i) => { assert.ok(Math.abs(fell - h.t - (3 - i)) < 0.12, `${(fell - h.t).toFixed(2)} s before`); assert.ok(!i || h.loud > t[i - 1].loud, "louder each time"); });
});

test("windfall: it counts down the realm's wait as well, and says nothing while there is nothing to come", () => {
  calm();
  const g = watched();
  g.seen.left = 0; g.seen.wait = 12;
  let fell = 0;
  g.step();
  g.seen.heard.length = 0;
  for (let i = 0; i < 900 && !fell; i++) { g.step(); if (g.w.limbs.some((l) => l.state === "falling")) fell = shared.time.value; }
  assert.equal(tells(g, fell).length, 3);
  assert.equal(g.seen.heard.length, 3);
  // two to take and both of them down: the gusts go by
  calm();
  const h = watched();
  h.seen.left = 2;
  h.w.enter(node as unknown as ChopTree, () => 2);
  for (let i = 0; i < 1500; i++) h.step();
  assert.equal(h.seen.heard.length, 0);
  assert.ok(h.w.limbs.every((l) => l.slip === 0));
});

test("windfall: from a gust under way or too far off there is no count, and a limb let be hangs as it did", () => {
  calm();
  const g = watched();
  while (g.w.limbs[2].slip < 0.5) g.step();
  g.hero.z -= 20;
  g.seen.heard.length = 0;
  for (let i = 0; i < 600; i++) g.step();
  assert.equal(g.w.limbs[2].state, "crown");
  assert.equal(g.w.limbs[2].slip, 0);
  assert.equal(g.seen.heard.length, 0);
});

test("windfall: taking one shakes its leaves off and the heap with it, which then lies as it lay", () => {
  calm();
  const g = watched();
  g.step();
  const lay = g.w.limbs.map((l, i) => (l.state === "lying" ? g.seen.drawn[i]!.clone() : null));
  g.seen.puffs.length = g.seen.heard.length = 0;
  g.seen.left = 2;
  g.step();
  const hand = g.w.limbs.findIndex((l) => l.state === "hand"), other = lay.findIndex((l, i) => l && i !== hand);
  assert.ok(hand >= 0 && g.seen.puffs.filter((q) => !q.blown).length === 3);
  assert.deepEqual(g.seen.heard.map((h) => h.loud), [1]);
  let moved = 0;
  const off = () => Math.max(...g.seen.drawn[other]!.elements.map((e, i) => Math.abs(e - lay[other]!.elements[i])));
  for (let i = 0; i < 60; i++) { g.step(); moved = Math.max(moved, off()); }
  assert.ok(moved > 0.04, `stirred ${moved.toFixed(3)}`);
  assert.ok(off() < 1e-6, "and lies still");
});

test("windfall: an emptied patch says so at once, and how far on it is, only to someone there", () => {
  calm();
  const g = watched(), tones: { t: number; tone: number }[] = [];
  const fx = (g.w as unknown as { fx: { burst: (...a: unknown[]) => void } }).fx, was = fx.burst;
  fx.burst = (...a) => { was(...a); if (g.seen.puffs.at(-1)!.y === 1.1) tones.push({ t: shared.time.value, tone: a[5] as number }); };
  g.step();
  g.seen.left = 0; g.seen.wait = 75;
  const from = shared.time.value;
  let was2 = 0;
  while (g.seen.wait > LEAD + 1) {
    g.step();
    const hung = Math.max(...g.w.limbs.map((l) => (l.state === "crown" ? l.grown : 0)));
    if (shared.time.value - from > 2) assert.ok(hung >= 0.3, "new limbs show in the crown");
    assert.ok(hung - was2 < 0.05, "and never pop out");
    was2 = hung;
  }
  assert.ok(tones.filter((q) => q.t - from < 1.6).length >= 7, "a shower as the last one goes");
  const after = tones.filter((q) => q.t - from > 2), gaps = after.slice(1).map((q, i) => q.t - after[i].t);
  assert.ok(gaps[0] < 1.2 && gaps.at(-1)! < 0.5 && gaps.every((v, i) => !i || v <= gaps[i - 1] + 0.02), `${gaps[0].toFixed(2)} s apart, then ${gaps.at(-1)!.toFixed(2)}`);
  assert.equal(new Set(after.map((q) => q.tone)).size, 3, "straw, gold, copper");
  assert.ok(after.every((q, i) => !i || q.tone === after[i - 1].tone || !after.slice(0, i - 1).some((o) => o.tone === q.tone)), "and never back");
  const h = watched();
  h.hero.z -= 25; h.seen.left = 0; h.seen.wait = 60;
  h.w.enter(node as unknown as ChopTree, () => 0);
  for (let i = 0; i < 1800; i++) h.step();
  assert.equal(h.seen.puffs.filter((q) => !q.blown).length, 0);
});

test("windfall: above Low, where the wood is one batch of whole plants, the crowns upwind are found too", () => {
  const forest = new Woodland(64, 340), root = new THREE.Group(), [wx, wz] = WIND_DIR, mat = new THREE.MeshStandardMaterial(), sway = { from: 3, scale: 6 };
  for (let up = 6; up <= 60; up += 6) {
    forest.add("tree", mat, kinOf("oak")[0][0], node.x - wx * up, 0, node.z - wz * up, up, 1, 1, false, sway);
    forest.add("tree", mat, kinOf("oak")[0][0], node.x + wx * up, 0, node.z + wz * up, up, 1, 1, false, sway); // down the wind
    forest.add("bush", mat, bushesOf()[0][0], node.x - wx * (up + 3), 0, node.z - wz * (up + 3), up);
  }
  forest.build(root);
  const at = crownsUpwind(root, node.x, node.z, 0);
  assert.equal(at.length, crownsUpwind(canopy().wood, node.x, node.z, 0).length);
  assert.ok(at.every((c) => c.y > 3 && (c.x - node.x) * wx + (c.z - node.z) * wz < 0), "in the crowns, and all of them upwind");
});
