import assert from "node:assert/strict";
import { test } from "node:test";
import { Bone, BufferGeometry, Mesh, MeshBasicMaterial, Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3 } from "three";
import { MOB_SPAWNS } from "../data/world.ts";
import { ITEMS } from "../data/items.ts";
import { bowReach } from "../systems/combat/bow.ts";
import { buildBanditSpit } from "./bandit-spit.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";
import { buildBanditFire, fireFed, fireMood } from "./bandit-fire.ts";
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

const looking = (g: Object3D, at: Vector3) => new Vector3(0, 0, 1).applyQuaternion(g.quaternion).dot(at.clone().sub(g.position).setY(0).normalize());

test("the toll bell: whoever is about looks out to it, blade up, and then goes back to the fire", () => {
  const near = man("ragged", 4, 3), out = man("bandit", -3, 12), bell = new Vector3(-26, 2, 4), ringer = man("hero", -27, 4), c = camp(near, out, ringer);
  c.run(4);
  assert.equal(c.warmth.warming, 1);
  c.warmth.hear(bell, 7);
  c.run(3);
  assert.equal(c.warmth.heeding, 2, "by the fire and away from it");
  assert.equal(c.warmth.warming, 0);
  for (const m of [near, out]) {
    assert.ok(looking(m.g, bell) > 0.99, `${looking(m.g, bell)}`);
    assert.ok(m.bones.RightHand.getWorldPosition(new Vector3()).y > 1.75, "his hand is over his head");
  }
  c.run(12);
  assert.equal(c.warmth.heeding, 0);
  assert.equal(c.warmth.warming, 1);
  assert.ok(facing(near.g) > 0.99);
  c.tend();
  assert.ok(near.bones.RightArm.quaternion.angleTo(new Quaternion()) < 1e-6 && near.g.rotation.y === 0, "and what the game gave him is his again");
});

test("nobody heeds a bell with a foe in reach, or fallen; and one who walks goes on the way he was going", () => {
  const busy = man("ragged", 4, 3), foe = man("hero", 12, 3), c = camp(busy, foe), bell = new Vector3(-26, 2, 4);
  c.warmth.hear(bell, 7);
  c.run(3);
  assert.equal(c.warmth.heeding, 0);
  const fallen = man("bandit", 4, 3), d = camp(fallen);
  fallen.bones.Hips.position.y = 0.2;
  d.warmth.hear(bell, 7);
  d.run(3);
  assert.equal(d.warmth.heeding, 0);
  const walker = man("bandit", 4, 3), e = camp(walker);
  e.warmth.hear(bell, 7);
  // as the game does: his place is its to give, each frame
  let z = 3;
  e.run(3, () => { walker.g.position.z = z += 1.2 / 30; walker.g.rotation.y = 0; });
  assert.equal(e.warmth.heeding, 1);
  assert.ok(Math.abs(walker.g.rotation.y) < 0.01, `${walker.g.rotation.y}`);
});

test("an armful of wood: nothing at first, then a blaze, then as it was", () => {
  assert.equal(fireFed(0), 0);
  assert.equal(fireFed(Infinity), 0);
  assert.equal(fireFed(3), 1);
  assert.equal(fireFed(9), 0);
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

const SEAT = { at: new Vector3(0, 0, -4), yaw: 0, hand: new Vector3(-0.05, 1.05, -3.6), home: new Vector3(3, 0, -7) };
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

test("his hand stays on the crank of the camp's own spit all the way round", () => {
  const root = new Object3D(), frame = { at: (x: number, y: number, z: number) => new Vector3(x, y, z - 2.7) } as Frame;
  const spit = buildBanditSpit((() => {}) as typeof Put, { glows: [] } as unknown as Ctx, frame, new MeshBasicMaterial(), new Vector3(3, 0, -7), () => new Promise(() => {}));
  const cook = man("cutthroat", 2, -5), warmth = new FireWarmth(FIRE, spit.seat), hand = new Vector3();
  root.add(cook.g, warmth);
  let worst = 0, low = 9, high = 0;
  for (let i = 1; i < 240; i++) {
    spit.turn(root, i / 30);
    warmth.tend(root, 1 / 30, i / 30);
    cook.g.position.copy(cook.truly);
    root.updateMatrixWorld();
    if (i < 20) continue;
    cook.bones.RightHand.getWorldPosition(hand);
    worst = Math.max(worst, hand.distanceTo(spit.seat.hand));
    low = Math.min(low, hand.y);
    high = Math.max(high, hand.y);
  }
  assert.ok(warmth.seated && worst < 0.03, `${worst} m off at the worst`);
  assert.ok(high - low > 0.2, "and it goes round with it");
});

test("the log is for the man who belongs by it, though another's body loads first and stands nearer", () => {
  const root = new Object3D(), warmth = new FireWarmth(FIRE, SEAT), other = man("bandit", -2, -5), cook = man("ragged", 6, -8);
  root.add(other.g, warmth);
  const run = () => { for (let i = 1; i < 60; i++) { warmth.tend(root, 1 / 30, i / 30); root.updateMatrixWorld(); } };
  run();
  assert.equal(warmth.seated, false);
  root.add(cook.g);
  run();
  assert.ok(warmth.seated && cook.g.position.distanceTo(SEAT.at) < 1e-6 && other.g.position.distanceTo(SEAT.at) > 1);
});

test("of the camp's five only one ever strolls where the turner belongs", () => {
  const camp = MOB_SPAWNS.filter((m) => m[1] === "bandit" && m[4] === "kingdom" && Math.hypot(m[2] - 91.6, m[3] + 79.4) < 20), kb2 = camp.find((m) => m[0] === "kb2")!;
  assert.equal(camp.length, 5);
  for (const m of camp) if (m !== kb2) assert.ok(Math.hypot(m[2] - kb2[2], m[3] - kb2[3]) - 4 > 4.4, `${m[0]}`);
});

const LOG = { at: new Vector3(0.5, 0, 2), yaw: Math.PI };
function log(...men: ReturnType<typeof man>[]) {
  const root = new Object3D(), warmth = new FireWarmth(FIRE, null, [LOG]);
  root.add(...men.map((m) => m.g), warmth);
  let t = 0;
  const step = () => warmth.tend(root, 1 / 30, t += 1 / 30);
  return { warmth, step, run(seconds: number) { for (let i = 0; i < seconds * 30; i++) { step(); root.updateMatrixWorld(); } } };
}

test("a player on the log's place is drawn sitting, hands out, weapon laid by, for everyone who sees the body", () => {
  const p = man("hero", LOG.at.x, LOG.at.z), c = log(p);
  p.g.rotation.y = LOG.yaw;
  c.run(2);
  const at = (n: string) => p.bones[n].getWorldPosition(new Vector3());
  assert.ok(Math.abs(at("Hips").y - 0.47) < 0.02, `hips at ${at("Hips").y}`);
  for (const n of ["LeftFoot", "RightFoot"]) assert.ok(at(n).y > -0.06 && at(n).y < 0.2 && at(n).z < LOG.at.z - 0.25, `${n} ${at(n).toArray()}`);
  for (const n of ["LeftHand", "RightHand"]) assert.ok(at(n).z < LOG.at.z - 0.35 && at(n).y > 0.6, `${n} ${at(n).toArray()}`);
  assert.equal(p.tool.visible, false);
  assert.ok(p.g.position.equals(p.truly) && p.g.rotation.y === LOG.yaw, "posed, never moved");
  // he walks off: the game's own step is never undone
  c.step();
  assert.equal(p.tool.visible, true);
  assert.ok(Math.abs(p.bones.Hips.position.y - 0.95) < 1e-6);
  p.g.position.x += 1;
  c.run(0.5);
  assert.equal(p.g.position.x, LOG.at.x + 1);
  assert.ok(Math.abs(at("Hips").y - 0.95) < 1e-6);
});

test("nobody sits who merely stands by the log or looks away from the fire", () => {
  for (const [x, yaw] of [[LOG.at.x + 0.1, LOG.yaw], [LOG.at.x, LOG.yaw + 0.2]]) {
    const p = man("hero", x, LOG.at.z), c = log(p);
    p.g.rotation.y = yaw;
    c.run(1);
    assert.ok(Math.abs(p.bones.Hips.getWorldPosition(new Vector3()).y - 0.95) < 1e-6);
  }
});

test("a bandit on his feet is a danger to a sitter, a fallen one is not", () => {
  const b = man("bandit", 6, 0), c = log(b);
  c.run(0.1);
  assert.ok(c.warmth.foe(FIRE, 14));
  assert.equal(c.warmth.foe(FIRE, 5), false);
  c.step();
  b.bones.Hips.position.y = 0.2;
  assert.equal(c.warmth.foe(FIRE, 14), false);
});

test("until every bandit of the camp is known by his own body, the fire is not safe to rest at", () => {
  const root = new Object3D(), ctx = { glows: [], fires: [], smoke: [], lamps: [] } as unknown as Ctx;
  const fire = buildBanditFire((() => {}) as typeof Put, ctx, { at: (x: number, y: number, z: number) => new Vector3(x, y, z) } as Frame, null, [], 2);
  let t = 0;
  const wait = () => { for (let i = 0; i < 20; i++) { fire.tend(root, 1 / 30, t += 1 / 30); root.updateMatrixWorld(); } fire.tend(root, 1 / 30, t += 1 / 30); };
  const danger = () => fire.foe(FIRE, 14);
  assert.ok(danger(), "before the first look");
  const a = man("ragged", 3, 3), unloaded = man("stand-in", 6, 0);
  a.bones.Hips.position.y = 0.2;
  root.add(a.g, unloaded.g);
  wait();
  assert.ok(danger(), "one has fallen, the other's body has not loaded");
  root.remove(unloaded.g);
  const b = man("bandit", 6, 0);
  root.add(b.g);
  wait();
  assert.ok(danger(), "known, and on his feet");
  b.bones.Hips.position.y = 0.2;
  assert.equal(danger(), false);
  b.g.position.x = 60;
  wait();
  assert.equal(danger(), false, "one who fell far off still counts as known");
  root.remove(b.g);
  wait();
  assert.ok(danger(), "taken out of the world: the camp is not known again until he is back");
});

test("the turner leaves the crank when the bell goes, though nobody is near, and sits down to it again", () => {
  const cook = man("cutthroat", 2, -5), c = spit(cook, man("hero", 34, 0));
  c.run(10);
  assert.ok(c.warmth.seated);
  c.warmth.hear(new Vector3(33, 2, 0), 7);
  c.run(3);
  assert.ok(!c.warmth.seated && cook.g.position.distanceTo(cook.truly) < 0.01, "on his feet, where he truly is");
  assert.equal(c.warmth.heeding, 1);
  c.run(20);
  assert.ok(c.warmth.seated);
});

test("he who rang turns back: the blades go down at once", () => {
  const near = man("ragged", 4, 3), c = camp(near, man("hero", -27, 4));
  c.run(2);
  c.warmth.hear(new Vector3(-26, 2, 4), 7);
  c.run(2);
  assert.equal(c.warmth.heeding, 1);
  c.warmth.hush();
  c.run(1);
  assert.equal(c.warmth.heeding, 0);
});

test("struck down where he sits, by an animation that writes only what changes, he is down for good and nobody is left standing", () => {
  const cook = man("cutthroat", 2, -5), c = spit(cook, man("hero", 34, 0)), at = new Vector3(), up = cook.bones.Hips.position.y;
  c.run(10);
  assert.ok(c.warmth.seated);
  c.step();
  assert.ok(c.warmth.foe(at, 20));
  // the game's order: the foes move and pose, and then the zone is tended
  for (let i = 1; i <= 10; i++) {
    cook.bones.Hips.position.y = up + (0.2 - up) * (i / 10);
    c.run(1 / 30);
  }
  c.run(2);
  assert.ok(!c.warmth.seated);
  c.step();
  assert.ok(Math.abs(cook.bones.Hips.position.y - 0.2) < 1e-6, `${cook.bones.Hips.position.y}`);
  assert.ok(!c.warmth.foe(at, 20));
});

test("one who warms himself and then walks off is not pulled back a step", () => {
  const near = man("ragged", 4, 3), c = camp(near);
  c.run(4);
  assert.equal(c.warmth.warming, 1);
  near.g.position.z = 3.2;
  near.g.rotation.y = 1;
  c.tend();
  assert.equal(near.g.position.z, 3.2);
  assert.equal(near.g.rotation.y, 1);
});
