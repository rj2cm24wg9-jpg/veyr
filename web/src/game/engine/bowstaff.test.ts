// BOW-STAFF-01: the bow and staff families — files, items, held wiring and the draw / cast poses.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { WEAPONS03, resolveWeapons01Held } from "./weapons01.ts";
import { ITEMS } from "../data/items.ts";
import { buildHuman, Poser, poseHuman, type HumanPose } from "./rig.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const GAME_TS = readFileSync(at("../Game.ts"), "utf8");

function gltf(file: string) {
  const buf = readFileSync(at("../../../public/models/" + file));
  return JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
}

test("the bow and staff files are within budget, stand on +Y with the foot at 0, and carry no texture", () => {
  assert.equal(WEAPONS03.length, 2);
  for (const a of WEAPONS03) {
    const j = gltf(a.file);
    const prims = j.meshes.flatMap((m: { primitives: { indices: number; attributes: { POSITION: number } }[] }) => m.primitives);
    const tris = prims.reduce((n: number, p: { indices: number }) => n + j.accessors[p.indices].count / 3, 0);
    assert.equal(tris, a.tris, a.file);
    assert.ok(tris <= 3000, a.file);
    assert.ok(!j.images, `${a.file}: has a texture; these are flat-coloured`);
    const pos = j.accessors[prims[0].attributes.POSITION];
    assert.ok(Math.abs(pos.min[1]) < 0.01, `${a.file}: foot at y = ${pos.min[1]}`);
    const size = pos.max.map((v: number, i: number) => v - pos.min[i]);
    assert.ok(size[1] > 1.3 && size[1] > size[0] * 2 && size[1] > size[2] * 2, `${a.file}: not modelled along +Y`);
    assert.equal(a.licence, "project");
  }
});

test("the held entries map their item ids, the bow in the left hand", () => {
  const [bow, staff] = WEAPONS03;
  assert.deepEqual(bow.itemIds, ["wpn_hunting_bow"]); // the higher bows have their own models (WEAPONS04)
  assert.deepEqual(staff.itemIds, ["wpn_ash_staff"]);
  assert.equal(resolveWeapons01Held({ id: "wpn_hunting_bow" }), bow);
  assert.equal(resolveWeapons01Held({ id: "wpn_ash_staff" }), staff);
  assert.equal(bow.hand, "L");
  assert.equal(staff.hand, undefined);
  // both ids are real items now: MAGE-01 (PR #96) added the ash staff as tier 1 of the staff road, ARCHER-PATH-01 the bow rows
  assert.equal(ITEMS.wpn_hunting_bow?.family, "bow");
  assert.equal(ITEMS.wpn_hunting_bow?.slot, "main");
  assert.equal(ITEMS.wpn_ash_staff?.family, "staff");
  assert.equal(ITEMS.wpn_ash_staff?.slot, "main");
});

test("Game.ts hands the bow to the left grip and passes the style to the pose", () => {
  const held = GAME_TS.slice(GAME_TS.indexOf("function syncGear"), GAME_TS.indexOf("function buildPlayer"));
  const HELD_TS = readFileSync(new URL("../play/held.ts", import.meta.url), "utf8");
  assert.ok(HELD_TS.includes('resolveWeapons01Held(w)?.hand === "L" ? "L" : "R"') && held.includes("heldSide(w)"));
  assert.ok(held.includes('sockets["grip" + side]'));
  assert.ok(GAME_TS.includes('mainWeapon().family === "bow" ? "bow"'));
});

const pos = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
function pose(over: Partial<HumanPose>) {
  const rig = buildHuman({ skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 });
  const poser = new Poser(rig);
  const base: HumanPose = { t: 1, move: 0, phase: 0, action: "none", at: 0, block: false, armed: true };
  for (let i = 0; i < 60; i++) poseHuman(poser, { ...base, ...over }, 1 / 30);
  rig.group.updateMatrixWorld(true);
  return rig;
}

test("a drawn bow reaches the left arm out and brings the right hand back to the face", () => {
  const rest = pose({});
  const draw = pose({ action: "light1", at: 0.22, strikeAt: 0.36, style: "bow" });
  const reach = (r: ReturnType<typeof pose>) => pos(r.bones.handL).z - pos(r.bones.chest).z;
  assert.ok(reach(draw) > reach(rest) + 0.3, `left arm forward ${reach(draw).toFixed(2)} vs ${reach(rest).toFixed(2)}`);
  const h = draw.bones.handR, head = draw.bones.head;
  assert.ok(pos(h).distanceTo(pos(head)) < 0.45, `string hand ${pos(h).distanceTo(pos(head)).toFixed(2)} m from the head`);
  assert.ok(pos(rest.bones.handR).distanceTo(pos(rest.bones.head)) > 0.5);
  // released: the string hand has moved off the cheek
  const loosed = pose({ action: "light1", at: 0.36, strikeAt: 0.36, style: "bow" });
  assert.ok(pos(loosed.bones.handR).distanceTo(pos(loosed.bones.head)) > pos(h).distanceTo(pos(head)));
});

test("a raised staff lifts the right hand overhead and brings it down at the hit", () => {
  const up = pose({ action: "light1", at: 0.2, strikeAt: 0.36, style: "staff" });
  const hit = pose({ action: "light1", at: 0.36, strikeAt: 0.36, style: "staff" });
  const rest = pose({});
  assert.ok(pos(up.bones.handR).y > pos(rest.bones.handR).y + 0.5, "right hand above the shoulders");
  assert.ok(pos(hit.bones.handR).y < pos(up.bones.handR).y - 0.2, "brought down at the hit moment");
});

test("no style, no change: other weapons and every other character pose as before", () => {
  const a = pose({ action: "light1", at: 0.3, strikeAt: 0.36 });
  const b = pose({ action: "light1", at: 0.3, strikeAt: 0.36, style: undefined });
  for (const n of ["handL", "handR", "head", "chest"]) assert.ok(pos(a.bones[n]).distanceTo(pos(b.bones[n])) < 1e-9, n);
  // a style only changes attack-like actions: walking with a bow poses as walking
  const w1 = pose({ move: 1, phase: 1 });
  const w2 = pose({ move: 1, phase: 1, style: "bow" });
  for (const n of ["handL", "handR", "thighL"]) assert.ok(pos(w1.bones[n]).distanceTo(pos(w2.bones[n])) < 1e-9, n);
});
