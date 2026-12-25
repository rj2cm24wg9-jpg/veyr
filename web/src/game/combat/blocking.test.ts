import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLB_HELD, weaponModel } from "../play/weapons.ts";
import { GuardView, GuardWatch, hangShield, parryLight, type GuardInput } from "./blocking.ts";

const DT = 1 / 60;
const up = (stam: number, action = "none"): GuardInput => ({ blocking: true, action, stam, maxStam: 100 });

test("a blow on a raised guard kicks it, and a bigger one kicks harder", () => {
  const kick = (cost: number) => {
    const w = new GuardWatch();
    assert.equal(w.step(up(100), 0, DT), null);
    assert.equal(w.step(up(100 - cost), 0, DT), "block");
    return w.kick;
  };
  assert.ok(kick(25) > kick(8));
  assert.ok(kick(100) <= 1.6);
});

test("stamina spent by a roll or a swing, or coming back, is not a blow", () => {
  const w = new GuardWatch();
  w.step(up(60), 0, DT);
  assert.equal(w.step(up(61), 0, DT), null);
  assert.equal(w.step(up(40, "dodge"), 0, DT), null);
  assert.equal(w.step(up(30, "light1"), 0, DT), null);
  assert.equal(w.step({ ...up(20), blocking: false }, 0, DT), null);
});

test("the guard breaks once, at no stamina, and is down for the stagger the rules give", () => {
  const w = new GuardWatch();
  w.step(up(6), 0, DT);
  const broke = { blocking: false, action: "hurt", stam: 0, maxStam: 100 };
  assert.equal(w.step(broke, 0, DT), "break");
  assert.ok(Math.abs(w.broken - 0.9) < 1e-9);
  assert.equal(w.step(broke, 0, DT), null);
  for (let t = 0; t < 1; t += DT) w.step({ ...broke, action: "none" }, 0, DT);
  assert.equal(w.broken, 0);
});

test("a parry opens the riposte for 0.8 s, and the answer closes it", () => {
  const w = new GuardWatch();
  w.step(up(100), 0, DT);
  assert.equal(w.step(up(100), 1, DT), "parry");
  assert.ok(Math.abs(w.open - 0.8) < 1e-9);
  assert.equal(w.step(up(100), 0.9, DT), null, "the pulse fading is not another parry");
  assert.ok(w.open > 0.7);
  w.step({ ...up(100, "light1"), blocking: false }, 0.8, DT);
  assert.equal(w.open, 0);
});

test("the arm tires only while the guard is up", () => {
  const w = new GuardWatch();
  for (let i = 0; i < 120; i++) w.step(up(90), 0, DT);
  assert.ok(w.tired < 0.01);
  for (let i = 0; i < 120; i++) w.step(up(8), 0, DT);
  assert.ok(w.tired > 0.8);
  for (let i = 0; i < 120; i++) w.step({ ...up(8), blocking: false }, 0, DT);
  assert.ok(w.tired < 0.01);
});

const rig = (shielded: boolean) => {
  const scene = new THREE.Scene(), left = new THREE.Group(), right = new THREE.Group(), weapon = new THREE.Group(), shield = new THREE.Group();
  if (shielded) shield.add(new THREE.Group());
  right.add(weapon); left.add(shield); scene.add(left, right);
  const view = new GuardView(scene, left, right, weapon, shield);
  const frame = (p: GuardInput, parry = 0) => {
    left.position.set(-0.36, -0.2, -0.49); left.rotation.set(-0.36, -0.32, -0.28);
    right.position.set(0.36, -0.2, -0.51); right.rotation.set(-0.56, 0.2, 0.18);
    view.pose(p, parry, DT, 0.36, 0, false);
  };
  return { left, right, view, frame };
};

test("raised, the shield stays under the eye line and clear of the sword, at rest nothing moves", () => {
  const { left, right, view, frame } = rig(true), shield = hangShield(left.children[0].children[0]);
  frame({ ...up(100), blocking: false });
  assert.equal(left.position.x, -0.36);
  assert.equal(right.position.x, 0.36);
  for (let i = 0; i < 60; i++) frame(up(100));
  left.updateMatrixWorld(true);
  const middle = shield.getWorldPosition(new THREE.Vector3());
  assert.ok(middle.y < -0.25 && middle.x < 0);
  assert.ok(middle.distanceTo(left.position) < 0.06, "the fist has the grip, in the middle of its back");
  assert.ok(new THREE.Vector3(0, 0, 1).transformDirection(shield.matrixWorld).z < -0.95, "its face is to the foe");
  assert.ok(right.position.x > 0.35);
  assert.equal(view.sparks.visible, false, "nothing drawn until a blow lands");
});

test("sparks fly on a blow, stop, and stay within the pool however many land", () => {
  const { view, frame } = rig(true);
  frame(up(100));
  frame(up(90));
  assert.ok(view.sparks.visible && view.sparks.count > 0);
  for (let i = 0; i < 20; i++) frame(up(100), i % 2);
  assert.ok(view.sparks.count <= view.sparks.instanceMatrix.count);
  for (let i = 0; i < 90; i++) frame({ ...up(100), blocking: false });
  assert.equal(view.sparks.visible, false);
});

test("with no shield the hands keep their own guard", () => {
  const { left, frame } = rig(false);
  for (let i = 0; i < 30; i++) frame(up(100));
  assert.equal(left.position.x, -0.36);
});

test("each shield the game can hand you is in view when raised, and leaves the foe's face clear", () => {
  const eye = new THREE.PerspectiveCamera(62, 16 / 9, 0.015, 5);
  eye.updateMatrixWorld(true);
  // the modelled ones as boxes, by the size of their files
  const modelled = Object.entries(GLB_HELD).filter(([, h]) => h.own === "suit").map(([id, h]) => {
    const file = readFileSync(new URL(`../../../public${h.url}`, import.meta.url)), g = JSON.parse(file.toString("utf8", 20, 20 + file.readUInt32LE(12))), { min, max } = g.accessors[g.meshes[0].primitives[0].attributes.POSITION];
    const box = new THREE.Mesh(new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]).translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2));
    box.position.set(...h.at);
    return [id + ".glb", new THREE.Group().add(box)] as const;
  });
  assert.equal(modelled.length, 6);
  for (const [id, model] of [...["shield", "arm_iron_shield", "arm_steel_kite", "arm_gi_shield"].map((id) => [id, weaponModel(id)] as const), ...modelled]) {
    const { left, frame } = rig(true);
    const disc = hangShield(model);
    left.children[0].add(disc);
    for (let i = 0; i < 60; i++) frame(up(100));
    left.updateMatrixWorld(true);
    const middle = disc.getWorldPosition(new THREE.Vector3()).project(eye);
    const box = new THREE.Box3().setFromObject(disc);
    const top = new THREE.Vector3(0, box.max.y, (box.min.z + box.max.z) / 2).project(eye);
    assert.ok(middle.y > -0.75 && middle.x > -0.8 && middle.x < 0, `${id}: middle at ${middle.x.toFixed(2)}, ${middle.y.toFixed(2)}`);
    assert.ok(top.y > -0.2 && top.y < 0.55, `${id}: top at ${top.y.toFixed(2)}`);
  }
});

test("the shield glints only while a block still counts as timed", () => {
  const at = (blockT: number, blocking = true) => parryLight({ ...up(100), blocking, blockT });
  assert.equal(at(0), 1);
  assert.ok(at(0.2) > 0);
  assert.equal(at(0.22), 0);
  assert.equal(at(0, false), 0);
  const { view, frame } = rig(true);
  frame({ ...up(100), blockT: 0.05 });
  assert.equal(view.sparks.count, 2);
  frame({ ...up(100), blockT: 0.5 });
  assert.equal(view.sparks.visible, false);
  const bare = rig(false);
  bare.frame({ ...up(100), blockT: 0.05 });
  assert.equal(bare.view.sparks.visible, false, "no shield, no glint");
});

test("the raised shield cracks as stamina runs out, and only then", () => {
  const { view, frame } = rig(true);
  const drawn = (stam: number, blocking = true) => {
    for (let i = 0; i < 90; i++) frame({ ...up(stam), blocking });
    return view.sparks.visible ? view.sparks.count : 0;
  };
  assert.equal(drawn(60), 0, "a sound guard shows nothing");
  const some = drawn(25), most = drawn(2);
  assert.ok(some > 0 && most > some, `${some} then ${most}`);
  assert.equal(drawn(2, false), 0, "lowered, the cracks are gone");
});

test("a broken guard burns ember for the length of the stagger, in the one draw and inside the pool", () => {
  for (const shielded of [true, false]) {
    const { view, frame } = rig(shielded);
    for (let i = 0; i < 30; i++) frame(up(6));
    const broke = { blocking: false, action: "hurt", stam: 0, maxStam: 100 };
    frame(broke);
    const pool = view.sparks.instanceMatrix.count, c = new THREE.Color();
    assert.ok(view.sparks.count > 20 && view.sparks.count <= pool, `${view.sparks.count} of ${pool}`);
    for (let i = 0; i < view.sparks.count; i++) {
      view.sparks.getColorAt(i, c);
      assert.ok(c.r > c.g * 1.5, "never the gold of a parry");
    }
    for (let i = 0; i < 45; i++) frame(broke);
    assert.ok(view.sparks.visible, "still burning at 0.75 s");
    for (let i = 0; i < 12; i++) frame({ ...broke, action: "none" });
    assert.equal(view.sparks.visible, false, "gone when you can move");
  }
});
