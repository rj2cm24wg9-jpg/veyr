import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { GRASS_DENSITY, GRASS_METRES, resolveGfx } from "../engine/gfx.ts";
import { GrassField, standing, stepsFor } from "./grass-field.ts";
import { registerHooks } from "node:module";
import type * as Terrain from "../engine/terrain.ts";

registerHooks({ resolve: (s, c, next) => { try { return next(s, c); } catch (e) { if (s.startsWith(".")) return next(s + ".ts", c); throw e; } } });
const { buildTerrain } = await import("../engine/terrain" + ".ts") as typeof Terrain;

const terrain = buildTerrain(), root = new THREE.Group();
root.add(terrain.mesh);
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.15, 1500);
const look = (x: number, z: number) => {
  const y = terrain.heightAt(x, z);
  camera.position.set(x, y + 2, z);
  camera.lookAt(x + 10, y, z + 10);
};
const none = { hit: () => false };

test("every step of detail holds enough blades for its nearest edge, and fewer the further it starts", () => {
  for (const g of [1, 2, 3, 4]) {
    const steps = stepsFor(GRASS_METRES[g], GRASS_DENSITY[g], g > 1);
    steps.forEach((s, i) => {
      assert.ok(s.blades / s.size ** 2 >= 430 * GRASS_DENSITY[g] * standing(s.from) - 1);
      if (i) assert.ok(s.blades / s.size ** 2 <= steps[i - 1].blades / steps[i - 1].size ** 2 && s.size >= steps[i - 1].size);
    });
    assert.ok(steps.length <= 10);
  }
});

test("Low draws and makes nothing; High keeps to the triangles of the tufts it replaces", () => {
  const field = new GrassField();
  field.know("over", { path: terrain.pathAt, water: terrain.waterAt });
  look(-14, 56);
  field.update("over", root, none, resolveGfx("low"), "low", camera, 720, []);
  assert.equal(field.active, false);
  assert.equal(field.root.children.length, 0);
  for (const [preset, tier, cap] of [["medium", "medium", 260_000], ["high", "high", 513_000]] as const) {
    let most = 0;
    for (const [x, z] of [[-14, 56], [18, 84], [-42, 96], [0, -20]]) {
      look(x, z);
      for (let i = 0; i < 200; i++) field.update("over", root, none, resolveGfx(preset), tier, camera, 720, []);
      most = Math.max(most, field.load);
    }
    assert.ok(field.active && most > 40_000 && most < cap, `${preset} ${most}`);
    assert.ok(field.root.children.length <= 10);
  }
  // a land nobody sows keeps the tufts its builder placed
  field.update("mire", root, none, resolveGfx("high"), "high", camera, 720, []);
  assert.equal(field.active, false);
  field.dispose();
});

test("grass that something else has hidden stays hidden, and a land without a field shows none", () => {
  const field = new GrassField();
  const grow = (zone: string) => { for (let i = 0; i < 40; i++) field.update(zone, root, none, resolveGfx("high"), "high", camera, 720, []); };
  const drawn = () => field.root.visible && field.root.children.some((m) => m.visible);
  look(-14, 56);
  grow("over");
  assert.equal(drawn(), true);
  field.root.visible = false; // as the benchmark's scene of ten boxes does (Docs/perf/README.md §3)
  grow("over");
  assert.equal(drawn(), false);
  field.root.visible = true;
  assert.equal(drawn(), true);
  grow("mire");
  assert.equal(drawn(), false);
  field.dispose();
});

test("the blade shader finds every place in three's own that it writes to", () => {
  const field = new GrassField();
  look(-14, 56);
  field.update("over", root, none, resolveGfx("high"), "high", camera, 720, []);
  const mat = (field.root.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  mat.onBeforeCompile(shader as never, null as never);
  assert.ok(shader.uniforms.uCover && shader.uniforms.uBrush && shader.uniforms.uWind);
  assert.match(shader.vertexShader, /vBrush\(foot/);
  assert.match(shader.fragmentShader, /#define RE_Direct RE_Direct_Blade/);
  // a blade thinned away is given up before the costly part, with everything the fragment shader takes written
  const gone = shader.vertexShader.match(/if \(up <= 0\.0\) \{([^}]*)\} else \{/)!;
  assert.ok(gone.index! < shader.vertexShader.indexOf("vBrush(foot"));
  for (const out of ["gfPos", "objectNormal", "vBladeCol", "vBlade"]) assert.match(gone[1]!, new RegExp(`\\b${out} = `));
  for (const m of field.root.children as THREE.Mesh[]) assert.ok(!m.castShadow && !m.frustumCulled);
  field.dispose();
});

test("with more warnings than places, the nearest lie in pressed grass and the lock ring gives way", () => {
  const field = new GrassField();
  field.know("over", { path: terrain.pathAt, water: terrain.waterAt });
  look(-14, 56);
  const decal = (x: number, quiet = false) => {
    const mesh = new THREE.Object3D();
    mesh.position.set(camera.position.x + x, 0, camera.position.z);
    mesh.userData.quiet = quiet;
    return { mesh, mat: { uniforms: { uA: { value: 1 }, uShape: { value: 0 } } } };
  };
  const tells = [decal(1, true), decal(30), decal(9), decal(2), decal(5), decal(7)];
  field.update("over", root, none, resolveGfx("high"), "high", camera, 720, tells as never);
  assert.deepEqual((field as unknown as { near: unknown[] }).near, [tells[3], tells[4], tells[5], tells[2]]);
  field.dispose();
});
