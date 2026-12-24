import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { shared } from "./engine/kit.ts";
import { gustFront } from "./engine/wind.ts";
import { EARLY, LIMBS, SNAP, Windfall, limbGeo } from "./windfall.ts";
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

test("windfall: each gather takes one, the spent patch is bare, and gusts bring the next just before the realm allows it", () => {
  const g = wood();
  g.run(12);
  for (let i = 1; i <= 3; i++) {
    g.gather();
    g.run(1);
    assert.equal(g.count("lying"), LIMBS - i);
  }
  g.run(75 - EARLY - 3, () => assert.equal(g.count("falling", "lying"), 0, "nothing lies there that cannot be taken"));
  assert.ok(g.at.every((p) => p && p.y > 3), "the next hang ready");
  while (g.realm.left < 3) g.step();
  assert.equal(g.count("lying"), LIMBS, "all lie still by the time they can be taken");
  assert.equal(g.seen.drops, 1 + LIMBS);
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
