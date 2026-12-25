import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { AO_OUTPUT, BLOOM_SOURCE, createPost, SKY_GLOW, SKY_GLOW_SHARE } from "./post.ts";

test("post keeps the opaque finite-RGB input before bloom and grades to screen", () => {
  const scene = new THREE.Scene();
  const targets: THREE.WebGLRenderTarget[] = [];
  let target: THREE.WebGLRenderTarget | null = null;
  const renderer = {
    getPixelRatio: () => 1,
    getRenderTarget: () => target,
    setRenderTarget: (rt: THREE.WebGLRenderTarget | null) => { target = rt; },
    render: (obj: THREE.Object3D) => { if (obj === scene && target) targets.push(target); },
  } as unknown as THREE.WebGLRenderer;
  const post = createPost(renderer, scene, new THREE.PerspectiveCamera());
  const passes = new Map(post.passes());
  assert.deepEqual([...passes.keys()], ["input", "gtao", "velocity", "taa", "motion", "bloom", "grade"]);
  const input = passes.get("input") as ShaderPass;
  const grade = passes.get("grade") as ShaderPass;
  assert.match(input.material.fragmentShader, /c >= 0\.0 && c <= 65504\.0 \? c : 0\.0/);
  assert.match(input.material.fragmentShader, /vec4\(finiteRGB\(c.r\), finiteRGB\(c.g\), finiteRGB\(c.b\), 1.0\)/);
  assert.match(grade.material.fragmentShader, /ACESFilmicToneMapping/);
  assert.match(grade.material.fragmentShader, /sRGBTransferOETF/);
  for (const name of ["gtao", "velocity", "taa", "motion", "bloom", "grade"]) (passes.get(name) as Pass).render = () => {};

  assert.equal(grade.uniforms.uSharp.value, 0.35);
  post.setLite(true);
  assert.equal(grade.uniforms.uSharp.value, 0.2);
  post.setSize(100, 80, 1.5);
  post.render(0);
  const sceneRT = targets[0];
  assert.deepEqual([sceneRT.width, sceneRT.height, sceneRT.samples], [150, 120, 2]);
  assert.equal(input.needsSwap, false);
  assert.equal(input.uniforms.tDiffuse.value, sceneRT.texture);
  let disposeCount = 0;
  sceneRT.addEventListener("dispose", () => disposeCount++);
  post.setLite(true);
  assert.equal(disposeCount, 0);
  post.setLite(false);
  assert.equal(grade.uniforms.uSharp.value, 0.35);
  // both tiers now multisample twice (High's resolve pass adds sixteen positions over time), so nothing is rebuilt
  assert.equal(sceneRT.samples, 2);
  assert.equal(disposeCount, 0);
  assert.equal(input.needsSwap, true);

  let intermediateDisposals = 0;
  const onDispose = () => intermediateDisposals++;
  const renderInput = input.render.bind(input);
  input.render = (...args) => {
    if (input.needsSwap) args[1].addEventListener("dispose", onDispose);
    renderInput(...args);
  };
  let overlay: THREE.WebGLRenderTarget | undefined;
  post.setOverlay((_color, _depth, _view, rt) => { overlay = rt; return true; });
  post.render(0);
  assert.equal(input.uniforms.tDiffuse.value, overlay?.texture);
  post.setOverlay(() => false);
  post.render(0);
  assert.equal(input.uniforms.tDiffuse.value, sceneRT.texture);
  post.setLite(true);
  assert.equal(intermediateDisposals, 1);
  const on = [...passes].filter(([, p]) => (p as Pass).enabled).map(([name]) => name);
  assert.deepEqual(on, ["input", "bloom", "grade"], "Medium keeps the short chain");
});

test("by day the open sky is not a lamp: only the sun and its halo feed the glow, and only a share of them", () => {
  const post = createPost({ getPixelRatio: () => 1 } as unknown as THREE.WebGLRenderer, new THREE.Scene(), new THREE.PerspectiveCamera());
  const bloom = new Map(post.passes()).get("bloom") as { materialHighPassFilter: THREE.ShaderMaterial; threshold: number };
  const u = bloom.materialHighPassFilter.uniforms;
  assert.equal(bloom.materialHighPassFilter.fragmentShader, BLOOM_SOURCE);
  assert.ok(u.tDepth.value instanceof THREE.DepthTexture, "the filter must see which pixels are bare sky");
  // what an open noon sky (about 1.2 linear) adds over the whole picture; the stock filter added all of it
  const t = Math.min(1, Math.max(0, (1.2 - SKY_GLOW[0]) / (SKY_GLOW[1] - SKY_GLOW[0])));
  assert.equal(t * t * (3 - 2 * t) * SKY_GLOW_SHARE, 0);
  assert.ok(SKY_GLOW_SHARE <= 0.25, "the halo round the sun is wide: in full it whites out the view into the light");
  assert.equal(u.uDay.value, 0);
  post.setDaylight(1);
  assert.equal(u.uDay.value, 1);
  assert.match(BLOOM_SOURCE, /, v \), uDay \)/, "after dark flames and the moon against the sky keep their glow");
});

test("contact shading is whole near by and gone before its reach is a pixel wide, where it drew bands over far hills", () => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.15, 1500);
  const post = createPost({ getPixelRatio: () => 1 } as unknown as THREE.WebGLRenderer, new THREE.Scene(), camera);
  const { gtaoMaterial: m } = new Map(post.passes()).get("gtao") as { gtaoMaterial: THREE.ShaderMaterial };
  assert.equal(m.defines.FRAGMENT_OUTPUT, AO_OUTPUT);
  assert.match(m.fragmentShader, /#ifndef FRAGMENT_OUTPUT[^]*gl_FragColor = FRAGMENT_OUTPUT;/, "the hook three offers is still there");
  for (const name of ["vec3 viewPos", "float ao", "uniform float radius", "uniform vec2 resolution", "uniform mat4 cameraProjectionMatrix"]) assert.ok(m.fragmentShader.includes(name), name);
  const [none, whole] = AO_OUTPUT.match(/smoothstep\(([\d.]+), ([\d.]+),/)!.slice(1).map(Number);
  const reach = (metres: number, rows: number) => (m.uniforms.radius.value * rows * 0.5 * camera.projectionMatrix.elements[5]) / metres;
  assert.ok(reach(145, 270) < none, "the foot of the hills across the waste, at the smallest picture that has this pass");
  assert.ok(reach(40, 270) > whole && reach(80, 540) > whole, "a village street keeps all of it");
});
