import assert from "node:assert/strict";
import { test } from "node:test";
import { Bone, BufferGeometry, Mesh, MeshBasicMaterial, Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3 } from "three";
import { ITEMS } from "../data/items.ts";
import { bowReach } from "../systems/combat/bow.ts";
import { fireMood } from "./bandit-fire.ts";
import { FireWarmth, RISE } from "./fire-warmth.ts";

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
  for (const [n, s] of [["Left", 1], ["Right", -1]] as const)
    bone(n + "Foot", bone(n + "Leg", bone(n + "UpLeg", bones.Hips, s * 0.1, -0.03), 0, -0.44), 0, -0.42);
  const tool = new Mesh(new BufferGeometry(), new MeshBasicMaterial());
  bones.RightHand.add(tool);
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
  return { g, bones, tool, truly: g.position.clone() };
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

const SEAT = { at: new Vector3(0, 0, -4), yaw: 0, hand: new Vector3(-0.05, 1.05, -3.6) };
function spit(...men: ReturnType<typeof man>[]) {
  const root = new Object3D(), warmth = new FireWarmth(FIRE, SEAT);
  root.add(...men.map((m) => m.g), warmth);
  let t = 0;
  const step = () => { warmth.tend(root, 1 / 30, t += 1 / 30); for (const m of men) m.g.position.copy(m.truly); };
  return { warmth, step, run(seconds: number) { for (let i = 0; i < seconds * 30; i++) { step(); root.updateMatrixWorld(); } } };
}

test("with nobody in reach one man sits at the spit, hips on the log, hand towards the crank, his weapon laid by", () => {
  const cook = man("cutthroat", 2, -5), other = man("ragged", -5, 1), far = man("hero", 34, 0), c = spit(cook, other, far);
  c.run(9);
  assert.ok(c.warmth.seated);
  assert.ok(cook.g.position.distanceTo(SEAT.at) < 1e-6);
  assert.ok(other.g.position.distanceTo(SEAT.at) > 5, "one man, one log");
  const hips = cook.bones.Hips.getWorldPosition(new Vector3()), hand = cook.bones.RightHand.getWorldPosition(new Vector3());
  assert.ok(Math.abs(hips.y - 0.47) < 0.02, `hips at ${hips.y}`);
  assert.ok(hand.distanceTo(SEAT.hand) < 0.03, `hand ${hand.distanceTo(SEAT.hand)} m from the crank`);
  for (const n of ["LeftFoot", "RightFoot"]) {
    const f = cook.bones[n].getWorldPosition(new Vector3());
    assert.ok(f.y > -0.06 && f.y < 0.2 && f.z > SEAT.at.z + 0.25, `${n} on the ground before him: ${f.toArray()}`);
  }
  assert.equal(cook.tool.visible, false);
});

test("he is back where he truly stands, armed, before anybody could shoot at him or lock on", () => {
  const cook = man("cutthroat", 4, -9), foe = man("hero", 34, 0), c = spit(cook, foe);
  c.run(9);
  assert.ok(c.warmth.seated);
  foe.truly.set(0, 0, RISE - 4.5);
  c.run(1.6);
  assert.equal(c.warmth.seated, false);
  assert.ok(cook.g.position.distanceTo(cook.truly) < 1e-6);
  assert.equal(cook.tool.visible, true);
  const reach = Math.max(...Object.values(ITEMS).filter((i) => i.family === "bow").map((i) => Math.max(bowReach(i, "light1"), bowReach(i, "heavy"))));
  assert.ok(reach > 10 && RISE > reach + 5 && RISE > 20, `the longest bow carries ${reach} m`);
});

test("the foe's own place, heading and pose are given back before he next moves; a fallen man is never moved", () => {
  const cook = man("cutthroat", 2, -5), c = spit(cook), hips = cook.bones.Hips.position.clone();
  cook.g.rotation.y = 0.7;
  c.run(2);
  assert.ok(c.warmth.seated, "nobody watching: he is there at once");
  c.step();
  assert.ok(cook.g.position.equals(cook.truly) && cook.g.rotation.y === 0.7 && hips.distanceTo(cook.bones.Hips.position) < 1e-9);
  cook.bones.Hips.position.y = 0.2;
  c.run(0.2);
  assert.ok(cook.g.position.equals(cook.truly));
});
