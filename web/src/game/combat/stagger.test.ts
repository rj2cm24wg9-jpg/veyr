import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildHuman, Poser, poseHuman, type HumanPose } from "../engine/rig.ts";
import { Stagger } from "./stagger.ts";

const LOOK = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 } as const;
const DT = 1 / 60;

/** Guard up, then `hurt` for `dur` seconds; the most the stagger opened, and when it was last open. */
const run = (dur: number, guarding = true) => {
  const s = new Stagger();
  s.step("none", 0, guarding, DT);
  let most = 0, last = 0;
  for (let t = 0; t < dur; t += DT) {
    s.step("hurt", t / dur, false, DT);
    if (s.open > 0) last = t;
    most = Math.max(most, s.open);
  }
  return { most, last };
};

test("a broken guard throws the hero open for the stagger; a blocked blow or a plain hurt does not", () => {
  const broke = run(0.9);
  assert.equal(broke.most, 1);
  assert.ok(broke.last > 0.8, "until you can move");
  assert.equal(run(0.35).most, 0, "a blow met on the shield");
  assert.equal(run(0.9, false).most, 0, "no guard to break");
  assert.equal(run(1.2).most, 0, "the rite staggers for longer, and leaves the guard whole");
});

test("a guard broken by a second blow, while still reeling from a blocked one, counts", () => {
  const s = new Stagger();
  s.step("none", 0, true, DT);
  for (let t = 0; t < 0.2; t += DT) s.step("hurt", t / 0.35, false, DT);
  assert.equal(s.at, -1);
  for (let t = 0; t < 0.45; t += DT) s.step("hurt", t / 0.9, false, DT);
  assert.ok(s.open > 0.9);
  s.step("none", 0, false, DT);
  assert.equal(s.open, 0);
});

const stand = (plant?: number) => {
  const rig = buildHuman({ ...LOOK }), poser = new Poser(rig);
  const base: HumanPose = { t: 1, move: 0, phase: 0, action: "none", at: 0, block: true, armed: true, plant };
  for (let i = 0; i < 30; i++) poseHuman(poser, base, DT);
  const before = rig.group.children.length;
  for (let t = 0; t < 0.4; t += DT) poseHuman(poser, { ...base, action: "hurt", at: t / 0.9, block: false }, DT);
  rig.group.updateMatrixWorld(true);
  return { rig, poser, base, marks: rig.group.children.length - before, hand: rig.bones.foreL.getWorldPosition(new THREE.Vector3()) };
};

test("the player's shield arm goes wide with one ember mark, and other people are posed as before", () => {
  const me = stand(0), other = stand();
  assert.equal(me.marks, 1);
  assert.equal(other.marks, 0);
  assert.ok(Math.abs(me.hand.x) > Math.abs(other.hand.x) + 0.08, `${me.hand.x} against ${other.hand.x}`);
  const mark = me.rig.group.children.at(-1)!;
  assert.equal(mark.visible, true);
  poseHuman(me.poser, me.base, DT);
  assert.equal(mark.visible, false, "gone when you can move");
});
