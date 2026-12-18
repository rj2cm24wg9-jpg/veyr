import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { batchNodes, ChunkBatch, grassGeo, prep, Scatter } from "./kit.ts";
import { setLowTierModels } from "./lowTier.ts";

// one chunk (size 64) centred at (32, 32) holding 10 instances
function build() {
  const sc = new Scatter([{ geo: new THREE.BoxGeometry(1, 1, 1), mat: new THREE.MeshBasicMaterial() }], 64);
  for (let i = 0; i < 10; i++) sc.add(10 + i, 0, 10, 0);
  const root = new THREE.Group();
  sc.build(root);
  return { sc, mesh: root.children[0] as THREE.InstancedMesh };
}

test("Scatter.cull: distance bands thin instance count and restore when near", () => {
  const { sc, mesh } = build();
  const dist = 100;
  // chunk centre is (32,32); player x offsets move along x only
  const at = (d: number) => sc.cull(32 + d, 32, dist);

  at(10);
  assert.equal(mesh.count, 10);
  assert.equal(mesh.visible, true);

  at(60);
  assert.equal(mesh.count, 5);
  assert.equal(mesh.visible, true);

  at(90);
  assert.equal(mesh.count, 3);
  assert.equal(mesh.visible, true);

  at(dist + 64 * 0.75 + 1);
  assert.equal(mesh.visible, false);

  at(10);
  assert.equal(mesh.count, 10);
  assert.equal(mesh.visible, true);
});

test("Scatter.cull: distance 0 hides everything (Low grass ring)", () => {
  const { sc, mesh } = build();
  sc.cull(32, 32, 100);
  assert.equal(mesh.visible, true);
  assert.equal(mesh.count, 10);
  // Low passes a grass distance of 0: nothing draws, instead of a quarter of every tuft within 36 m
  sc.cull(32, 32, 0);
  assert.equal(mesh.visible, false);
  sc.cull(32, 32, 100);
  assert.equal(mesh.visible, true);
  assert.equal(mesh.count, 10);
});

test("Medium grass culls tight bounds and reduces blades without dropping tufts", () => {
  const geom = grassGeo(3, 14);
  const sc = new Scatter([{ geo: geom, mat: new THREE.MeshBasicMaterial() }], 48);
  sc.add(0, 0, -36);
  sc.add(1, 0, -36);
  const root = new THREE.Group();
  sc.build(root);
  const mesh = root.children[0] as THREE.InstancedMesh;
  const camera = new THREE.PerspectiveCamera(60, 1, .1, 100);
  camera.updateMatrixWorld();
  const view = { frustum: new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix), focalPixels: 320 };
  sc.cull(0, 0, 40, view);
  assert.equal(mesh.visible, true);
  const tuples = [null, root, camera, geom, mesh.material, null] as unknown as Parameters<typeof mesh.onBeforeRender>;
  mesh.onBeforeRender(...tuples);
  assert.ok(geom.drawRange.count > 0 && geom.drawRange.count < geom.index!.count);
  assert.equal(geom.drawRange.count % 18, 0);
  assert.ok(mesh.count > 0);
  mesh.onAfterRender(...tuples);
  assert.equal(geom.drawRange.count, Infinity);
  camera.rotateY(Math.PI);
  camera.updateMatrixWorld();
  view.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  sc.cull(0, 0, 40, view);
  assert.equal(mesh.visible, false);
  sc.cull(0, 5, 40, view);
  assert.equal(mesh.visible, false);
  sc.cull(0, 0, 60);
  assert.equal(mesh.visible, true);
  mesh.onBeforeRender(...tuples);
  assert.equal(geom.drawRange.count, Infinity);
  mesh.onAfterRender(...tuples);
});

test("PERF-07: batchNodes draws every prop from one mesh and follows each holder", () => {
  const holders = [0, 1, 2].map((i) => {
    const h = new THREE.Group();
    h.position.set(i * 4, 0, 0);
    return h;
  });
  const batch = batchNodes(holders.map((holder) => ({ geo: prep(new THREE.BoxGeometry(1, 1, 1)), holder })), new THREE.MeshLambertMaterial());
  assert.equal(batch.instanceCount, 3);
  const m = new THREE.Matrix4();
  batch.getMatrixAt(2, m);
  assert.equal(new THREE.Vector3().setFromMatrixPosition(m).x, 8);
  // harvesting scales the holder; the batch follows on the next matrix update
  holders[1].scale.setScalar(0.35);
  holders[1].updateMatrixWorld(true);
  batch.getMatrixAt(1, m);
  assert.ok(Math.abs(new THREE.Vector3().setFromMatrixScale(m).x - 0.35) < 1e-6);
  holders[0].visible = false;
  holders[0].updateMatrixWorld(true);
  assert.equal(batch.getVisibleAt(0), false);
});

test("PERF-08: on Low a ChunkBatch key draws from one BatchedMesh and culls chunk by chunk", () => {
  setLowTierModels(() => true);
  try {
    const cb = new ChunkBatch(64, 180);
    const mat = new THREE.MeshLambertMaterial();
    const near = new THREE.BoxGeometry(1, 1, 1);
    const far = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    cb.add("leaf", mat, near, 10, 0, 10, 0, 1, 1, false, undefined, far);
    cb.add("leaf", mat, near, 300, 0, 10, 0, 1, 1, false, undefined, far);
    const root = new THREE.Group();
    cb.build(root);
    assert.equal(root.children.length, 1);
    const batch = root.children[0] as THREE.BatchedMesh;
    assert.ok(batch.isBatchedMesh);
    assert.equal(batch.instanceCount, 4); // near and far for each of the two chunks
    cb.cull(10, 10);
    // the player's chunk draws near, the chunk ~290 m away is out of range
    assert.deepEqual([0, 1, 2, 3].map((i) => batch.getVisibleAt(i)), [true, false, false, false]);
    cb.cull(200, 10);
    // now both chunks are past the near limit and in range: far twins only
    assert.deepEqual([0, 1, 2, 3].map((i) => batch.getVisibleAt(i)), [false, true, false, true]);
  } finally {
    setLowTierModels(() => false);
  }
});
