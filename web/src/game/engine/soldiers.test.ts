import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildHuman, buildRealisticHuman, Poser, poseHuman } from "./rig.ts";
import { SOLDIER_KINDS, SOLDIER_LOOKS, buildSoldier } from "./soldiers.ts";

const tris = (m: THREE.SkinnedMesh) => (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute("position").count) / 3;
const base = buildRealisticHuman({ ...SOLDIER_LOOKS.footman, soldier: undefined, armour: undefined });

test("every soldier is one skinned mesh with the base's bones and sockets, so combat and weapons keep working", () => {
  for (const k of SOLDIER_KINDS) {
    const r = buildSoldier(k);
    const meshes: THREE.SkinnedMesh[] = [];
    r.group.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && meshes.push(o as THREE.SkinnedMesh));
    assert.equal(meshes.length, 1, `${k}: one draw call at LOD0`);
    assert.deepEqual(Object.keys(r.bones).sort(), Object.keys(base.bones).sort(), `${k}: same skeleton`);
    assert.deepEqual(Object.keys(r.sockets).sort(), Object.keys(base.sockets).sort(), `${k}: same sockets`);
    assert.ok(r.group.getObjectByName("human-lod"), `${k}: keeps the crowd LOD`);
  }
});

test("armoured families are heavier than the bare base but stay inside the character budget", () => {
  const bare = tris(base.mesh);
  const counts = Object.fromEntries(SOLDIER_KINDS.map((k) => [k, tris(buildSoldier(k).mesh)]));
  for (const k of SOLDIER_KINDS) {
    assert.ok(counts[k] <= 16000, `${k}: ${counts[k]} tris within the 14-16k LOD0 budget`);
  }
  assert.ok(counts.knight > counts.footman && counts.footman > bare, `${JSON.stringify(counts)} vs bare ${bare}`);
});

test("the kit is real geometry: dropping it removes triangles, and the three families differ", () => {
  for (const k of SOLDIER_KINDS) {
    assert.ok(tris(buildSoldier(k).mesh) > tris(buildSoldier(k, { soldier: undefined }).mesh), `${k}: the kit adds parts`);
  }
  const sig = SOLDIER_KINDS.map((k) => tris(buildSoldier(k).mesh));
  assert.equal(new Set(sig).size, 3);
  assert.ok(SOLDIER_LOOKS.knight.height! > SOLDIER_LOOKS.footman.height! && SOLDIER_LOOKS.footman.height! > SOLDIER_LOOKS.archer.height!);
  assert.equal(SOLDIER_LOOKS.knight.armour!.chest, "bk");
});

test("soldiers pose through the existing locomotion and attack poses without NaNs", () => {
  for (const k of SOLDIER_KINDS) {
    const r = buildSoldier(k);
    const p = new Poser(r);
    for (const action of ["none", "light1", "heavy", "dodge", "hurt", "dead"] as const) {
      poseHuman(p, { t: 1, move: 1, phase: 1.3, action, at: 0.5, block: false, armed: true }, 1 / 60);
      r.mesh.updateMatrixWorld(true);
      for (const b of Object.values(r.bones)) assert.ok(Number.isFinite(b.matrixWorld.elements[13]), `${k}/${action}`);
    }
  }
});

test("buildHuman without a soldier kit is unchanged by the new option", () => {
  const a = buildHuman({ ...SOLDIER_LOOKS.footman, soldier: undefined });
  const b = buildHuman({ ...SOLDIER_LOOKS.footman });
  assert.ok(tris(b.mesh) > tris(a.mesh));
  assert.equal(tris(buildHuman({ ...SOLDIER_LOOKS.footman, soldier: undefined }).mesh), tris(a.mesh));
});
