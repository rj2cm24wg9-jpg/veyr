import assert from "node:assert/strict";
import { test } from "node:test";
import { Bone, BufferGeometry, MeshBasicMaterial, Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3 } from "three";
import { fireMood } from "./bandit-fire.ts";
import { FireWarmth } from "./fire-warmth.ts";

const FIRE = new Vector3(0, 0.5, 0);
/** A body with the outlaws' bone names, arms at his sides. */
function man(name: string, x: number, z: number) {
  const g = new Object3D(), bones: Record<string, Bone> = {};
  const bone = (n: string, parent: Object3D, bx: number, y: number) => {
    const b = bones[n] = new Bone();
    b.name = "mixamorig" + n;
    b.position.set(bx, y, 0);
    parent.add(b);
    return b;
  };
  const spine = bone("Spine2", bone("Spine1", bone("Hips", g, 0, 0.95), 0, 0.25), 0, 0.2);
  for (const [n, s] of [["Left", 1], ["Right", -1]] as const)
    bone(n + "Hand", bone(n + "ForeArm", bone(n + "Arm", bone(n + "Shoulder", spine, s * 0.06, 0.05), s * 0.12, 0), 0, -0.28), 0, -0.26);
  // as in the game: the hidden stand-in from before the body loaded comes first
  const standIn = new SkinnedMesh(new BufferGeometry(), new MeshBasicMaterial()), arm = new Bone();
  arm.name = "armR";
  standIn.visible = false;
  g.add(standIn);
  standIn.bind(new Skeleton([arm]));
  const m = new MeshBasicMaterial();
  m.name = name;
  const skin = new SkinnedMesh(new BufferGeometry(), m);
  g.add(skin);
  skin.bind(new Skeleton(Object.values(bones)));
  g.position.set(x, 0, z);
  return { g, bones };
}
function camp(...men: ReturnType<typeof man>[]) {
  const root = new Object3D(), warmth = new FireWarmth(FIRE);
  root.add(...men.map((m) => m.g), warmth);
  let t = 0;
  return { warmth, run(seconds: number, live?: () => void) {
    for (let i = 0; i < seconds * 30; i++) { warmth.tend(root, 1 / 30, t += 1 / 30); live?.(); root.updateMatrixWorld(); }
  }, tend: () => warmth.tend(root, 1 / 30, t += 1 / 30) };
}
const facing = (g: Object3D) => new Vector3(0, 0, 1).applyQuaternion(g.quaternion).dot(FIRE.clone().sub(g.position).setY(0).normalize());

test("a bandit at his ease by the fire turns to it with both hands out", () => {
  const a = man("ragged", 4, 3), c = camp(a);
  a.g.rotation.y = 2.5;
  c.run(4, () => (a.g.rotation.y = 2.5));
  assert.equal(c.warmth.warming, 1);
  assert.ok(facing(a.g) > 0.99, `${facing(a.g)}`);
  const chest = a.bones.Spine2.getWorldPosition(new Vector3());
  for (const n of ["LeftHand", "RightHand"]) {
    const h = a.bones[n].getWorldPosition(new Vector3());
    assert.ok(Math.hypot(h.x, h.z) < Math.hypot(chest.x, chest.z) - 0.3, `${n} is held out to the fire`);
    assert.ok(h.y > 0.95 && h.y < 1.5, `${n} at ${h.y}`);
  }
});

test("his own pose and heading are given back before he next moves", () => {
  const a = man("bandit", 4, 3), c = camp(a), own = a.bones.LeftArm.quaternion.clone();
  a.g.rotation.y = 1;
  c.run(4, () => (a.g.rotation.y = 1));
  assert.ok(own.angleTo(a.bones.LeftArm.quaternion) > 0.3);
  c.tend();
  assert.ok(own.angleTo(a.bones.LeftArm.quaternion) < 1e-6);
  assert.equal(a.g.rotation.y, 1);
});

test("nobody warms his hands who is walking, down, far off, near a player, or no outlaw", () => {
  const cases: [string, ReturnType<typeof man>[], ((m: ReturnType<typeof man>) => void)?][] = [
    ["walking", [man("ragged", 4, 3)], (m) => (m.g.position.x = 4 + Math.sin((m.g.userData.i = (m.g.userData.i ?? 0) + 1) / 15))],
    ["down", [man("ragged", 4, 3)], (m) => m.bones.Hips.position.setY(0.2)],
    ["far off", [man("ragged", 9, 8)]],
    ["near a player", [man("ragged", 4, 3), man("hero", 12, 3)]],
    ["no outlaw", [man("villager", 4, 3)]],
  ];
  for (const [what, men, live] of cases) {
    const c = camp(...men), q = new Quaternion().copy(men[0].bones.LeftArm.quaternion);
    c.run(3, live && (() => live(men[0])));
    assert.equal(c.warmth.warming, 0, what);
    assert.ok(q.angleTo(men[0].bones.LeftArm.quaternion) < 1e-6, what);
  }
});

test("he drops it at once when someone comes near", () => {
  const a = man("packman", 4, 3), foe = man("hero", 25, 3), c = camp(a, foe);
  c.run(4);
  assert.equal(c.warmth.warming, 1);
  foe.g.position.x = 14;
  c.run(0.5);
  assert.equal(c.warmth.warming, 0);
});

test("the fire breathes, leaps and shivers, and never goes out or blinds", () => {
  let lo = 9, hi = 0, glowLo = 9, glowHi = 0;
  for (let t = 0; t < 120; t += 1 / 30) {
    const { burn, glow } = fireMood(t);
    lo = Math.min(lo, burn); hi = Math.max(hi, burn); glowLo = Math.min(glowLo, glow); glowHi = Math.max(glowHi, glow);
  }
  assert.ok(lo > 0.75 && hi > 1.25 && hi < 1.6, `burn ${lo} to ${hi}`);
  assert.ok(glowLo > 0.6 && glowHi < 1.4 && glowHi - glowLo > 0.3, `glow ${glowLo} to ${glowHi}`);
});
