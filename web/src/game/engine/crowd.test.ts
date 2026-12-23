import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { CrowdBatch, type Person } from "./crowd.ts";

const COSTUME = { skin: 0xc9a07c, hair: 0x3a2a1a, top: 0x555555, bottom: 0x444444, boots: 0x222222, cut: "tunic", height: 1.75 } as const;
const person = (walking: boolean): Person => ({
  x: 0, z: 0, y: 0, yaw: 0, scale: 1, walking, phase: 0.25, show: true, shade: new THREE.Color(1, 1, 1),
});
const animSpeed = (batch: CrowdBatch) =>
  (batch.mesh.geometry.getAttribute("aAnim") as THREE.InstancedBufferAttribute).getZ(0);

test("walk cycle speed follows the member's pace, not a fixed rate", () => {
  const batch = new CrowdBatch({ ...COSTUME }, 1, false);
  batch.set(0, person(true), 0.8);
  assert.ok(Math.abs(animSpeed(batch) - 0.8) < 1e-6);
  // same walking state, faster member: feet must not slide at the old rate
  batch.set(0, person(true), 1.15);
  assert.ok(Math.abs(animSpeed(batch) - 1.15) < 1e-6, `anim speed ${animSpeed(batch)}`);
  batch.set(0, person(false), 1.15);
  assert.ok(Math.abs(animSpeed(batch) - 0.22) < 1e-6, "idle rate");
  batch.dispose();
});

test("on Low the crowd's bounds hold everyone showing, and nobody who is not", () => {
  const batch = new CrowdBatch({ ...COSTUME }, 3, false);
  const at = (x: number, show: boolean): Person => ({ ...person(false), x, y: 0, z: 4, show });
  [at(-10, true), at(12, true), at(500, false)].forEach((p, i) => batch.set(i, p, 1));
  batch.flush(0, 3);
  const ball = batch.mesh.boundingSphere!;
  assert.equal(batch.mesh.frustumCulled, true);
  for (const x of [-10, 12]) for (const y of [0, 2.2]) assert.ok(ball.containsPoint(new THREE.Vector3(x, y, 4)));
  assert.ok(ball.radius < 20);
  [at(100, true), at(101, true), at(0, false)].forEach((p, i) => batch.set(i, p, 1));
  batch.flush(0, 3);
  assert.ok(batch.mesh.boundingSphere!.containsPoint(new THREE.Vector3(100, 1, 4)) && batch.mesh.boundingSphere!.radius < 5, "it follows them");
  assert.equal(new CrowdBatch({ ...COSTUME }, 1, true).mesh.frustumCulled, false, "with shadows it is always drawn, as before");
});
