// A land in which something moves in every frame, as most do. node --experimental-strip-types --test src/game/engine/shadow-cache.run.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { ShadowCache } from "./shadow-cache.ts";

function land() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), light = new THREE.DirectionalLight(), cache = new ShadowCache();
  light.position.set(0, 30, 30);
  scene.add(light, light.target);
  const put = (x: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial());
    m.position.x = x;
    m.castShadow = true;
    scene.add(m);
    return m;
  };
  let looked = 0;
  const post = put(1), walker = put(-1), test_ = post.intersectsFrustum.bind(post);
  post.intersectsFrustum = (f) => (looked++, test_(f));
  const frame = () => (scene.updateMatrixWorld(), cache.needsUpdate(scene, camera, light, "over"));
  return { scene, light, cache, post, walker, frame, looked: () => looked };
}

test("while someone walks about every frame is redrawn, without going through the land each time", () => {
  const l = land();
  for (let i = 0; i < 6; i++) { l.walker.position.x += 0.01; assert.equal(l.frame(), true); }
  const before = l.looked();
  for (let i = 0; i < 20; i++) { l.walker.position.x += 0.01; assert.equal(l.frame(), true); }
  assert.equal(l.looked(), before);
});

test("what moved meanwhile, and stopped with the walker, is redrawn once they stand still; then nothing is", () => {
  const l = land();
  for (let i = 0; i < 12; i++) { l.walker.position.x += 0.01; l.frame(); }
  l.post.position.y = 0.3;
  assert.equal(l.frame(), true, "the walker stands still, the post does not");
  assert.equal(l.frame(), false);
  assert.equal(l.frame(), false);
  l.post.position.y = 0;
  assert.equal(l.frame(), true);
  assert.equal(l.frame(), false);
});

test("a walker who leaves, hides or is taken away does not keep the shadows from resting", () => {
  for (const go of [(m: THREE.Mesh) => m.removeFromParent(), (m: THREE.Mesh) => { m.visible = false; }, (m: THREE.Mesh) => { m.position.x = 1000; }]) {
    const l = land();
    for (let i = 0; i < 12; i++) { l.walker.position.x += 0.01; l.frame(); }
    go(l.walker);
    assert.equal(l.frame(), true);
    assert.equal(l.frame(), false);
  }
});

test("a player who runs on and stops gets one more redraw, then rest", () => {
  const l = land();
  for (let i = 0; i < 12; i++) { l.light.target.position.x += 0.05; l.light.position.x += 0.05; assert.equal(l.frame(), true); }
  assert.equal(l.frame(), true);
  assert.equal(l.frame(), false);
});
