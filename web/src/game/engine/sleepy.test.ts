import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { PoseClock, sleepWhenHidden } from "./sleepy.ts";

/** scene > land > body > skinned mesh > bone > hand, with a frozen thing on the land; `sleepy` or as three makes them */
function world(sleepy: boolean) {
  const scene = new THREE.Scene(), land = new THREE.Group(), body = new THREE.Group();
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const bone = new THREE.Bone(), hand = new THREE.Object3D(), frozen = new THREE.Object3D();
  scene.add(land.add(body.add(mesh.add(bone.add(hand)), frozen)));
  land.position.set(3, 0, 1);
  body.position.set(0, 2, 0);
  bone.position.y = 1;
  hand.position.x = 0.5;
  frozen.position.z = 4;
  frozen.updateMatrix();
  frozen.matrixAutoUpdate = false;
  scene.updateMatrixWorld();
  mesh.bind(new THREE.Skeleton([bone]));
  if (sleepy) for (const o of [land, body, mesh]) sleepWhenHidden(o);
  return { scene, land, body, mesh, bone, hand, frozen };
}
type World = ReturnType<typeof world>;

const same = (a: World, b: World, why: string) => {
  for (const k of Object.keys(a) as (keyof World)[]) assert.deepEqual(a[k].matrixWorld.elements, b[k].matrixWorld.elements, `${k}: ${why}`);
  assert.deepEqual(a.mesh.bindMatrixInverse.elements, b.mesh.bindMatrixInverse.elements, `the skin's inverse: ${why}`);
};
const both = (a: World, b: World, act: (w: World) => void) => { act(a); act(b); };

test("shown again, a hidden body stands exactly where a plain one does", () => {
  const plain = world(false), sleepy = world(true);
  for (const hide of ["body", "mesh", "land"] as const) {
    both(plain, sleepy, (w) => {
      w[hide].visible = false;
      w.scene.updateMatrixWorld();
      // moved while hidden: its parent, itself, a bone
      w.land.position.x += 5;
      w.body.rotation.y += 0.7;
      w.scene.updateMatrixWorld();
      w.bone.rotation.z += 0.4;
      w.scene.updateMatrixWorld();
      w[hide].visible = true;
      w.scene.updateMatrixWorld();
    });
    same(plain, sleepy, `${hide} hidden and shown`);
  }
  both(plain, sleepy, (w) => { w.bone.rotation.x = 1; w.scene.updateMatrixWorld(); });
  same(plain, sleepy, "and moving on from there");
});

test("shown again under parents that no longer change, it still catches up", () => {
  const plain = world(false), sleepy = world(true);
  both(plain, sleepy, (w) => {
    w.body.visible = false;
    w.land.position.set(9, 9, 9);
    w.scene.updateMatrixWorld();
    for (const o of [w.scene, w.land, w.body]) { o.updateMatrix(); o.matrixAutoUpdate = false; o.updateMatrixWorld(); }
    w.body.visible = true;
    w.scene.updateMatrixWorld();
  });
  same(plain, sleepy, "frozen parents");
});

test("while hidden nothing inside is worked out, yet asking where a part stands gives the right answer", () => {
  const plain = world(false), sleepy = world(true);
  let walked = 0;
  const walk = sleepy.bone.updateMatrixWorld;
  sleepy.bone.updateMatrixWorld = function (f) { walked++; walk.call(this, f); };
  both(plain, sleepy, (w) => {
    w.body.visible = false;
    w.land.position.set(-4, 1, 2);
    w.bone.rotation.y = 1.1;
    w.scene.updateMatrixWorld();
  });
  assert.equal(walked, 0);
  const where = (w: World) => w.hand.getWorldPosition(new THREE.Vector3()).toArray();
  assert.deepEqual(where(sleepy), where(plain));
  both(plain, sleepy, (w) => { w.land.position.z = 30; w.body.updateWorldMatrix(true, true); });
  assert.deepEqual(sleepy.hand.matrixWorld.elements, plain.hand.matrixWorld.elements);
  assert.deepEqual(sleepy.frozen.matrixWorld.elements, plain.frozen.matrixWorld.elements);
  // having asked must not make it forget the rest
  both(plain, sleepy, (w) => { w.land.position.z = 60; where(w); w.body.visible = true; w.scene.updateMatrixWorld(); });
  same(plain, sleepy, "asked, then shown");
});

test("a pose is moved on every frame in view, one in four out of it, and no time is lost", () => {
  const c = new PoseClock();
  for (let i = 0; i < 5; i++) assert.equal(c.due(1, true), 1);
  const out = Array.from({ length: 8 }, () => c.due(1, false));
  assert.equal(out.filter((d) => d !== null).length, 2);
  const spent = out.reduce<number>((t, d) => t + (d ?? 0), 0);
  assert.equal(spent + c.due(1, true)!, 9, "back in view it catches up at once");
  assert.equal(c.due(0, true), 0, "a still frame is still posed");
  const turns = Array.from({ length: 4 }, () => new PoseClock()).map((q) => [0, 1, 2, 3].findIndex(() => q.due(1, false) !== null));
  assert.deepEqual([...turns].sort(), [0, 1, 2, 3], "not all on the same frame");
});
