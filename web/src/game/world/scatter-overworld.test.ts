import assert from "node:assert/strict";
import test from "node:test";
import { MeshLambertMaterial, ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { snapPiece } from "../systems/homestead.ts";
import { clearable, clearedTo, clearUnder, HEADROOM, sinkable } from "./scatter-overworld.ts";

const ground = () => 3;
const built = (x: number, z: number) => clearedTo(x, z) > 0;

test("a floor clears the ground under it, and removing it brings the planting back", () => {
  const floor = snapPiece("floor", 57, 36, 0);
  clearUnder([floor], ground);
  const at = clearedTo(57, 36);
  assert.ok(Math.abs(at - (3 + HEADROOM)) < 1e-4, "up to head height and no higher");
  assert.ok(!built(57, 40) && !built(61, 36), "the neighbouring ground keeps its plants");
  clearUnder([], ground);
  assert.ok(!built(57, 36));
});

test("furniture and roofs clear their cell; walls and fences, which stand between cells, clear nothing", () => {
  for (const kind of ["bench", "stone_floor", "roof"] as const) {
    clearUnder([snapPiece(kind, 9, -46, 0)], ground);
    assert.ok(built(9, -46), kind);
  }
  clearUnder([snapPiece("wall", 9, -46, 0), snapPiece("fence", 9, -46, 1)], ground);
  for (const [x, z] of [[9, -46], [9, -44], [9, -48], [7, -46], [11, -46]]) assert.ok(!built(x, z));
});

function patched(mat: MeshLambertMaterial) {
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
  mat.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, {} as WebGLRenderer);
  return shader;
}

test("a cell with something solid in it keeps its planting, so nothing unseen is left to walk into", () => {
  clearUnder([snapPiece("floor", 57, 36, 0), snapPiece("floor", 59, 36, 0)], ground, (x) => x === 57);
  assert.ok(!built(57, 36) && built(59, 36));
});

test("grass is sunk in the vertex shader, once, after whatever they already do", () => {
  const mat = new MeshLambertMaterial();
  let earlier = 0;
  mat.onBeforeCompile = () => void earlier++;
  sinkable(mat);
  sinkable(mat);
  const shader = patched(mat);
  assert.equal(earlier, 1);
  assert.equal(shader.vertexShader.split("if (clearedAt(cw.xyz))").length, 2);
  assert.ok(!shader.fragmentShader.includes("clearedAt"), "no new discard on the grass");
  assert.ok("uClearMap" in shader.uniforms);
});

test("everything else is clipped pixel by pixel, so none are stretched across a room's edge", () => {
  const mat = new MeshLambertMaterial();
  clearable(mat);
  const shader = patched(mat);
  assert.ok(shader.fragmentShader.includes("if (clearedAt(vClearW)) discard;"));
  assert.ok(shader.vertexShader.includes("vClearW = cw.xyz;") && !shader.vertexShader.includes("gl_Position = projectionMatrix * viewMatrix"));
});
