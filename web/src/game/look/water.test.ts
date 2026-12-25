import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { WeatherScaffold } from "../engine/atmosphere.ts";
import { WATER } from "../engine/kit.ts";
import { Falling, FALLING } from "./falling.ts";
import { Lightning, strokeAt } from "./lightning.ts";
import { mistGeometry } from "./mist.ts";
import { sheds } from "./roofs.ts";
import { shoreGeometry } from "./shore.ts";
import { pool, WATER_PARS } from "./water.ts";
import { chopPixels, depthMap, DEPTHS, pebblePixels, snagWeed } from "./watertex.ts";
import { SKY_NOW, SKYLESS } from "./weathered.ts";

test("water pictures tile, and the bed has both stones and gaps", () => {
  const n = 64, chop = chopPixels(n, 8), bed = pebblePixels(n, 6);
  for (const [px, most] of [[chop, 90], [bed, 200]] as const) {
    let seam = 0;
    for (let y = 0; y < n; y++) for (let c = 0; c < 2; c++) seam = Math.max(seam, Math.abs(px[(y * n) * 4 + c] - px[(y * n + n - 1) * 4 + c]));
    assert.ok(seam < most, `seam ${seam}`);
  }
  const high = Array.from({ length: n * n }, (_, i) => bed[i * 4 + 3]);
  assert.ok(Math.min(...high) < 30 && Math.max(...high) > 180);
});

test("a depth map holds dry land above the waterline and water below it", () => {
  const whole = depthMap({ x: -10, z: 5, w: 20, d: 40 }, 0, (x) => (x < 0 ? 0.5 : -1), 32), { map, at } = whole;
  assert.equal(map.format, THREE.RGFormat, "above Low the second channel holds what stands in the water");
  const px = map.image.data as Uint8Array, deep = (i: number) => (px[i * 2] / 255) * DEPTHS.span - DEPTHS.dry;
  assert.ok(Math.abs(deep(2) + 0.5) < 0.02 && Math.abs(deep(29) - 1) < 0.02);
  assert.deepEqual(at.toArray(), [-10, 5, 1 / 20, 1 / 40]);
  const held = () => Array.from({ length: 32 * 32 }, (_, i) => px[i * 2 + 1]);
  assert.ok(held().every((v) => v === 0), "nothing stands in it yet");
  const was = Array.from({ length: 32 * 32 }, (_, i) => px[i * 2]);
  snagWeed(whole, 5, 25, 3);
  const at5 = held().reduce((best, v, i, all) => (v > all[best] ? i : best), 0);
  assert.ok(Math.abs(((at5 % 32) + 0.5) / 32 * 20 - 10 - 5) < 0.7 && Math.abs((Math.floor(at5 / 32) + 0.5) / 32 * 40 + 5 - 25) < 1.3, "the weed gathers where the trunk is");
  assert.ok(held()[0] === 0 && was.every((v, i) => v === px[i * 2]), "and the depth is left alone");
  assert.doesNotThrow(() => snagWeed(whole, 400, 400, 3), "a trunk off the map is nobody's");
});

test("a pool finds every hook it needs in three's own shader", () => {
  const depth = depthMap({ x: 0, z: 0, w: 1, d: 1 }, 0, () => 0, 4);
  const mat = pool(new THREE.MeshPhongMaterial(), WATER, { flow: [0, 0], depth, scum: 1, murk: 1 });
  const lib = THREE.ShaderLib.phong, shader = { uniforms: {} as Record<string, unknown>, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  for (const part of [WATER_PARS, "float wDeep", "wMirror(N", "#define W_FINE", SKYLESS]) assert.ok(shader.fragmentShader.includes(part));
  assert.ok(shader.vertexShader.includes("vWPos ="));
});

test("rain and snow change their counts with the preset, at once", () => {
  const f = new Falling("low"), at = new THREE.Vector3(), seen = (o: THREE.Object3D) => ((o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount;
  const rain = () => { f.update(0.016, at, at, 1, "rain", 1, 0.5, 1, true); return seen(f.rain); };
  assert.equal(rain(), FALLING.low.rain);
  assert.ok(!f.far.visible && !f.hits.visible, "Low draws the streaks and nothing more");
  f.retier("ultra");
  assert.equal(rain(), FALLING.ultra.rain);
  assert.equal(f.rain.geometry.getAttribute("aSeed").count, FALLING.ultra.rain);
  assert.ok(f.far.visible);
  assert.ok((f.rain.geometry.index!.count / 3) * FALLING.low.rain <= 260, "no more on Low than a few hundred triangles");
});

test("the world is told of the rain, and forgets it under a roof", () => {
  const w = new WeatherScaffold("low"), at = new THREE.Vector3();
  w.setWeather("rain", 0.8, 0.4, 0.2);
  w.update(0.016, at, 5);
  assert.ok(SKY_NOW[0] > 0.9 && SKY_NOW[2] === Math.fround(0.8));
  w.setWeather("rain", 0.8, 0.4, -1);
  w.update(0.016, at, 5.1);
  assert.ok(SKY_NOW[0] === 0 && SKY_NOW[2] === 0);
});

test("lightning stutters, dies away, and is one dim swell for those who ask for calm", () => {
  assert.ok(strokeAt(0, false) === 1 && strokeAt(0.09, false) < 0.3 && strokeAt(0.215, false) > 0.8 && strokeAt(1.2, false) === 0);
  let most = 0, turns = 0, was = 0, up = true;
  for (let t = 0; t < 2; t += 0.02) { const v = strokeAt(t, true); most = Math.max(most, v); if (up && v < was) { up = false; turns++; } else if (!up && v > was) { up = true; turns++; } was = v; }
  assert.ok(most < 0.25 && turns === 1, "it never flickers");
  const l = new Lightning(false), eye = new THREE.Vector3(100, 5, 40);
  l.update(0.016, 0, eye);
  assert.ok(!l.mesh.visible);
  l.update(0.016, 1, eye);
  l.update(0.016, 0.95, eye);
  assert.ok(l.mesh.visible && SKY_NOW[11] > 0);
  const p = l.mesh.geometry.getAttribute("position").array as Float32Array;
  assert.ok(p.every(Number.isFinite));
  assert.ok(Math.hypot(SKY_NOW[8], SKY_NOW[9], SKY_NOW[10]) - 1 < 1e-3);
  for (let i = 0; i < 200; i++) l.update(0.016, 0, eye);
  assert.ok(!l.mesh.visible);
});

test("the wet margin and the mist follow the ground, inside a small budget", () => {
  const line = Array.from({ length: 60 }, (_, i) => ({ x: i, z: 0, y: 0 })), ground = (_x: number, z: number) => Math.abs(z) * 0.4 - 1;
  const shoreG = shoreGeometry([{ line, half: 4 }], ground), p = shoreG.getAttribute("position"), w = shoreG.getAttribute("aWet");
  for (let i = 0; i < p.count; i++) assert.ok(Math.abs(p.getY(i) - ground(0, p.getZ(i)) - 0.035) < 1e-4 && Math.abs(w.getX(i) - ground(0, p.getZ(i))) < 1e-4);
  assert.ok(shoreG.index!.count / 3 <= 59 * 2 * 16);
  const m = mistGeometry([{ line, half: 4 }], ground), soft = m.getAttribute("aSoft"), q = m.getAttribute("position");
  for (let i = 0; i < q.count; i++) if (q.getY(i) <= ground(0, q.getZ(i))) assert.equal(soft.getX(i), 0, "no line where it meets the bank");
});

test("walls and roofs keep the rain off; leaves, glass and people do not", () => {
  const mesh = (cat: string, mat: THREE.Material) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.userData.cat = cat; return m; };
  assert.ok(sheds(mesh("building", new THREE.MeshBasicMaterial())) && sheds(mesh("water", new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }))));
  assert.ok(!sheds(mesh("foliage", new THREE.MeshBasicMaterial())) && !sheds(mesh("actor", new THREE.MeshBasicMaterial())) && !sheds(mesh("prop", new THREE.MeshBasicMaterial({ alphaTest: 0.5 }))) && !sheds(mesh("building", new THREE.MeshBasicMaterial({ transparent: true }))));
});
