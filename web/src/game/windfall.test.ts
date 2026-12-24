import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { shared } from "./engine/kit.ts";
import { gustFront } from "./engine/wind.ts";
import { DROP, LIMBS, PROMPT, SNAP, Windfall, limbGeo } from "./windfall.ts";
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
