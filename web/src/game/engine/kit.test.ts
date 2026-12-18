import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { grassGeo, Scatter } from "./kit.ts";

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

test("Medium grass ring: every tuft within half the ring, alternate tufts to its edge, none beyond", () => {
  const geom = grassGeo(5, 14);
  const sc = new Scatter([{ geo: geom, mat: new THREE.MeshBasicMaterial() }], 48);
  // one 48 m chunk (0..48, 0..48), a tuft every 2 m
  const at: [number, number][] = [];
  for (let x = 1; x < 48; x += 2) for (let z = 1; z < 48; z += 2) at.push([x, z]);
  for (const [x, z] of at) sc.add(x, 0, z);
  const root = new THREE.Group();
  sc.build(root);
  const mesh = root.children[0] as THREE.InstancedMesh;
  const camera = new THREE.PerspectiveCamera(170, 1, .1, 200);
  const view = { frustum: new THREE.Frustum(), focalPixels: 320 };
  const stand = (x: number, z: number) => {
    camera.position.set(x, 1.6, z);
    camera.lookAt(x + 10, 0, z + 10);
    camera.updateMatrixWorld();
    view.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    sc.cull(x, z, 25, view);
  };
  const drawn = () => {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), out: string[] = [];
    for (let i = 0; i < mesh.count; i++) out.push(p.setFromMatrixPosition((mesh.getMatrixAt(i, m), m)).x + "," + p.z);
    return out;
  };
  const check = (x: number, z: number) => {
    const got = drawn();
    const set = new Set(got);
    assert.equal(set.size, got.length, "no tuft twice");
    let band = 0;
    at.forEach(([tx, tz], i) => {
      const d = Math.hypot(tx - x, tz - z);
      if (d <= 12.5) assert.ok(set.has(tx + "," + tz), `tuft ${d.toFixed(1)} m off is drawn`);
      else if (d > 25) assert.ok(!set.has(tx + "," + tz), `tuft ${d.toFixed(1)} m off is not drawn`);
      else if (i % 2 === 0) band++;
    });
    const inner = at.filter(([tx, tz]) => Math.hypot(tx - x, tz - z) <= 12.5).length;
    assert.equal(got.length, inner + band);
  };
  // at the chunk's corner its centre is 33 m away, which the old centre rule thinned to a quarter of every tuft,
  // the ones underfoot included
  stand(0.5, 0.5);
  assert.equal(mesh.visible, true);
  check(0.5, 0.5);
  // a short step keeps the packed set; a longer one repacks it around the new spot
  stand(1.5, 0.5);
  check(0.5, 0.5);
  stand(20, 30);
  check(20, 30);
  // culled without a view (another tier), every tuft is back in build order under the per-chunk rule
  sc.cull(20, 30, 25);
  assert.equal(mesh.count, at.length);
  assert.equal(drawn()[0], at[0][0] + "," + at[0][1]);
  stand(20, 30);
  check(20, 30);
});
