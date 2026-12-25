import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { spectral } from "./spectral.ts";

type Shader = { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string };
const compile = (m: THREE.Material): Shader => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
  const s: Shader = { uniforms: {}, vertexShader, fragmentShader };
  m.onBeforeCompile(s as never, null as never);
  return s;
};
/** A body whose feet are at -1 and whose crown is at 1, as a packed body's own numbers run. */
const body = () => new THREE.BoxGeometry(1, 2, 1);

test("a ghost's skin is thinned and lit just before the colour leaves the shader", () => {
  const s = compile(spectral(new THREE.MeshStandardMaterial(), body(), 0x8ad8c8, { value: 0 }));
  assert.match(s.vertexShader, /vSpirit = \(position\.y - uSpan\.x\) \* uSpan\.y/);
  const thin = s.fragmentShader.indexOf("diffuseColor.a = min("), out = s.fragmentShader.indexOf("#include <opaque_fragment>");
  assert.ok(thin > s.fragmentShader.indexOf("#include <normal_fragment_maps>") && thin < out, "after the folds are known, before the colour is written");
  assert.equal(s.fragmentShader.split("#include <opaque_fragment>").length, 2);
});

test("it fades towards the ground by the body's own height, whatever numbers its corners were packed in", () => {
  const span = compile(spectral(new THREE.MeshStandardMaterial(), body(), 0x8ad8c8, { value: 0 })).uniforms.uSpan.value as THREE.Vector2;
  assert.deepEqual([(-1 - span.x) * span.y, (1 - span.x) * span.y], [0, 1]);
});

test("its mist drifts with the clock it is given, and its colour is a uniform: every ghost shares one program", () => {
  const clock = { value: 3 }, a = spectral(new THREE.MeshStandardMaterial(), body(), 0x8ad8c8, clock), b = spectral(new THREE.MeshStandardMaterial(), body(), 0x8fa4ff, { value: 0 });
  assert.equal(compile(a).uniforms.uSpiritTime, clock);
  assert.equal((compile(b).uniforms.uSpiritGlow.value as THREE.Color).getHex(), 0x8fa4ff);
  assert.equal(a.customProgramCacheKey(), b.customProgramCacheKey());
  assert.notEqual(a.customProgramCacheKey(), new THREE.MeshStandardMaterial().customProgramCacheKey());
});

test("a patch the skin already had is kept", () => {
  const m = new THREE.MeshStandardMaterial();
  m.onBeforeCompile = (s) => void (s.fragmentShader += "// older");
  m.customProgramCacheKey = () => "older";
  spectral(m, body(), 0x8ad8c8, { value: 0 });
  assert.match(compile(m).fragmentShader, /\/\/ older/);
  assert.match(m.customProgramCacheKey(), /^older/);
});
