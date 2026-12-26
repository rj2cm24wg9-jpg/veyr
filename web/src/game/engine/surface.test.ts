import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { setLowTierModels } from "./lowTier.ts";
import { bareSteel, retierSurfaces, surface, withRelief } from "./surface.ts";
import { reliefPixels } from "./textures.ts";

test("matt surfaces use the cheap program on Low only, metals never do, and clones follow", () => {
  let low = true;
  setLowTierModels(() => low);
  const cloth = surface({ roughness: 0.9 }), brass = surface({ roughness: 0.3, metalness: 0.9 }), copy = cloth.clone();
  assert.deepEqual([cloth.type, brass.type, copy.type], ["MeshLambertMaterial", "MeshStandardMaterial", "MeshLambertMaterial"]);
  assert.ok(!cloth.isMeshStandardMaterial && !cloth.defines?.hasOwnProperty("STANDARD"));
  low = false;
  const v = cloth.version;
  let dropped = 0;
  cloth.addEventListener("dispose", () => dropped++);
  retierSurfaces();
  assert.equal(dropped, 1, "three's cached program and uniforms go together, or returning to a tier throws");
  for (const m of [cloth, brass, copy]) assert.ok(m.isMeshStandardMaterial && m.defines && "STANDARD" in m.defines);
  assert.ok(cloth.version > v, "the program is rebuilt");
  assert.equal(copy.roughness, 0.9);
  const settled = cloth.version;
  retierSurfaces();
  assert.equal(cloth.version, settled, "and only when the tier really changed");
});

test("relief maps exist only off Low and are not made before they are needed", () => {
  let low = true, made = 0;
  setLowTierModels(() => low);
  const tex = new THREE.Texture();
  const wall = withRelief(new THREE.MeshStandardMaterial(), () => { made++; return tex; });
  assert.deepEqual([made, wall.normalMap], [0, null]);
  low = false;
  retierSurfaces();
  assert.equal(wall.normalMap, tex);
  assert.ok(wall.defines && "VK_RELIEF" in wall.defines && "STANDARD" in wall.defines);
  low = true;
  retierSurfaces();
  assert.equal(wall.normalMap, null);
  assert.ok(wall.defines && !("VK_RELIEF" in wall.defines));
  setLowTierModels(() => false);
});

test("relief leans away from a raised ridge, the right way up, and wears its top smooth", () => {
  const w = 16, h = 16, px = new Uint8Array(w * h * 4);
  // a bright horizontal band on canvas rows 6 to 9
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.fill(y >= 6 && y <= 9 ? 230 : 60, (y * w + x) * 4, (y * w + x) * 4 + 3);
  const out = reliefPixels(px, w, h, { depth: 4, wear: 0.6 });
  const at = (canvasRow: number, c: number) => out[((h - 1 - canvasRow) * w + 8) * 4 + c];
  assert.ok(at(5, 1) > 160, "the slope above the ridge faces up the texture");
  assert.ok(at(10, 1) < 95, "the slope below faces down");
  assert.ok(Math.abs(at(5, 0) - 127) <= 1, "nothing leans sideways");
  assert.ok(at(7, 3) < at(0, 3), "the ridge is smoother than the hollow");
  const dark = reliefPixels(px, w, h, { depth: 4, darkProud: true });
  assert.ok(dark[((h - 1 - 5) * w + 8) * 4 + 1] < 95, "dark beams can stand proud instead");
});

test("a painted blade is drawn as steel: every change takes hold, in order, in the program three has now", () => {
  const program = (light: number, cold: number) => {
    const mat = bareSteel(new THREE.MeshStandardMaterial(), { light, cold }), shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    mat.onBeforeCompile(shader as unknown as Parameters<typeof mat.onBeforeCompile>[0], undefined as never);
    return { text: shader.fragmentShader, key: mat.customProgramCacheKey() };
  };
  const { text, key } = program(0.7, 0.6);
  let from = 0;
  for (const bit of ["#include <map_fragment>", "float steel =", "diffuseColor.rgb = mix(", "#include <roughnessmap_fragment>", "roughnessFactor = mix( roughnessFactor, 0.42, steel )", "#include <metalnessmap_fragment>", "metalnessFactor = 0.85 * steel"]) {
    const at = text.indexOf(bit, from);
    assert.ok(at >= from && text.indexOf(bit, at + 1) < 0, `${bit}: once, after what it needs`);
    from = at;
  }
  assert.notEqual(program(9, 0.88).key, key, "two blades painted differently do not share a program");
});
