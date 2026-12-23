import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createTemporal, jitterAt, SHUTTER_SECONDS, shutterShare } from "./temporal.ts";

const setup = () => {
  const camera = new THREE.PerspectiveCamera(60, 2, 0.15, 1500);
  camera.position.set(200, 6, -340);
  camera.lookAt(210, 4, -300);
  const t = createTemporal(new THREE.Scene(), camera, new THREE.DepthTexture(1, 1));
  t.setSize(200, 100);
  return { camera, t };
};

test("the camera shift stays inside a pixel, averages to its middle and repeats", () => {
  let sx = 0, sy = 0;
  for (let i = 0; i < 16; i++) {
    const [x, y] = jitterAt(i);
    assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5);
    sx += x / 16;
    sy += y / 16;
  }
  assert.ok(Math.abs(sx) < 0.05 && Math.abs(sy) < 0.05);
  assert.deepEqual(jitterAt(3), jitterAt(19));
});

test("the shift moves the picture by exactly that part of a pixel and never outlives the frame", () => {
  const { camera, t } = setup();
  const before = camera.projectionMatrix.clone(), inverse = camera.projectionMatrixInverse.clone();
  camera.updateMatrixWorld();
  const p = new THREE.Vector3(215, 7, -290);
  const plain = p.clone().project(camera);
  t.begin(1 / 60);
  const shifted = p.clone().project(camera);
  const [jx, jy] = jitterAt(t.history.frame);
  assert.ok(Math.abs((shifted.x - plain.x) * 100 - jx) < 1e-6);
  assert.ok(Math.abs((shifted.y - plain.y) * 50 - jy) < 1e-6);
  t.end();
  assert.deepEqual(camera.projectionMatrix.elements, before.elements);
  assert.deepEqual(camera.projectionMatrixInverse.elements, inverse.elements);
});

test("last frame's place of a point follows the camera, and a cut forgets it", () => {
  const { camera, t } = setup();
  t.begin(1 / 60);
  t.end();
  const point = new THREE.Vector3(212, 5, -300);
  camera.updateMatrixWorld();
  const was = point.clone().project(camera);
  const where = () => {
    const v = point.clone().applyMatrix4(camera.matrixWorldInverse);
    const c = new THREE.Vector4(v.x, v.y, v.z, 1).applyMatrix4(t.history.viewToLast);
    return [c.x / c.w, c.y / c.w];
  };
  (t.resolve as { render(...a: unknown[]): void }).render({ setRenderTarget() {}, render() {} }, null, new THREE.WebGLRenderTarget(1, 1));
  assert.equal(t.ready, true);
  camera.position.x += 0.4;
  camera.rotateY(0.03);
  t.begin(1 / 60);
  assert.equal(t.ready, true);
  let [x, y] = where();
  assert.ok(Math.abs(x - was.x) < 1e-6 && Math.abs(y - was.y) < 1e-6);
  t.end();
  camera.position.x += 40; // a teleport nobody announced
  t.begin(1 / 60);
  assert.equal(t.ready, false);
  [x, y] = where();
  const now = point.clone().applyMatrix4(camera.matrixWorldInverse).applyMatrix4(new THREE.PerspectiveCamera(60, 2, 0.15, 1500).projectionMatrix);
  assert.ok(Math.abs(x - now.x) < 1e-6 && Math.abs(y - now.y) < 1e-6);
  t.end();
});

test("the shutter is a fixed time: slow frames do not smear more, and a frozen clock not at all", () => {
  assert.equal(shutterShare(0, 1), 0);
  assert.equal(shutterShare(1 / 60, 0), 0);
  assert.ok(Math.abs(shutterShare(1 / 30, 1) * (1 / 30) - SHUTTER_SECONDS) < 1e-9);
  assert.equal(shutterShare(1 / 500, 1), 1);
});
