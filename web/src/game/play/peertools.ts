import * as THREE from "three";
import { flatten } from "../engine/kit.ts";
import type { Rig } from "../engine/rig.ts";

// What another player is seen to work with that is no item in the game, and the kneel they work in.

const toolMat = new THREE.MeshLambertMaterial({ vertexColors: true });
toolMat.userData.owner = "shared";
let ladleGeo: THREE.BufferGeometry | null = null;

/** A long wooden ladle, held by the top of its handle with the bowl down. One mesh; the shape is shared by everyone. */
export function ladle(): THREE.Group {
  if (!ladleGeo) {
    const g = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0x7a5e40 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.62, 5), wood);
    handle.position.y = 0.2;
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x5e4630, side: THREE.DoubleSide }));
    bowl.position.set(0, 0.52, 0.03);
    g.add(handle, bowl);
    ladleGeo = flatten(g, toolMat).geometry;
    ladleGeo.userData.owner = "shared";
  }
  const m = new THREE.Mesh(ladleGeo, toolMat);
  return new THREE.Group().add(m);
}

const bend = new THREE.Quaternion();
const turn = new THREE.Euler();
const LEGS: readonly (readonly [string, number])[] = [["thighL", 0.1], ["shinL", 1.45], ["footL", 0.5], ["thighR", -1.57], ["shinR", 1.57], ["footR", 0]];

/** Brings a posed body down on its left knee, `k` of the way; the back and arms keep what they were doing. */
export function kneel(rig: Rig, k: number) {
  for (const [name, x] of LEGS) rig.bones[name]?.quaternion.slerp(bend.setFromEuler(turn.set(x, 0, 0)), k);
  const { hips, thighL, shinL } = rig.rest;
  if (!hips || !thighL || !shinL || !rig.bones.hips) return;
  // the thigh stands upright on a knee a hand's breadth thick
  const y = 0.06 - shinL.y - thighL.y;
  rig.bones.hips.position.y += (y - rig.bones.hips.position.y) * k;
}
