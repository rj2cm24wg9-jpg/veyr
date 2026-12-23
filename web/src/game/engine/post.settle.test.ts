import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import type { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { createPost } from "./post.ts";

test("a grade settled behind a black screen is taken whole on the next frame, and eases again after that", () => {
  const renderer = { getPixelRatio: () => 1, getRenderTarget: () => null, setRenderTarget: () => {}, render: () => {} } as unknown as THREE.WebGLRenderer;
  const post = createPost(renderer, new THREE.Scene(), new THREE.PerspectiveCamera());
  post.setLite(true);
  const passes = new Map(post.passes());
  for (const name of ["gtao", "velocity", "taa", "motion", "bloom", "grade"]) (passes.get(name) as Pass).render = () => {};
  const sat = () => (passes.get("grade") as ShaderPass).uniforms.uSat.value as number;
  const grade = { tint: 0x8090ff, sat: 0.4, contrast: 1.3, vignette: 0.3, bloom: 0.2, lift: 0 };
  post.setGrade(grade);
  post.render(1 / 60);
  assert.ok(sat() > 0.9, "a grade eases in while it can be seen");
  post.settleGrade();
  post.render(1 / 60);
  assert.equal(sat(), 0.4);
  post.setGrade({ ...grade, sat: 1 });
  post.render(1 / 60);
  assert.ok(sat() < 0.45, "only the one frame is taken whole");
});
