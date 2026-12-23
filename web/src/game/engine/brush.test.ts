import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { BRUSH_REACH, brush, stepBrush } from "./brush.ts";
import { windy, windyBaked } from "./kit.ts";

const [hero, mid, tail] = brush.at.value;
const away = (p: THREE.Vector3, x: number, z: number) => Math.hypot(p.x - x, p.y - z);

test("brush: the wake follows the hero without a jump and closes when they stop", () => {
  stepBrush(1 / 60, { x: 0, y: 2, z: 0 });
  assert.ok(brush.at.value.every((p) => away(p, 0, 0) === 0 && p.z === 2), "arrives whole");
  let x = 0, last = tail.x;
  for (let i = 0; i < 60; i++) {
    stepBrush(1 / 60, { x: (x += 5 / 60), y: 2, z: 0 });
    assert.ok(tail.x - last >= 0 && tail.x - last <= 5 / 60 + 1e-9, "never faster than the hero");
    last = tail.x;
  }
  assert.ok(hero.x > mid.x && mid.x > tail.x && hero.x - tail.x > BRUSH_REACH);
  assert.ok(brush.stir.value > 0.9);
  for (let i = 0; i < 300; i++) stepBrush(1 / 60, { x, y: 2, z: 0 });
  assert.ok(away(tail, x, 0) < 0.02 && brush.stir.value < 0.01);
});

test("brush: a teleport takes the whole wake along and stirs nothing", () => {
  stepBrush(1 / 60, { x: 0, y: 0, z: 0 });
  stepBrush(1 / 60, { x: 3000, y: 4, z: 90 });
  assert.ok(brush.at.value.every((p) => away(p, 3000, 90) === 0 && p.z === 4));
  assert.equal(brush.stir.value, 0);
});

test("brush: the same steps at 30 and 60 frames a second leave the same wake", () => {
  const walk = (fps: number) => {
    stepBrush(1, { x: 999, y: 0, z: 0 });
    stepBrush(1, { x: 0, y: 0, z: 0 });
    for (let i = 1; i <= fps; i++) stepBrush(1 / fps, { x: (4 * i) / fps, y: 0, z: 0 });
    return tail.x;
  };
  assert.ok(Math.abs(walk(30) - walk(60)) < 0.08);
});

test("brush: every plant material reads the one wake", () => {
  for (const mat of [windy(new THREE.MeshStandardMaterial(), 0.1, 0, 1), windyBaked(new THREE.MeshStandardMaterial(), 0.3)]) {
    const s = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: "" };
    mat.onBeforeCompile(s as never, null as never);
    assert.match(s.vertexShader, /vec3 give = vBrush/);
    assert.equal(s.uniforms.uBrush, brush.at);
    assert.equal(s.uniforms.uStir, brush.stir);
  }
});
