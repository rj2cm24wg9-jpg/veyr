import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { DUSK_GLSL, duskGrade, installDuskTone, leafy, opening, seeThrough } from "./dusk.ts";

const lum = (c: readonly number[]) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

test("dusk grade: night stays dark, white stays white, and brighter in is brighter out", () => {
  assert.ok(lum(duskGrade([0, 0, 0])) < 0.002, "black is not lifted to grey");
  assert.ok(lum(duskGrade([0.004, 0.004, 0.004])) < 0.02);
  assert.ok(lum(duskGrade([1, 1, 1])) > 0.94);
  let last = -1;
  for (let v = 0; v <= 1.0001; v += 0.02) {
    const l = lum(duskGrade([v, v, v]));
    assert.ok(l >= last - 1e-9, `falls at ${v}`);
    last = l;
  }
});

test("dusk grade: shade leans violet, light leans amber", () => {
  const shade = duskGrade([0.03, 0.03, 0.03]);
  assert.ok(shade[2] > shade[0] && shade[0] > shade[1], `shade ${shade}`);
  const light = duskGrade([0.6, 0.6, 0.6]);
  assert.ok(light[0] > light[1] && light[1] > light[2], `light ${light}`);
});

test("dusk grade: shade opens, it is never darker than the plain tone curve left it", () => {
  // deep shade up to mid tones, for grey, mud and grass
  for (const tint of [[1, 1, 1], [1.5, 0.85, 0.5], [0.8, 1.15, 0.4]]) for (let v = 0.004; v < 0.12; v += 0.004) {
    const c = tint.map((k) => k * v) as [number, number, number];
    assert.ok(lum(duskGrade(c)) >= lum(c), `${tint} at ${v.toFixed(3)}`);
  }
});

test("dusk grade: goes into the shared tone curve once, and leaves the others alone", () => {
  const r = { toneMapping: THREE.NoToneMapping } as unknown as THREE.WebGLRenderer;
  installDuskTone(r);
  installDuskTone(r);
  assert.equal(r.toneMapping, THREE.CustomToneMapping);
  const src = THREE.ShaderChunk.tonemapping_pars_fragment;
  assert.equal(src.split(DUSK_GLSL).length, 2, "three.js renamed its custom tone curve, or it was added twice");
  assert.ok(src.includes("vec3 ACESFilmicToneMapping( vec3 color )"));
});

test("leafy: the back of a leaf keeps the normal it was modelled with", () => {
  const m = leafy(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }));
  const sh = { fragmentShader: "#include <normal_fragment_begin>", vertexShader: "", uniforms: {} };
  m.onBeforeCompile(sh as never, null as never);
  assert.ok(sh.fragmentShader.includes("float faceDirection = 1.0;"), "three.js renamed the face direction");
  assert.ok(!sh.fragmentShader.includes("gl_FrontFacing"));
  assert.ok(m.customProgramCacheKey().endsWith("|leafy"));
});

test("dusk grade: a program that carries it twice still has it once", () => {
  assert.match(DUSK_GLSL.trim(), /^#ifndef DUSK_GRADE\n#define DUSK_GRADE\n[\s\S]*\n#endif$/);
  assert.equal(DUSK_GLSL.split("vec3 duskGrade(").length, 2);
});

test("see-through: leaves open on the way to the player, and nowhere else", () => {
  assert.ok(opening(3, 0.3, 7) > 0.95, "halfway, on the line");
  assert.equal(opening(7.5, 0, 7), 0, "behind the player");
  assert.equal(opening(5, 3, 7), 0, "well off the line");
  assert.ok(opening(0.8, 0.6, 7) > 0.95, "against the lens");
  assert.equal(opening(0.8, 0, 0), 0, "first person has nobody to uncover");
});

test("see-through: the rule reaches the shader, on top of what the material already had", () => {
  const m = seeThrough(leafy(new THREE.MeshStandardMaterial()));
  const sh = { fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: "", uniforms: {} as Record<string, unknown> };
  m.onBeforeCompile(sh as never, null as never);
  assert.ok(sh.uniforms.uSee && sh.fragmentShader.includes("uniform vec3 uSee;") && sh.fragmentShader.includes("smoothstep( 0.0, 0.7, open )"));
  assert.ok(sh.fragmentShader.includes("float faceDirection = 1.0;"));
  assert.ok(m.customProgramCacheKey().endsWith("|leafy|see"));
});
