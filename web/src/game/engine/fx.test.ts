import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Decal, Flashes } from "./fx.ts";

function opacity(parent: THREE.Group, i: number): number {
  return ((parent.children[i] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity;
}

test("flashes fade from their own starting opacity (arc 0.7, ring 0.8)", () => {
  const parent = new THREE.Group();
  const flashes = new Flashes(parent);
  flashes.arc(0, 1, 0, 0, 2, false);
  flashes.ring(0, 0, 0, 2);
  flashes.update(0);
  assert.equal(opacity(parent, 0), 0.7, "arc must not jump from 0.7 to the ring's 0.8 on first update");
  assert.equal(opacity(parent, 1), 0.8);
  flashes.update(0.08); // half the arc's 0.16s life
  assert.ok(Math.abs(opacity(parent, 0) - 0.35) < 1e-9, `arc half-life opacity ${opacity(parent, 0)}`);
});

test("a cone or a lane is drawn ahead of whoever casts it, and fills away from them", () => {
  const d = new Decal({ value: 0 });
  const uv = d.mesh.geometry.getAttribute("uv");
  const pos = d.mesh.geometry.getAttribute("position");
  for (const shape of [1, 2] as const) for (const yaw of [0, 0.7, Math.PI / 2, -2.4]) {
    d.show(shape, 10, 0, -4, yaw, 3, 0.5, { half: 0.6, w: 1 });
    d.mesh.updateMatrixWorld(true);
    // the shader's far end is uv.y = 1: that edge must lie the shape's full length along the caster's facing
    const far = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < uv.count; i++) if (uv.getY(i) > 0.5) { far.add(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(d.mesh.matrixWorld)); n++; }
    far.divideScalar(n);
    const ahead = (far.x - 10) * Math.sin(yaw) + (far.z + 4) * Math.cos(yaw);
    assert.ok(Math.abs(ahead - 3) < 1e-6, `shape ${shape} at yaw ${yaw}: its far end is ${ahead.toFixed(2)} m ahead, not 3`);
  }
});
