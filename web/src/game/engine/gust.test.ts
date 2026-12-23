import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { GUST_GLSL, windy, windyBaked } from "./kit.ts";
import { WIND_DIR, WIND_GLSL } from "./wind.ts";

/** The shader's own wave, run here: its few lines are plain arithmetic once the types are taken off. */
const field = (() => {
  const src = (WIND_GLSL.slice(0, WIND_GLSL.indexOf("vec3 vLocal")).replace(/\/\*\*[^]*?\*\//g, "") + GUST_GLSL.slice(0, GUST_GLSL.indexOf("vec3 vTurn")).replace(/\/\*\*[^]*?\*\//g, ""))
    .replace(/const vec2 VWIND = vec2/g, "const VWIND = vec2")
    .replace(/float (\w+)\(([^)]*)\) \{/g, (_, n, a) => `function ${n}(${a.replace(/vec2 |float /g, "")}) {`)
    .replace(/float (?=\w+ =)/g, "let ")
    .replace(/\b(sin|abs)\(/g, "Math.$1(");
  return new Function(`const vec2 = (x, y) => ({ x, y }), dot = (a, b) => a.x * b.x + a.y * b.y;
    const smoothstep = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
    ${src}
    return { front: (x, z, t) => vFront(vec2(x, z), t), lean: (x, z, t, w) => vLean(vec2(x, z), t, vFront(vec2(x, z), t), w) };`)() as {
    front(x: number, z: number, t: number): number; lean(x: number, z: number, t: number, wind: number): number;
  };
})();

test("gust: calm spells with clear fronts between them, all along the road to Bram's grove", () => {
  for (const [x, z] of [[4, 100], [16, 107], [30, 111], [0, 40]]) {
    let calm = 0, strong = 0, since = 0, longest = 0;
    for (let t = 0; t < 300; t += 0.05) {
      const f = field.front(x, z, t);
      assert.ok(f >= 0 && f <= 1);
      if (f < 0.1) calm++;
      if (f > 0.6) { strong++; since = 0; } else longest = Math.max(longest, (since += 0.05));
    }
    assert.ok(calm / 6000 > 0.35, "still long enough to see the next one come");
    assert.ok(strong / 6000 > 0.12 && longest < 18, `never long without one (${longest.toFixed(1)} s)`);
  }
});

test("gust: a front travels downwind, and even a storm bends a plant only so far", () => {
  let along = 0, against = 0;
  for (let t = 0; t < 200; t += 0.1) {
    const here = field.front(10, 100, t);
    along += here * field.front(10 + WIND_DIR[0] * 10, 100 + WIND_DIR[1] * 10, t + 1);
    against += here * field.front(10 - WIND_DIR[0] * 10, 100 - WIND_DIR[1] * 10, t + 1);
  }
  assert.ok(along > against * 1.3);
  for (let t = 0; t < 100; t += 0.1) assert.ok(Math.abs(field.lean(10, 100, t, 2.25)) < 3.5);
});

test("gust: ferns, grass and trees all answer it, in the material they already had", () => {
  for (const mat of [windy(new THREE.MeshStandardMaterial(), 0.1, 0, 1), windyBaked(new THREE.MeshStandardMaterial(), 0.3)]) {
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: "" };
    mat.onBeforeCompile(s as never, null as never);
    assert.match(s.vertexShader, /float front = vFront/);
    assert.match(s.vertexShader, /vTurn\(front, uWind\)/);
    assert.equal(mat.transparent, false);
  }
});
