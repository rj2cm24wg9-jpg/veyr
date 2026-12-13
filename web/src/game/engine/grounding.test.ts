import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildRealisticHuman, Poser, poseHuman, type HumanAction } from "./rig.ts";
import { strideAmp } from "./procedural-locomotion.ts";

/**
 * GROUNDING-01 regression tests.
 *
 * Root cause (see rig.ts `groundedHipsY`): the player state `P.y` is snapped
 * to the terrain every frame in Game.ts, so the float was never in the
 * controller — it was in the pose. The old hips bob rose at max leg spread,
 * exactly when the swung legs shorten vertically, floating the whole body
 * up to ~0.19 m at a walk and ~0.24 m at a sprint, and the leg chain itself
 * ended 0.025 m short of the ground at rest. The hips now ride on the
 * lowest foot's sole, computed from the posed leg angles.
 *
 * The lowest point of the skinned body is measured with
 * SkinnedMesh.computeBoundingBox(), which is pose-aware; the group origin is
 * the terrain surface, so a grounded character reads boxMinY ~= 0.
 * Terrain height itself is not re-tested here: buildTerrain needs a canvas,
 * and its mesh vertices and heightAt() read the same heights array with the
 * same triangle split, so the sampled height is the rendered height by
 * construction.
 */

const LOOK = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 } as const;

function settledRig(action: HumanAction, move: number, phase: number, at: number, plant = 0, block = false) {
  const rig = buildRealisticHuman({ ...LOOK });
  const poser = new Poser(rig);
  for (let i = 0; i < 80; i++)
    poseHuman(poser, { t: 1, move, phase, action, at, block, armed: true, plant }, 1 / 30);
  rig.group.updateMatrixWorld(true);
  rig.mesh.skeleton.update();
  rig.mesh.computeBoundingBox();
  return rig;
}

/** Lowest point of the posed body above the group origin (the ground). */
const soleY = (rig: ReturnType<typeof settledRig>) => rig.mesh.boundingBox!.min.y;

test("standing still: both feet on the ground, full height kept", () => {
  const rig = settledRig("none", 0, 0, 0);
  assert.ok(Math.abs(soleY(rig)) <= 0.01, `idle sole at ${soleY(rig).toFixed(3)}`);
  assert.ok(rig.mesh.boundingBox!.max.y > 1.7 && rig.mesh.boundingBox!.max.y < 1.85, `height ${rig.mesh.boundingBox!.max.y.toFixed(3)}`);
});

test("walking: the lowest foot stays on the ground through the whole gait", () => {
  const plant = strideAmp(4.2, false);
  for (let k = 0; k < 16; k++) {
    const phase = (k / 16) * Math.PI * 2;
    const y = soleY(settledRig("none", 1, phase, 0, plant));
    assert.ok(y >= -0.01 && y <= 0.01, `walk phase ${phase.toFixed(2)} sole at ${y.toFixed(3)}`);
  }
});

test("sprinting: the lowest foot stays on the ground through the whole gait", () => {
  const plant = strideAmp(6.4, true);
  for (let k = 0; k < 16; k++) {
    const phase = (k / 16) * Math.PI * 2;
    const y = soleY(settledRig("none", 6.4 / 4.2 * 1.45, phase, 0, plant));
    assert.ok(y >= -0.01 && y <= 0.01, `sprint phase ${phase.toFixed(2)} sole at ${y.toFixed(3)}`);
  }
});

test("combat and interaction poses keep the feet planted", () => {
  const actions: HumanAction[] = ["light1", "light2", "light3", "heavy", "charge", "windup", "cast", "gather", "hammer", "talk", "hurt", "march"];
  for (const action of actions) {
    const plant = action === "march" ? strideAmp(4.2, false) : 0;
    const move = action === "march" ? 1 : 0;
    for (const at of [0, 0.25, 0.5, 0.75, 1]) {
      const y = soleY(settledRig(action, move, 0.7, at, plant));
      assert.ok(y >= -0.01 && y <= 0.01, `${action} at=${at} sole at ${y.toFixed(3)}`);
    }
  }
});

test("distant LOD proxies stand on the ground instead of floating or sinking", () => {
  const rig = buildRealisticHuman({ ...LOOK });
  rig.group.updateMatrixWorld(true);
  const lod = rig.group.getObjectByName("human-lod") as THREE.LOD;
  assert.ok(lod.levels.length >= 3, `expected 3 LOD levels, got ${lod.levels.length}`);
  for (const level of lod.levels.slice(1)) {
    const box = new THREE.Box3().setFromObject(level.object);
    assert.ok(box.min.y >= -0.01 && box.min.y <= 0.01, `LOD ${level.distance} m min y ${box.min.y.toFixed(3)}`);
  }
});
