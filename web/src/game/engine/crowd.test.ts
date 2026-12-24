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

test("a stretch starts at its beginning whenever it starts, and lifts both hands over the head", () => {
  const outfit = { skin: 0xffffff, hair: 0, top: 0, bottom: 0 };
  const costume = { boots: 0x222222, cut: "tunic", height: 1.75 } as const;
  const batch = new CrowdBatch(costume, [outfit], false);
  const p: Person = { x: 0, y: 0, z: 0, yaw: 0, scale: 1, clip: "idle", phase: 0.37, show: true, outfit };
  batch.set(0, p, 1);
  batch.flush(41.3, 1);
  batch.set(0, { ...p, clip: "wake" }, 1);
  const anim = batch.mesh.geometry.getAttribute("aAnim");
  const cycle = (41.3 * anim.getZ(0) + anim.getX(0)) % 1;
  assert.ok(Math.min(cycle, 1 - cycle) < 1e-4, `starts ${cycle} of the way in`);
  const b = bakeCostume(costume), n = b.geometry.getAttribute("position").count, data = b.vat.image.data as Float32Array;
  const top = (f: number) => { let y = 0; for (let i = 0; i < n; i++) y = Math.max(y, data[((CLIPS.indexOf("wake") * FRAMES + f) * n + i) * 4 + 1]); return y; };
  assert.ok(top(FRAMES / 2) > top(0) + 0.15, `${top(0)} to ${top(FRAMES / 2)}`);
});

test("on Low the crowd's bounds hold everyone showing, and nobody who is not", () => {
  const batch = new CrowdBatch({ ...COSTUME }, [OUTFIT, OUTFIT, OUTFIT], false);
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
  assert.equal(new CrowdBatch({ ...COSTUME }, [OUTFIT], true).mesh.frustumCulled, false, "with shadows it is always drawn, as before");
});
