import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { CLIPS, CrowdBatch, FRAMES, STRIDE, bakeCostume, type Person } from "./crowd.ts";

const COSTUME = { boots: 0x222222, cut: "tunic", height: 1.75 } as const;
const OUTFIT = { skin: 0xc9a07c, hair: 0x3a2a1a, top: 0x555555, bottom: 0x444444 };
const person = (walking: boolean): Person => ({
  x: 0, z: 0, y: 0, yaw: 0, scale: 1, clip: walking ? "walk" : "idle", phase: 0.25, show: true, outfit: OUTFIT,
});
const animSpeed = (batch: CrowdBatch) =>
  (batch.mesh.geometry.getAttribute("aAnim") as THREE.InstancedBufferAttribute).getZ(0);

test("walk cycle speed follows the member's pace, not a fixed rate", () => {
  const batch = new CrowdBatch({ ...COSTUME }, [OUTFIT], false);
  batch.set(0, person(true), 0.8);
  assert.ok(Math.abs(animSpeed(batch) - 0.8 / STRIDE) < 1e-6);
  // same walking state, faster member: feet must not slide at the old rate
  batch.set(0, person(true), 1.15);
  assert.ok(Math.abs(animSpeed(batch) - 1.15 / STRIDE) < 1e-6, `anim speed ${animSpeed(batch)}`);
  batch.set(0, person(false), 1.15);
  assert.ok(Math.abs(animSpeed(batch) - 0.22) < 1e-6, "idle rate");
  batch.dispose();
});

test("one walk cycle covers the ground its planted feet push back, so feet do not slide", () => {
  const b = bakeCostume({ ...COSTUME });
  const n = b.geometry.getAttribute("position").count, data = b.vat.image.data as Float32Array;
  // a sole vertex of the left boot, where it is set down and where it is lifted (a half cycle apart)
  let i = 0;
  for (let k = 0; k < n; k++) if (data[k * 4 + 1] < data[i * 4 + 1] - 1e-6 && data[k * 4] < 0) i = k;
  const z = (f: number) => data[((CLIPS.indexOf("walk") * FRAMES + f) * n + i) * 4 + 2];
  const push = z(FRAMES / 4) - z((FRAMES * 3) / 4);
  assert.ok(Math.abs(2 * push - STRIDE) / STRIDE < 0.05, `feet push ${2 * push} m, the walk covers ${STRIDE} m`);
});
