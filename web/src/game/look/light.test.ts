import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createSunShadows, SHADOW_PLANS, SKY_MAP, snapToTexels } from "./sun-shadows.ts";
import { daylight, keyShare, MOON_KEY } from "./daylight.ts";
import { cloudEdge, cloudShade, skyMood } from "./clouds.ts";

const dir = new THREE.Vector3(0.5, 0.6, -0.4).normalize();

test("the shadow frustum only ever moves by whole texels, so edges do not crawl while walking", () => {
  const texel = 0.02, right = new THREE.Vector3().crossVectors(dir.clone().negate(), new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, dir.clone().negate()).normalize();
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < 40; i++) {
    snapToTexels(i * 0.013, i * 0.007, dir, texel, a);
    snapToTexels((i + 1) * 0.013, (i + 1) * 0.007, dir, texel, b);
    for (const axis of [right, up]) {
      const steps = (b.dot(axis) - a.dot(axis)) / texel;
      assert.ok(Math.abs(steps - Math.round(steps)) < 1e-6, `moved ${steps} texels`);
    }
  }
});

test("the shadow settings: off draws nothing, and only Sharp and Soft pay for a second map", () => {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight();
  scene.add(sun, sun.target);
  const s = createSunShadows(scene, sun);
  const lights = () => scene.children.filter((c) => (c as THREE.DirectionalLight).isDirectionalLight);
  assert.equal(lights()[0], sun, "the sun stays the scene's first directional light");
  for (let level = 0; level < SHADOW_PLANS.length; level++) {
    s.set(level);
    assert.equal(sun.castShadow, level > 0);
    assert.equal(s.far.visible && s.far.castShadow, level >= 3, `level ${level}`);
    assert.equal(s.far.intensity, 0, "the second light only carries a map");
    assert.equal(sun.shadow.mapSize.x, SHADOW_PLANS[level].texels);
  }
});

test("with two maps no ordinary picture draws both, and each is drawn often enough", () => {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight();
  scene.add(sun, sun.target);
  const s = createSunShadows(scene, sun);
  s.set(3);
  s.follow(dir, 0, 0, 0, 1);
  s.tick(false); // the first picture after a change draws both
  assert.ok(sun.shadow.needsUpdate && s.far.shadow.needsUpdate);
  let near = 0, wide = 0, both = 0;
  for (let i = 0; i < 40; i++) {
    s.tick(false);
    if (sun.shadow.needsUpdate) near++;
    if (s.far.shadow.needsUpdate) wide++;
    if (sun.shadow.needsUpdate && s.far.shadow.needsUpdate) both++;
  }
  assert.equal(both, 0);
  assert.equal(near, 20);
  assert.equal(wide, 10);
  s.follow(dir, 300, 0, 0, 1); // a jump across the land
  s.tick(false);
  assert.ok(sun.shadow.needsUpdate && s.far.shadow.needsUpdate, "both maps are of another place, so both are drawn");
});

test("the sky map is drawn with everyone hidden, on a turn the wide map gives up, and only when the player has gone some way", () => {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(), wolf = new THREE.Group(), tree = new THREE.Group();
  wolf.userData.cat = "actor";
  scene.add(sun, sun.target, wolf, tree);
  const seen: string[] = [];
  const drawer = {
    needsUpdate: false,
    render(lights: THREE.Light[], _world: THREE.Scene, _camera: THREE.Camera) {
      for (const l of lights as THREE.DirectionalLight[]) {
        if (!l.shadow.needsUpdate) continue;
        seen.push(`${l.name || "sun"}:${wolf.visible ? "wolf" : ""}${tree.visible ? "tree" : ""}`);
        l.shadow.needsUpdate = false; // as three does once a map is drawn
      }
    },
  };
  const s = createSunShadows(scene, sun, drawer), lights = [sun, s.far, s.sky];
  s.set(3, true);
  const picture = (x: number) => {
    seen.length = 0;
    s.follow(dir, x, 0, 0, 1);
    s.tick(false);
    drawer.render(lights, scene, new THREE.Camera());
    return [...seen];
  };
  assert.deepEqual(picture(0), ["sky-map:tree", "sun:wolftree", "sun-wide-shadow:wolftree"], "the first picture draws them all");
  assert.ok(wolf.visible, "and everyone is back");
  for (let i = 0; i < 60; i++) assert.ok(!picture(0).some((d) => d.startsWith("sky-map")), "standing still, it is kept");
  let drawn = 0;
  for (let i = 1; i <= 60; i++) {
    const p = picture(i * 0.2);
    if (!p.some((d) => d.startsWith("sky-map"))) continue;
    drawn++;
    assert.equal(p.length, 1, "it has the picture to itself");
  }
  assert.equal(drawn, Math.floor(12 / SKY_MAP.step));
  s.set(3, false);
  assert.ok(!s.sky.visible, "Contact shading off: no third map");
  s.set(1, true);
  assert.ok(!s.sky.visible, "nor without the wide one: its place among the lights is fixed");
});

test("the close map covers what is in front of the player as well as the player", () => {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight();
  scene.add(sun, sun.target);
  const s = createSunShadows(scene, sun);
  s.set(3);
  s.follow(dir, 10, 20, 0, 5);
  const p = s.plan, ahead = sun.target.position.clone();
  assert.ok(ahead.distanceTo(new THREE.Vector3(10, 0, 20)) < p.half * 0.75, "the player is well inside");
});

test("day light: no hour jumps, the sun leads the fill by day, and the lens never closes", () => {
  let was = { ...daylight(0) };
  for (let h = 0.05; h <= 24; h += 0.05) {
    const d = { ...daylight(h) };
    assert.ok(Math.abs(d.ev - was.ev) < 0.05 && Math.abs(d.hemi - was.hemi) < 0.12, `hour ${h.toFixed(2)}`);
    assert.ok(d.ev >= 0 && d.ev <= 1);
    if (h > 7 && h < 18) assert.ok(d.sun > 1 && d.hemi < 0.6, `hour ${h.toFixed(2)}`);
    assert.ok(d.fill >= 1.2 && d.fill <= 1.8 && Math.abs(d.fill - was.fill) < 0.05, `shade at ${h.toFixed(2)}`);
    was = d;
  }
});

test("after dark the key light is the moon, and the change of hands happens while neither shines", () => {
  assert.deepEqual(keyShare(20), { moon: false, k: 1 });
  assert.deepEqual(keyShare(-20), { moon: true, k: 1 });
  for (let el = -20, was = keyShare(-20); el < 20; el += 0.1) {
    const now = keyShare(el);
    if (now.moon !== was.moon) assert.ok(now.k < 0.01 && was.k < 0.01, `at ${el.toFixed(1)} degrees`);
    was = now;
  }
  assert.ok(MOON_KEY[1] > 0.4, "it comes from above");
});

test("clouds: more cover begins sooner; no shade at night, under a grey sky or from a low sun", () => {
  assert.ok(cloudEdge(0.6)[0] < cloudEdge(0.3)[0]);
  assert.ok(cloudShade(0.7, 1, 0) > 0.4);
  assert.equal(cloudShade(0.7, 0, 0), 0);
  assert.equal(cloudShade(0.7, 1, 1), 0);
  assert.equal(cloudShade(0.05, 1, 0), 0);
  for (let h = 0; h < 200; h++) assert.ok(skyMood(h) >= 0 && skyMood(h) <= 1);
});
