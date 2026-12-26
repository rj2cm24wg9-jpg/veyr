import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { dressScans, fabric } from "./fabric.ts";

const KINDS = ["plaster", "stone", "roof", "wood", "flat", "metal"] as const;
const renderer = null as unknown as THREE.WebGLRenderer; // asked for only when there is a scan to fetch

/** The shader a material would be drawn with now. */
function drawn(mat: THREE.Material) {
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, renderer);
  return shader;
}

test("the weather is on every building material from Medium up, and off again on Low", () => {
  const mats = KINDS.map((kind) => fabric(new THREE.MeshStandardMaterial({ vertexColors: true }), { kind }));
  for (const m of mats) assert.ok(!drawn(m).fragmentShader.includes("fabRough"), "nothing before the settings are known");
  dressScans(renderer, "medium", 1);
  mats.forEach((m, i) => {
    const { fragmentShader: f, uniforms } = drawn(m);
    assert.ok(f.includes(`#define FAB_${KINDS[i].toUpperCase()}`), KINDS[i]);
    assert.ok(f.includes("diffuseColor.rgb = fC;"), `${KINDS[i]}: colour`);
    assert.ok(f.includes("roughnessFactor + fabRough"), `${KINDS[i]}: roughness`);
    assert.ok(f.includes("dFdx(fabDent)"), `${KINDS[i]}: relief`);
    assert.ok(uniforms.uFabAge && uniforms.uGrWet);
  });
  const was = mats[0].version;
  dressScans(renderer, "high", 1);
  assert.equal(mats[0].version, was, "a sharper scan is not a new shader");
  dressScans(renderer, "low", 1);
  for (const m of mats) assert.ok(!drawn(m).fragmentShader.includes("fabRough") && m.version > was, "Low is drawn with the plain one");
});

test("a material made after the others is dressed as well", async () => {
  dressScans(renderer, "medium", 1);
  const late = fabric(new THREE.MeshStandardMaterial(), { kind: "stone" });
  await null;
  assert.ok(drawn(late).fragmentShader.includes("fabRough"));
  dressScans(renderer, "low", 1);
});

test("black iron is told from copper and brass by its colour alone, cold greys included", () => {
  const mat = fabric(new THREE.MeshStandardMaterial(), { kind: "metal" });
  dressScans(renderer, "medium", 1);
  const f = drawn(mat).fragmentShader;
  dressScans(renderer, "low", 1);
  const cut = /float iron = 1\.0 - smoothstep\(([\d.]+), ([\d.]+), sat\)/.exec(f);
  assert.ok(cut);
  const sat = (hex: number) => { const c = new THREE.Color(hex), hi = Math.max(c.r, c.g, c.b); return (hi - Math.min(c.r, c.g, c.b)) / hi; };
  for (const iron of [0x2e3034, 0x55595e]) assert.ok(sat(iron) < Number(cut[1]), iron.toString(16));
  for (const warm of [0xb7742f, 0xc9a24a, 0xd8a850]) assert.ok(sat(warm) > Number(cut[2]), warm.toString(16));
});
