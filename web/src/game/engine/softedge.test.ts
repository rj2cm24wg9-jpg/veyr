import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { softEdge, softEdges } from "./softedge.ts";

const body = (maps: Partial<THREE.MeshStandardMaterialParameters> = { normalMap: new THREE.Texture() }) => new THREE.MeshStandardMaterial(maps);
/** What three hands a material before it compiles: the built-in source, its includes not yet written out. */
const source = () => ({ uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader });
const compiled = (m: THREE.Material) => { const s = source(); m.onBeforeCompile(s as never, null as never); return s; };

test("the edge is lit after the light in the shade has been worked out, and before the picture's colour is put together", () => {
  const plain = source().fragmentShader, lit = compiled(softEdge(body())).fragmentShader, at = lit.indexOf("float vkEdgeOn");
  assert.notEqual(lit, plain);
  assert.ok(at > lit.indexOf("#include <lights_fragment_end>"), "after three has gathered the sky's light");
  assert.ok(at < lit.indexOf("vec3 outgoingLight"), "before it is summed");
});

test("every name it reads is one three still gives it at that point", () => {
  const { ShaderChunk: C, ShaderLib } = THREE, names = [...compiled(softEdge(body())).fragmentShader.matchAll(/vkEdgeOn[\s\S]*?#endif/g)].join("");
  for (const [name, where] of [["iblIrradiance", C.lights_fragment_begin], ["geometryNormal", C.lights_fragment_begin], ["geometryViewDir", C.lights_fragment_begin], ["metalnessFactor", C.metalnessmap_fragment]] as const) {
    assert.ok(names.includes(name), `the edge reads ${name}`);
    assert.match(where, new RegExp(`(vec3|float) ${name}\\b`), `three declares ${name}`);
  }
  for (const chunk of ["lights_fragment_begin", "metalnessmap_fragment"]) assert.ok(ShaderLib.standard.fragmentShader.indexOf(`<${chunk}>`) < ShaderLib.standard.fragmentShader.indexOf("<lights_fragment_end>"));
});

test("what the material already did to its shader still happens, and it does not share a program with one that has no edge", () => {
  const m = body(); let seen = 0; m.onBeforeCompile = () => { seen++; }; m.customProgramCacheKey = () => "ghost";
  softEdge(m); compiled(m);
  assert.equal(seen, 1);
  assert.match(m.customProgramCacheKey(), /ghost/);
  assert.notEqual(m.customProgramCacheKey(), "ghost");
  assert.equal(softEdge(body()).customProgramCacheKey(), softEdge(body()).customProgramCacheKey(), "all such bodies share one program");
});

test("asked twice it is lit once", () => {
  const m = softEdge(body()), key = m.customProgramCacheKey(); softEdge(m);
  assert.equal(compiled(m).fragmentShader.split("float vkEdgeOn").length, 2);
  assert.equal(m.customProgramCacheKey(), key);
});

test("the light bodies of Low, which carry one painted coat and nothing else, compile no new program", () => {
  const m = body({ map: new THREE.Texture() }), key = m.customProgramCacheKey(); softEdge(m);
  assert.equal(compiled(m).fragmentShader, source().fragmentShader);
  assert.equal(m.customProgramCacheKey(), key);
});

test("a whole body: each part once, whatever else hangs in it left alone", () => {
  const root = new THREE.Group(), coat = body(), plain = new THREE.MeshBasicMaterial();
  const parts = [coat, coat, plain].map((m) => new THREE.Mesh(new THREE.BufferGeometry(), m));
  root.add(...parts, new THREE.Bone());
  softEdges(root);
  assert.equal(compiled(coat).fragmentShader.split("float vkEdgeOn").length, 2);
  assert.equal(plain.customProgramCacheKey(), new THREE.MeshBasicMaterial().customProgramCacheKey());
});
