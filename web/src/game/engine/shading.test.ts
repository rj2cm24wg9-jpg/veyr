import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { alignEnvironment, HDR_SUN_AZIMUTH, iblSpecular } from "./ibl.ts";
import { AIR, beginScreen, encodeAir, endScreen, installShading, screenState, setAir } from "./shading.ts";

installShading();

test("every lit and fogged material shares one set of air and screen values, clones and own hooks included", () => {
  for (const type of ["standard", "physical", "lambert", "phong"] as const) {
    const u = THREE.UniformsUtils.clone(THREE.ShaderLib[type].uniforms);
    assert.equal(u.vkAir.value, AIR, type);
    assert.equal(u.vkView.value, screenState, type);
    // three puts null where a render target's own texture stands, so nothing may stand there but a stand-in
    for (const map of ["vkHistory", "vkCloudMap"]) {
      assert.ok(u[map].value?.isTexture, `${type}.${map}`);
      assert.equal(u[map].value, THREE.ShaderLib[type].uniforms[map].value, `${type}.${map}`);
    }
  }
  assert.equal(THREE.UniformsUtils.clone(THREE.ShaderLib.basic.uniforms).vkAir.value, AIR);
  assert.equal(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]).vkAir.value, AIR);
});

test("installing twice does not patch twice", () => {
  const before = THREE.ShaderChunk.lights_pars_begin;
  installShading();
  assert.equal(THREE.ShaderChunk.lights_pars_begin, before);
});

test("the sun's contact shadow and the reflection march sit behind the shadow-map define, which Low never sets", () => {
  assert.match(THREE.ShaderChunk.lights_pars_begin, /#ifdef USE_SHADOWMAP\s+uniform highp sampler2D vkHistory/);
  assert.match(THREE.ShaderChunk.lights_fragment_maps, /#ifdef USE_SHADOWMAP\s+vec4 vkSsr/);
  assert.match(THREE.ShaderChunk.lights_fragment_begin, /UNROLLED_LOOP_INDEX == 0[\s\S]{0,120}receiveShadow[\s\S]{0,160}vkContact/);
});

test("nothing is marched until a resolved picture is on the GPU, and never after the main picture", () => {
  const texture = new THREE.Texture();
  const h = { texture, width: 100, height: 50, viewToLast: new THREE.Matrix4(), frame: 3 };
  const gpu = {};
  let ready = false;
  const renderer = { properties: { get: () => (ready ? { __webglTexture: gpu } : {}) } } as unknown as THREE.WebGLRenderer;
  beginScreen(renderer, h, 0.7, 0.9);
  assert.deepEqual([screenState[16], screenState[17]], [0, 0]);
  ready = true;
  beginScreen(renderer, h, 0.5, 0.75);
  assert.deepEqual([screenState[16], screenState[17], screenState[20], screenState[21]], [0.5, 0.75, 100, 50]);
  endScreen();
  assert.deepEqual([screenState[16], screenState[17]], [0, 0]);
});

test("Low blends its haze after display encoding, so the glow colour is encoded for it", () => {
  const sun = new THREE.Vector3(0, 1, 0), glow = new THREE.Color(0.2, 0.2, 0.2);
  setAir(sun, glow, 0.5, 1, 2);
  assert.ok(Math.abs(AIR[4] - 0.2) < 1e-6);
  encodeAir(true);
  assert.ok(AIR[4] > 0.45);
  encodeAir(true);
  assert.ok(AIR[4] < 0.5, "encoding is not applied twice");
  encodeAir(false);
  assert.ok(Math.abs(AIR[4] - 0.2) < 1e-6, "an HDR target (Low with fire on screen) gets it linear");
  assert.deepEqual([AIR[3], AIR[7], AIR[8]], [0.5, 1, 2]);
});

test("rough iron gathers the sky's light as matt cloth does, and cloth does not mirror it", () => {
  const shares = [...THREE.ShaderChunk.lights_fragment_maps.matchAll(/float vkShare = (.+);/g)].map((m) => m[1]);
  assert.equal(shares.length, 2, "one share where shadows are drawn, one for Low");
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const share = (glsl: string, roughness: number, metalness: number, mirror: number, fill: number) =>
    new Function("mix", "smoothstep", "max", "material", "vkAir", `return ${glsl}`)(mix, smoothstep, Math.max, { roughness, metalness }, [0, 0, { x: mirror, y: fill }]) as number;
  for (const [i, glsl] of shares.entries()) {
    assert.equal(share(glsl, 0.1, 0, 2.4, 1.5), 2.4, "polish mirrors the sky in full");
    assert.equal(share(glsl, 0.1, 1, 2.4, 1.5), 2.4);
    assert.ok(share(glsl, 0.9, 0, 2.4, 1.5) <= [0.24, 0.55][i], "matt cloth");
    assert.equal(share(glsl, 0.9, 1, 2.4, 1.5), 1.5, "rough iron has no other light in the shade");
    assert.equal(share(glsl, 0.9, 1, 1, 0), 1, "and under a roof");
  }
});

test("reflections follow the air: full under a bright sky, dim under a dark one, untouched under a roof", () => {
  const day = iblSpecular(false, new THREE.Color(0xcfd0c6)), storm = iblSpecular(false, new THREE.Color(0x3a4048));
  assert.ok(day > 2 && storm < 0.6 && storm > 0);
  assert.equal(iblSpecular(true, new THREE.Color(0x000000)), 1);
});

test("the environment turns so that its sun stands over the game's", () => {
  const scene = new THREE.Scene();
  const sun = new THREE.Vector3(-0.6, 0.5, 0.3);
  alignEnvironment(scene, sun);
  const inHdr = new THREE.Vector3(Math.cos(HDR_SUN_AZIMUTH), 0, Math.sin(HDR_SUN_AZIMUTH)).applyEuler(scene.environmentRotation);
  const want = sun.clone().setY(0).normalize();
  assert.ok(inHdr.distanceTo(want) < 1e-6, `${inHdr.toArray()} vs ${want.toArray()}`);
});
