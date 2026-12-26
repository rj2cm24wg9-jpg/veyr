import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { dampAt, DRYING, LANE, laneDampAt, PRINT_SOIL, PRINT_LIP, TURF_DAMP, GLINT_MAX, groundHeights, groundLayer, groundy, splatOf, TRODDEN_SNOW } from "./ground.ts";

for (const kind of ["turf", "soil", "rock"] as const) {
  test(`ground layer ${kind}: heights stay in 0..1 and the shade averages mid-grey`, () => {
    const n = 64;
    const h = groundHeights(kind, n);
    for (const v of h) assert.ok(v >= 0 && v <= 1.0001, `height ${v}`);
    const px = groundLayer(kind, n);
    let shade = 0;
    for (let i = 0; i < n * n; i++) shade += px[i * 4];
    shade /= n * n * 255;
    assert.ok(Math.abs(shade - 0.5) < 0.04, `mean shade ${shade}`);
  });
  test(`ground layer ${kind}: is deterministic`, () => {
    assert.deepEqual(groundLayer(kind, 32), groundLayer(kind, 32));
  });
}

test("splat weights: meadow is turf, a road is soil, a cliff is rock, and they sum to one", () => {
  const sum = (w: number[]) => w[0] + w[1] + w[2];
  const meadow = splatOf(0.35, 0.42, 0.24, 0.1);
  assert.ok(meadow[0] > 0.8);
  const road = splatOf(0.48, 0.38, 0.27, 0.05, 1);
  assert.ok(road[1] > 0.9);
  const cliff = splatOf(0.35, 0.42, 0.24, 1.2);
  assert.ok(cliff[2] > 0.9);
  const bank = splatOf(0.35, 0.42, 0.24, 0.1, 0, 1);
  assert.ok(bank[0] < 0.05);
  for (const w of [meadow, road, cliff, bank]) assert.ok(Math.abs(sum(w) - 1) < 1e-6);
});

test("rain rings show on open water and bare path only, never on turf", () => {
  const mat = groundy(new THREE.MeshStandardMaterial());
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "#include <common>\n#include <color_fragment>\n#include <opaque_fragment>" };
  mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  const src = shader.fragmentShader;
  // the only two places a ring is added to the light, each behind its own mask
  const lit = src.split("\n").filter((l) => l.includes("outgoingLight +=") && l.includes("grRing"));
  assert.equal(lit.length, 2);
  assert.match(lit[0], /grRing \* grPool;/);
  assert.match(lit[1], /grRing \* grPath \* \(1\.0 - grPool\);/);
  assert.match(src, /grPath = [^;]*gw\.x/, "turf weight takes the path rings away");
});

test("ground dries from the crowns first and the hollows last, and is all wet in full rain", () => {
  const crown = 0.2, hollow = 0.75;
  for (let n = 0; n <= 1; n += 0.05) assert.ok(dampAt(n, 1) > 0.999, `dry spot in full rain at ${n}`);
  assert.equal(dampAt(crown, 0.5), 0, "a crown has paled half way through drying");
  assert.ok(dampAt(hollow, 0.3) > 0.5, "a hollow is still dark late on");
  assert.equal(dampAt(hollow, 0), 0);
  assert.ok(DRYING.crown + DRYING.edge <= 1);
  for (let w = 0.05; w <= 1; w += 0.05) assert.ok(dampAt(hollow, w) >= dampAt(crown, w));
});

test("the sun's glint on wet ground has a warm ceiling, so a pool never turns white", () => {
  assert.ok(GLINT_MAX.every((c) => c > 0 && c < 0.15));
  assert.ok(GLINT_MAX[0] > GLINT_MAX[2], "amber, not white");
  const mat = groundy(new THREE.MeshStandardMaterial());
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "#include <common>\n#include <color_fragment>\n#include <opaque_fragment>" };
  mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  assert.ok(shader.fragmentShader.includes(`outgoingLight += min(directionalLights[0].color * spark, vec3(${GLINT_MAX.join(", ")}));`));
});

test("lying snow is thinner on the trodden way, so the route reads in snow", () => {
  assert.ok(TRODDEN_SNOW > 0.2 && TRODDEN_SNOW < 0.75, "thinned, but still snowed on");
  const mat = groundy(new THREE.MeshStandardMaterial());
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "#include <common>\n#include <color_fragment>\n#include <opaque_fragment>" };
  mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  assert.ok(shader.fragmentShader.includes(`cover *= 1.0 - ${TRODDEN_SNOW} * smoothstep(0.35, 0.85, gw.y)`));
});

test("after the rain the trodden way stays damp in patches longer than the ground around it", () => {
  for (const n of [0.25, 0.45, 0.65]) assert.ok(laneDampAt(n, 1) > 0.99, "soaked when the rain stops");
  assert.ok(laneDampAt(0.5, 0.2) > dampAt(0.5, 0.2) + 0.5, "the lane holds what the turf has given up");
  assert.ok(laneDampAt(0.75, 0.1) > 0.8 && laneDampAt(0.2, 0.1) === 0, "patchy: hollows are still damp where crowns have dried");
  assert.equal(laneDampAt(0.45, 0), 0, "and it does dry");
  assert.ok(LANE.dark > 0.1 && LANE.dark <= TURF_DAMP, "the damp lane is never darkened more than the damp grass beside it");
  const mat = groundy(new THREE.MeshStandardMaterial());
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "#include <common>\n#include <color_fragment>\n#include <opaque_fragment>" };
  mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  assert.ok(shader.fragmentShader.includes("1.0 - smoothstep(0.02, 0.3, uGrRain)"), "nothing of it while rain is falling");
  assert.ok(shader.fragmentShader.includes("* grSheen"));
});

test("a footprint trail is drawn on any wet bare earth, and never on turf", () => {
  assert.ok(PRINT_SOIL[0] > 0.1 && PRINT_SOIL[1] > PRINT_SOIL[0]);
  const mat = groundy(new THREE.MeshStandardMaterial());
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "#include <common>\n#include <color_fragment>\n#include <opaque_fragment>" };
  mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  const soft = shader.fragmentShader.split("\n").find((l) => l.includes("float soft_"))!;
  assert.ok(soft.includes("gw.y") && !soft.includes("grMud"), "by the soil under foot, not by the patchy damp");
});

test("the lip of a print is lit warmly, and never as bright as a bead of water", () => {
  assert.ok(PRINT_LIP > 0.3 && PRINT_LIP < 1);
});
