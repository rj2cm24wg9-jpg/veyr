// The moves of the realistic people, measured on the joints (and, where the ground is concerned, the skin) that ship.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { PersonSkin, type Frame } from "./people-skin.ts";
import { SLOT_SECTIONS, SUITS } from "./people-cut.ts";
import { readPeopleFile, type PeopleFile } from "./people-files.ts";
import { FISTS, RIDER_HIP } from "../data/steed.ts";
import type { Family } from "../data/items.ts";
import { secondHold, styleOf } from "../play/weapons.ts";
import { advanceHumanGait, strideAmp } from "./procedural-locomotion.ts";
import { Poser, astride, buildRealisticHuman, poseHuman, type HumanAction, type HumanPose } from "./rig.ts";

const DT = 1 / 60, WHO = ["hallam", "edric", "aldric", "corin", "isolde"] as const;
type Who = (typeof WHO)[number];
const files = new Map<Who, PeopleFile>();
for (const who of WHO) files.set(who, await readPeopleFile(`shared_player_${who}_a.glb`));

/** The same frame people.ts makes from a loaded file. */
function frameOf(f: PeopleFile): Frame {
  const body = f.parts.find((p) => p.name === "body")!, at = f.at.map((p) => new THREE.Vector3(...(p as [number, number, number])));
  let height = 0, back = Infinity, front = -Infinity;
  for (let i = 0; i < body.count; i++) {
    const y = body.position[i * 3 + 1] * body.unit, z = body.position[i * 3 + 2] * body.unit;
    height = Math.max(height, y);
    if (y < 0.02) { back = Math.min(back, z); front = Math.max(front, z); }
  }
  return { names: f.joints, parent: f.parent, at, inverses: f.inverse.map((m) => new THREE.Matrix4().fromArray(m)), height, heel: at[f.joints.indexOf("LeftFoot")].z - back, toe: front - at[f.joints.indexOf("LeftToeBase")].z };
}

const thing = () => new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.9, 0.04));
function person(who: Who, has: { blade?: boolean; shield?: boolean; bow?: boolean } = {}) {
  const f = files.get(who)!, rig = buildRealisticHuman({ height: 1.8 } as Parameters<typeof buildRealisticHuman>[0]), frame = frameOf(f), skin = new PersonSkin(rig, frame), poser = new Poser(rig);
  if (has.blade) rig.sockets.gripR.add(thing());
  if (has.bow) rig.sockets.gripL.add(thing());
  const shield = new THREE.Object3D();
  if (has.shield) { shield.rotation.y = Math.PI / 2; shield.position.set(0.06, 0.05, -0.1); skin.holder("foreL")!.add(shield); }
  const base: HumanPose = { t: 1, move: 0, phase: 0, action: "none", at: 0, block: false, armed: !!has.blade || !!has.bow, plant: 0 };
  const joint = (n: string) => new THREE.Vector3().setFromMatrixPosition(skin.bones[frame.names.indexOf(n)].matrixWorld);
  const step = (over: Partial<HumanPose> = {}) => { base.t += DT; poseHuman(poser, { ...base, ...over }, DT); skin.sync(); };
  const body = f.parts.find((p) => p.name === "body")!, bend = f.joints.map(() => new THREE.Matrix4()), v = new THREE.Vector3();
  /** the lowest point of the skin, and of the skin that hangs mostly on one joint */
  const lowest = (...on: string[]) => {
    bend.forEach((m, i) => m.multiplyMatrices(skin.bones[i].matrixWorld, skin.skeleton.boneInverses[i]));
    let low = Infinity;
    const only = on.map((n) => f.joints.indexOf(n));
    for (let i = 0; i < body.count; i++) {
      if (only.length && !(only.includes(body.joints[i * 4]) && body.weights[i * 4] > 80)) continue;
      let y = 0, sum = 0;
      for (let c = 0; c < 4; c++) {
        const w = body.weights[i * 4 + c];
        if (!w) continue;
        y += v.set(body.position[i * 3], body.position[i * 3 + 1], body.position[i * 3 + 2]).applyMatrix4(bend[body.joints[i * 4 + c]]).y * w;
        sum += w;
      }
      low = Math.min(low, y / sum);
    }
    return low;
  };
  return { rig, skin, frame, step, joint, lowest, shield, base };
}

const MOVES: { name: string; has?: Parameters<typeof person>[1]; speed?: number; sprint?: boolean; pose?: Partial<HumanPose>; dur?: number; remote?: boolean }[] = [
  { name: "stand" }, { name: "stand armed", has: { blade: true } },
  { name: "walk", speed: 1.6 }, { name: "jog", speed: 4.2 }, { name: "sprint", speed: 6.4, sprint: true }, { name: "jog armed", speed: 4.2, has: { blade: true, shield: true } },
  { name: "another player's jog", speed: 4.2, remote: true }, { name: "another player's sprint", speed: 6.4, sprint: true, remote: true },
  { name: "gather", pose: { action: "gather" }, dur: 0.7 }, { name: "gather with a tool", has: { blade: true }, pose: { action: "gather" }, dur: 0.7 },
  { name: "hammer", has: { blade: true }, pose: { action: "hammer" }, dur: 1 },
  { name: "shield", has: { blade: true, shield: true }, pose: { block: true }, dur: 0.6 }, { name: "guard", has: { blade: true }, pose: { block: true }, dur: 0.6 }, { name: "guard on the move", has: { blade: true, shield: true }, speed: 2, pose: { block: true } },
  ...(["light1", "light2", "light3", "heavy", "thrust", "hurt", "cast"] as HumanAction[]).map((action) => ({ name: action, has: { blade: true }, pose: { action }, dur: 0.5 })),
  { name: "bow", has: { bow: true }, pose: { action: "light1" as const, style: "bow" as const }, dur: 0.6 },
  { name: "talk", pose: { action: "talk" }, dur: 1 }, { name: "dodge", has: { blade: true }, pose: { action: "dodge" }, dur: 0.46 },
  { name: "dead", has: { blade: true }, pose: { action: "dead" }, dur: 1.6 },
];

/** Stands for a moment, does the move, and stands again; `each` sees every frame. */
function play(who: Who, m: (typeof MOVES)[number], each: (p: ReturnType<typeof person>, during: boolean, phase: number) => void) {
  const p = person(who, m.has), speed = m.speed ?? 0, dur = m.dur ?? 1.5, frames = Math.round(dur / DT);
  let phase = 0.4;
  for (let i = 0; i < 20; i++) p.step();
  for (let i = 1; i <= frames + 45; i++) {
    const on = i <= frames, act = m.pose?.action;
    // a run is picked up over a tenth of a second and let go in as long, as the game's own speed is
    const v = speed * Math.min(1, i / 8, Math.max(0, (frames + 8 - i) / 8));
    phase = m.remote ? phase + (v / (m.sprint ? 1.6 : 1.15)) * DT * Math.PI : advanceHumanGait(phase, v, !!m.sprint, DT);
    p.step({ phase, move: (v / 4.2) * (m.sprint ? 1.45 : 1), plant: m.remote ? undefined : strideAmp(v, !!m.sprint), ...(on ? { ...m.pose, at: act === "dead" ? i * DT : i / frames } : {}) });
    each(p, on, phase);
  }
}

for (const who of WHO) test(`${who}: no move leaves the ground's surface by more than 2 cm downwards, breaks a number or makes a joint jump`, () => {
  const wrong: string[] = [];
  for (const m of MOVES) {
    let last: THREE.Vector3[] | null = null, low = Infinity, leap = 0, where = "";
    let rigs: THREE.Vector3[] | null = null, own = 0;
    play(who, m, (p, during) => {
      const now = p.skin.bones.map((b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
      for (const v of now) assert.ok(Number.isFinite(v.x + v.y + v.z), `${m.name}: a joint is nowhere`);
      if (last) now.forEach((v, i) => { const d = v.distanceTo(last![i]); if (d > leap) { leap = d; where = p.frame.names[i] + (during ? "" : " after it"); } });
      last = now;
      // the rig snaps into some blows, rolls head over heels and picks the fallen up at once: that much is its own
      const its = [p.rig.bones.head, p.rig.sockets.gripL, p.rig.sockets.gripR, p.rig.bones.footL, p.rig.bones.footR].map((b, i) => (i === 1 || i === 2 ? p.rig.bones[i === 1 ? "handL" : "handR"].localToWorld(new THREE.Vector3(0, -0.15, 0)) : new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)));
      if (rigs) its.forEach((v, i) => (own = Math.max(own, v.distanceTo(rigs![i]))));
      rigs = its;
      low = Math.min(low, p.lowest());
    });
    if (process.env.SHOW) console.log(who, m.name, "low", low.toFixed(3), "leap", leap.toFixed(3), where, "rig", own.toFixed(3));
    if (!(low > -0.02)) wrong.push(`${m.name}: ${(-low * 100).toFixed(1)} cm under the ground`);
    if (!(leap < Math.max(0.2, own * 1.25))) wrong.push(`${m.name}: ${where} moved ${(leap * 100).toFixed(0)} cm in one frame`);
  }
  assert.deepEqual(wrong, []);
});

for (const who of WHO) test(`${who}: kneels to gather, a knee and that foot's toes on the ground, the other foot planted, the hands low before them`, () => {
  const p = person(who);
  for (let i = 0; i < 30; i++) p.step({ action: "gather", at: (i / 42) % 1 });
  const knee = p.lowest("RightLeg", "RightUpLeg"), toes = p.lowest("RightToeBase"), foot = p.lowest("LeftFoot");
  if (process.env.SHOW) console.log(who, "knee", knee.toFixed(3), "toes", toes.toFixed(3), "foot", foot.toFixed(3), "hands", p.joint("LeftHand").y.toFixed(2), p.joint("RightHand").y.toFixed(2));
  for (const [what, y] of [["knee", knee], ["toes", toes], ["planted foot", foot]] as const) assert.ok(Math.abs(y) < 0.03, `${what} ${(y * 100).toFixed(1)} cm off the ground`);
  for (const h of ["LeftHand", "RightHand"]) assert.ok(p.joint(h).y < 0.4 && p.joint(h).z > 0.25, `${h} at ${p.joint(h).toArray()}`);
});

for (const who of WHO) test(`${who}: falls flat, no joint higher than 45 cm, the blade down with them`, () => {
  const p = person(who, { blade: true });
  for (let i = 0; i < 90; i++) p.step({ action: "dead", at: i * DT });
  const top = Math.max(...p.skin.bones.map((b) => b.matrixWorld.elements[13])), grip = p.rig.sockets.gripR, a = grip.localToWorld(new THREE.Vector3(0, 0.45, 0)), b = grip.localToWorld(new THREE.Vector3(0, -0.45, 0));
  if (process.env.SHOW) { console.log(who, "dead top", top.toFixed(3), "blade", a.toArray().map((v) => v.toFixed(2)).join(), b.y.toFixed(2)); for (const n of ["Head", "LeftHand", "RightHand", "LeftForeArm", "RightForeArm", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot", "Hips"]) console.log("  ", n, p.lowest(n).toFixed(3)); }
  assert.ok(top < 0.45, `${(top * 100).toFixed(0)} cm`);
  assert.ok(Math.abs(a.y - b.y) < 0.2 && Math.max(a.y, b.y) < 0.3, `the blade stands up: ${a.y} ${b.y}`);
  for (const n of ["LeftFoot", "RightFoot", "LeftHand", "RightHand", "Hips"]) assert.ok(p.lowest(n) < 0.09, `${n} hangs ${(p.lowest(n) * 100).toFixed(0)} cm over the ground`);
});

for (const who of WHO) test(`${who}: a raised shield faces ahead, before the chest and up to the chin`, () => {
  const p = person(who, { blade: true, shield: true });
  for (const speed of [0, 2]) for (let i = 0, phase = 0; i < 80; i++) {
    phase = advanceHumanGait(phase, speed, false, DT);
    p.step({ block: true, phase, move: speed / 4.2, plant: strideAmp(speed, false) });
    if (i < 40) continue;
    const m = p.shield.matrixWorld, face = new THREE.Vector3(0, 0, 1).transformDirection(m), at = new THREE.Vector3().setFromMatrixPosition(m), off = (face.angleTo(new THREE.Vector3(0, 0, 1)) * 180) / Math.PI;
    if (process.env.SHOW && i === 79) console.log(who, "shield off", off.toFixed(0), "at", at.toArray().map((v) => v.toFixed(2)).join(), "chin", p.joint("Head").y.toFixed(2));
    assert.ok(off < 35, `${off.toFixed(0)} degrees aside`);
    assert.ok(Math.abs(at.x) < 0.2 && at.z > 0.25, `held at ${at.toArray()}`);
    assert.ok(at.y + 0.3 > p.joint("Head").y - 0.08 && at.y < p.joint("Head").y, `the rim is at ${at.y + 0.3}, the chin at ${p.joint("Head").y}`);
  }
});

for (const { id } of Object.values(SUITS)) test(`${id}: no plate of the shield arm comes through the board, carried, on the move or raised`, async () => {
  const suit = (await readPeopleFile(`shared_armour_${id}_a.glb`)).parts[0], sleeves = [...SLOT_SECTIONS[1], ...SLOT_SECTIONS[2]] as number[];
  for (const who of WHO) {
    const p = person(who, { blade: true, shield: true }), shift = suit.shifts[suit.shiftNames.indexOf(who)], index: number[] = [];
    for (let t = 0; t < suit.index.length; t += 3) if (sleeves.includes(suit.section[suit.index[t]])) index.push(...suit.index.subarray(t, t + 3));
    const g = new THREE.BufferGeometry().setIndex(index).setAttribute("position", new THREE.Float32BufferAttribute(Float32Array.from(suit.position, (v, i) => v + shift[i]), 3));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(suit.joints, 4)).setAttribute("skinWeight", new THREE.BufferAttribute(suit.weights, 4, true));
    const mesh = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()), points = [...new Set(index)], v = new THREE.Vector3(), into = new THREE.Matrix4();
    p.skin.put([mesh]);
    let most = -1;
    for (const over of [{}, { move: 0.5 }, { move: 1 }, { block: true }]) for (let i = 0, phase = 0; i < 60; i++) {
      phase = advanceHumanGait(phase, (over.move ?? 0) * 4.2, false, DT);
      p.step({ ...over, phase, plant: strideAmp((over.move ?? 0) * 4.2, false) });
      if (i < 40 || i % 5) continue;
      p.rig.group.updateMatrixWorld(true);
      p.skin.skeleton.update();
      into.copy(p.shield.matrixWorld).invert();
      for (const n of points) {
        mesh.getVertexPosition(n, v).applyMatrix4(mesh.matrixWorld).applyMatrix4(into);
        // what lies behind the smallest of the boards
        if (Math.hypot(v.x, v.y) < 0.2) most = Math.max(most, v.z);
      }
    }
    if (process.env.SHOW) console.log(id, who, "the arm reaches", (most * 100).toFixed(1), "cm towards the board");
    assert.ok(most < 0.02, `${who}: the arm is ${(most * 100).toFixed(1)} cm through the board`);
  }
});

test("a foot on the ground stays where it is while the body walks, jogs and sprints over it", () => {
  for (const who of ["hallam", "isolde"] as const) for (const [speed, sprint] of [[1.6, false], [3, false], [4.2, false], [6.4, true]] as const) {
    const p = person(who);
    let phase = 0, slip = 0, held = 0, last: THREE.Vector3[] | null = null;
    for (let i = 0; i < 200; i++) {
      phase = advanceHumanGait(phase, speed, sprint, DT);
      p.step({ phase, move: (speed / 4.2) * (sprint ? 1.45 : 1), plant: strideAmp(speed, sprint) });
      const toes = ["LeftToeBase", "RightToeBase"].map((n) => p.joint(n));
      if (last && i > 60) toes.forEach((t, k) => { if (t.y < 0.04 && last![k].y < 0.04) { held++; slip += Math.abs(t.z - last![k].z + speed * DT); } });
      last = toes;
    }
    if (process.env.SHOW) console.log(who, speed, "slides", ((slip / held) / (speed * DT)).toFixed(2), "of the way, frames held", held);
    assert.ok(held > 20, "a foot does come down");
    assert.ok(slip / held < 0.12 * speed * DT, `${who} at ${speed} m/s: a held foot slides ${((slip / held / DT) * 100).toFixed(0)} cm a second`);
  }
});

test("a rider holds the reins where they end, astride, and lets go of one for a blade", () => {
  for (const who of WHO) for (const blade of [false, true]) {
    const p = person(who, { blade });
    p.skin.ride = true;
    for (let i = 0; i < 40; i++) p.step();
    for (const [side, s] of [["Left", 1], ["Right", -1]] as const) {
      const fist = p.joint(side + "Hand").lerp(p.joint(side + "HandMiddle1"), 0.8), knee = p.joint(side + "Leg"), off = fist.distanceTo(new THREE.Vector3(s * FISTS.x, FISTS.y + RIDER_HIP, FISTS.z));
      if (blade && s < 0) assert.ok(off > 0.2, `${who}'s blade is ${off.toFixed(2)} m from the reins`);
      else assert.ok(off < 0.03, `${who}'s ${side} fist is ${off.toFixed(3)} m from its rein`);
      assert.ok(knee.x * s > 0.2, `${who}'s ${side} knee is ${(knee.x * s).toFixed(2)} m out`);
    }
  }
});

test("a body that cannot sit by itself is sat on the saddle too, and stands again after", () => {
  const rig = buildRealisticHuman({ height: 1.8 } as Parameters<typeof buildRealisticHuman>[0]), poser = new Poser(rig), at = (n: string) => rig.bones[n].getWorldPosition(new THREE.Vector3());
  const go = (rides: boolean) => { for (let i = 0; i < 60; i++) { poseHuman(poser, { t: i / 60, move: 0, phase: 0, action: "none", at: 0, block: false, armed: false }, 1 / 60); if (rides) astride(rig, RIDER_HIP + 0.1); } rig.group.updateMatrixWorld(true); };
  go(false);
  const stood = at("hips").y;
  go(true);
  assert.ok(Math.abs(at("hips").y - RIDER_HIP - 0.1) < 0.02, `the hips are ${at("hips").y.toFixed(2)} m up`);
  for (const [side, s] of [["L", 1], ["R", -1]] as const) {
    const knee = at("shin" + side), foot = at("foot" + side), hand = at("hand" + side);
    assert.ok(knee.x * s > 0.2 && knee.z > 0.15, `the ${side} knee is round the barrel (${knee.toArray().map((n) => n.toFixed(2))})`);
    assert.ok(foot.x * s > 0.2 && foot.y < knee.y - 0.3, `the ${side} shin hangs (${foot.toArray().map((n) => n.toFixed(2))})`);
    assert.ok(hand.z > 0.2, `the ${side} hand is at the reins (${hand.toArray().map((n) => n.toFixed(2))})`);
  }
  go(false);
  assert.ok(Math.abs(at("hips").y - stood) < 0.01);
});

test("arms swing with the other side's leg", () => {
  const p = person("hallam");
  let same = 0;
  for (let i = 0, phase = 0; i < 160; i++) {
    phase = advanceHumanGait(phase, 4.2, false, DT);
    p.step({ phase, move: 1, plant: strideAmp(4.2, false) });
    if (i > 40) same += (p.joint("LeftHand").z - p.joint("RightHand").z) * (p.joint("LeftFoot").z - p.joint("RightFoot").z);
  }
  assert.ok(same < 0);
});

test("the striking part of a blow keeps the hand where the rig strikes", () => {
  // the swing trail follows the blade: compare the forearm and hand with the rig's own, seen from the chest
  for (const action of ["light1", "light2", "light3", "heavy", "thrust"] as const) {
    const p = person("hallam", { blade: true }), q = new THREE.Quaternion(), r = new THREE.Quaternion(), s = new THREE.Quaternion();
    for (let i = 1; i <= 26; i++) {
      p.step({ action, at: i / 30, strikeAt: 0.36 });
      if (i < 9) continue;
      const anchor = p.skin.holder("handR")!;
      const mine = p.skin.holder("chest")!.getWorldQuaternion(q).invert().multiply(anchor.getWorldQuaternion(r)), rigs = p.rig.bones.chest.getWorldQuaternion(s).invert().multiply(p.rig.bones.handR.getWorldQuaternion(r));
      assert.ok(mine.angleTo(rigs) < 0.03, `${action}: the hand is ${mine.angleTo(rigs).toFixed(2)} rad off at ${(i / 30).toFixed(2)}`);
    }
  }
});

/** A haft from `foot` below the fist to `head` above it, and how far up it the left fist is, and how far beside it. */
function hafted(who: Who, foot: number, head: number) {
  const p = person(who, { blade: true }), haft = p.rig.sockets.gripR.children[0] as THREE.Mesh, long = foot + head;
  haft.geometry = new THREE.BoxGeometry(0.04, long, 0.04).translate(0, head - long / 2, 0);
  const at = () => haft.worldToLocal(p.rig.sockets.gripL.getWorldPosition(new THREE.Vector3())), up = () => new THREE.Vector3(0, 1, 0).transformDirection(haft.matrixWorld), end = (y: number) => haft.localToWorld(new THREE.Vector3(0, y, 0));
  return { ...p, at, up, end };
}

test("what needs two hands has both on it, in every blow, at work and on guard, and no hand leaps there", () => {
  const does: [Family, HumanAction[]][] = [["greatsword", ["light1", "light2", "light3", "heavy", "windup"]], ["spear", ["light1", "light2", "light3", "heavy", "thrust", "charge"]], ["staff", ["light1", "heavy", "cast"]], ["pick", ["heavy", "gather"]], ["axe", ["gather"]]];
  for (const who of WHO) for (const [family, actions] of does) for (const action of [...actions, "guard"] as const) {
    if (family === "axe" && action === "guard") continue;
    const { step, at, joint } = hafted(who, 0.3, 1.4), two = secondHold(family, action === "gather")!, style = styleOf(family), say = `${who} ${family} ${action}`;
    let was = joint("LeftHand"), other = joint("RightHand"), leap = 0, lead = 0, off = 0, least = Infinity, most = -Infinity;
    const go = (over: Partial<HumanPose>, held: boolean) => {
      step({ two, style, ...over });
      const now = joint("LeftHand"), right = joint("RightHand"), p = at();
      leap = Math.max(leap, now.distanceTo(was));
      lead = Math.max(lead, right.distanceTo(other));
      was = now;
      other = right;
      if (held) { off = Math.max(off, Math.hypot(p.x, p.z)); least = Math.min(least, p.y); most = Math.max(most, p.y); }
    };
    for (let i = 0; i < 40; i++) go({}, false);
    leap = lead = 0;
    for (let i = 0; i < 48; i++) go(action === "guard" ? { block: true } : { action, at: i / 48 }, i > 12);
    for (let i = 0; i < 40; i++) go({}, false);
    assert.ok(off < 0.01, `${say}: the left fist is ${off.toFixed(3)} beside the haft`);
    assert.ok(two < 0 ? Math.abs(least - two) < 0.02 && Math.abs(most - two) < 0.02 : least > 0.1 && most < two + 0.02, `${say}: it holds from ${least.toFixed(2)} to ${most.toFixed(2)}, not ${two}`);
    // it has six frames or so to come over from the hip, on top of what the weapon itself moves
    assert.ok(leap < lead + 0.14, `${say}: the left hand moves ${leap.toFixed(2)} m in a frame, the right ${lead.toFixed(2)}`);
  }
});

test("a shield, or what one hand wields, leaves the left hand its own", () => {
  for (const [family, shield] of [["sword", false], ["mace", false], ["greatsword", true], ["spear", true]] as [Family, boolean][]) {
    const { step, joint, rig, skin } = person("edric", { blade: true, shield });
    for (let i = 0; i < 40; i++) step({ two: secondHold(family, false), style: styleOf(family), action: "light1", at: 0.6 });
    assert.ok(joint("LeftHand").distanceTo(rig.sockets.gripR.getWorldPosition(new THREE.Vector3())) > 0.2, family);
    skin.dispose?.();
  }
});

test("a staff and a spear stand on the ground beside whoever stands, are carried upright at a walk and level at a run", () => {
  for (const who of WHO) for (const family of ["staff", "spear"] as const) for (const [foot, head] of [[0.35, 1.6], [0.8, 0.9]]) {
    const { step, up, end } = hafted(who, foot, head), with_ = { two: secondHold(family, false), style: styleOf(family) }, say = `${who} ${family}`;
    for (let i = 0; i < 90; i++) step(with_);
    assert.ok(up().y > 0.98, `${say}: leans ${up().y.toFixed(2)}`);
    assert.ok(Math.abs(end(-foot).y) < 0.03, `${say}: its foot is ${end(-foot).y.toFixed(3)} from the ground`);
    let phase = 0;
    for (let i = 0; i < 90; i++) { step({ ...with_, move: 0.3, phase: (phase += 0.08) }); if (i > 40) assert.ok(up().y > 0.95 && end(-foot).y > 0.02, `${say}: walks with it ${up().y.toFixed(2)}, ${end(-foot).y.toFixed(3)}`); }
    for (let i = 0; i < 90; i++) { step({ ...with_, move: 1, phase: (phase += 0.16) }); if (i > 40) assert.ok(Math.abs(up().y) < 0.2 && up().z > 0.95 && end(-foot).y > 0.4, `${say}: runs with it ${up().toArray().map((x) => x.toFixed(2))}`); }
  }
});

test("a staff whose model is still on its way is waited for, and then carried like any other", () => {
  const { step, rig, joint } = person("corin"), held = new THREE.Group(), with_ = { two: secondHold("staff", false), style: styleOf("staff"), armed: true }, socket = rig.sockets.gripR;
  socket.add(held);
  for (let i = 0; i < 30; i++) step(with_);
  for (let i = 0; i < 30; i++) step({ ...with_, action: "light1", at: i / 30 });
  assert.ok([...socket.position.toArray(), ...joint("RightHand").toArray()].every(Number.isFinite), `lost: ${socket.position.toArray()}`);
  const model = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2, 0.04).translate(0, 0.7, 0));
  held.add(model);
  for (let i = 0; i < 90; i++) step(with_);
  assert.ok(Math.abs(model.localToWorld(new THREE.Vector3(0, -0.3, 0)).y) < 0.03, "its foot stands on the ground");
  // and a sword after it is held where swords are
  held.clear();
  held.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 1, 0.04).translate(0, 0.4, 0)));
  const at = socket.position.clone();
  for (let i = 0; i < 90; i++) step({ armed: true });
  assert.ok(socket.position.distanceTo(at) > 0.3 && socket.position.length() < 0.2, `the hilt is ${socket.position.length().toFixed(2)} from the wrist`);
  // and one of another length after that is stood on its own foot
  held.clear();
  const spear = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2, 0.04).translate(0, 0.2, 0));
  held.add(spear);
  for (let i = 0; i < 90; i++) step({ two: secondHold("spear", false), style: styleOf("spear"), armed: true });
  assert.ok(Math.abs(spear.localToWorld(new THREE.Vector3(0, -0.8, 0)).y) < 0.03, "the next one's foot stands on the ground");
});

test("a spear is drawn back and thrust straight ahead", () => {
  for (const who of WHO) for (const [action, strikeAt, frames] of [["light1", 0.36, 25], ["heavy", 0.3, 37]] as const) {
    const { step, up, end } = hafted(who, 0.7, 1.3), with_ = { two: secondHold("spear", false), style: styleOf("spear") }, say = `${who} ${action}`;
    for (let i = 0; i < 40; i++) step(with_);
    let back = Infinity;
    for (let i = 1; i <= Math.ceil(strikeAt * frames); i++) { step({ ...with_, action, at: i / frames, strikeAt }); if (i > 2) back = Math.min(back, end(1.3).z); }
    const point = end(1.3), along = up();
    assert.ok(point.z > back + 0.35, `${say}: the point goes from ${back.toFixed(2)} to ${point.z.toFixed(2)}`);
    assert.ok(along.z > 0.97, `${say}: it points ${along.toArray().map((x) => x.toFixed(2))}`);
    assert.ok(point.y > 0.9 && point.y < 1.6 && Math.abs(point.x) < 0.3, `${say}: it strikes at ${point.toArray().map((x) => x.toFixed(2))}`);
  }
});

test("two hands on a haft make no greater leaps than one, whatever a move comes out of or breaks off into", () => {
  type Part = [n: number, pose: (i: number) => Partial<HumanPose>];
  const still = (n = 45): Part => [n, () => ({})], guard: Part = [40, () => ({ block: true })];
  const does = (action: HumanAction, seconds: number, strikeAt?: number, until = 1): Part => [Math.round(seconds * 60 * until), (i) => ({ action, at: Math.min(1, (i + 1) / (seconds * 60)), strikeAt })];
  const light = (until = 1) => does("light1", 0.42, 0.36, until), heavy = does("heavy", 0.62, 0.3), charge: Part = [50, (i) => ({ action: "charge", at: Math.min(1, i / 40) })], dead: Part = [60, () => ({ action: "dead", at: 1 })];
  const runs: Record<string, Part[]> = {
    combo: [still(), light(0.8), does("light2", 0.42, 0.36, 0.8), does("light3", 0.5, 0.36), still()], heavy: [still(), heavy, still()], charge: [still(), charge, heavy, still()], "charge let go": [still(), charge, still()],
    guard: [still(), guard, light(), guard, still()], hit: [still(), light(0.5), does("hurt", 0.35), still()], roll: [still(), light(0.5), does("dodge", 0.46), still()], work: [still(), does("gather", 0.62), still()], dies: [still(), does("dead", 1.6), dead, still(90)],
  };
  const LIMBS = ["RightForeArm", "RightArm", "LeftForeArm", "LeftArm"], wrong: string[] = [];
  for (const who of ["hallam", "isolde"] as const) for (const [family, foot, head] of [["spear", 0.7, 1.3], ["staff", 0.35, 1.6], ["greatsword", 0.3, 1.2], ["pick", 0.3, 0.7]] as const) for (const run in runs) {
    // [the weapon's point, the arms' greatest turn in a strike, and out of one, the weapon in the hand]
    const [both, one] = [secondHold(family, run === "work"), undefined].map((two) => {
      const { step, end, skin, frame, rig } = hafted(who, foot, head), bones = LIMBS.map((n) => skin.bones[frame.names.indexOf(n)]), leap = { point: 0, strike: 0, turn: 0, grip: 0 };
      let was: { point: THREE.Vector3; grip: THREE.Vector3; q: THREE.Quaternion[] } | null = null, n = 0;
      for (const [frames, pose] of runs[run]) for (let i = 0; i < frames; i++, n++) {
        const over = { two, style: styleOf(family), ...pose(i) }, strikes = /^(light|heavy)/.test(over.action ?? "");
        step(over);
        const now = { point: end(head), grip: rig.sockets.gripR.position.clone(), q: bones.map((b) => b.getWorldQuaternion(new THREE.Quaternion())) };
        if (was && n > 30) {
          leap.point = Math.max(leap.point, now.point.distanceTo(was.point));
          leap.grip = Math.max(leap.grip, now.grip.distanceTo(was.grip));
          const turned = Math.max(...now.q.map((q, j) => q.angleTo(was!.q[j])));
          if (strikes) leap.strike = Math.max(leap.strike, turned); else leap.turn = Math.max(leap.turn, turned);
        }
        was = now;
      }
      skin.dispose();
      return leap;
    });
    const say = `${who} ${family} ${run}:`, m = (x: number) => x.toFixed(2);
    if (both.point > one.point + 0.25) wrong.push(`${say} the point moves ${m(both.point)} m in a frame, ${m(one.point)} with one hand`);
    if (both.strike > Math.max(1.75, one.strike + 0.2)) wrong.push(`${say} an arm turns ${m(both.strike)} rad in a frame of the strike, ${m(one.strike)} with one hand`);
    if (both.turn > Math.max(1.05, one.turn + 0.2)) wrong.push(`${say} an arm turns ${m(both.turn)} rad in a frame, ${m(one.turn)} with one hand`);
    if (both.grip > Math.max(0.1, one.grip + 0.02)) wrong.push(`${say} the haft slides ${m(both.grip)} m through the fist in a frame, ${m(one.grip)} with one hand`);
  }
  assert.deepEqual(wrong, []);
});

test("everything hung on the rig is given back", () => {
  const p = person("isolde", { blade: true, shield: true }), before = p.rig.bones.foreL.children.length;
  p.step({ block: true });
  p.skin.dispose();
  assert.equal(p.shield.parent, p.rig.bones.foreL);
  assert.ok(before > 0 && !p.rig.group.getObjectByName("skin-anchor:foreL") && !p.rig.group.getObjectByName("real-skin"));
});
