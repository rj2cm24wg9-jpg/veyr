import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import * as THREE from "three";

registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); } catch (e) { if (specifier.startsWith(".") && !/\.\w+$/.test(specifier)) return next(`${specifier}.ts`, context); throw e; }
  },
});
const { distantMist } = await import("./mist.ts");

test("mist sheets thin out near the eye and edge-on: the shader still has the lines this hangs on", () => {
  const s = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
  const mat = distantMist(new THREE.MeshBasicMaterial({ transparent: true }));
  mat.onBeforeCompile(s as never, null as never);
  assert.match(s.vertexShader, /vSheet = \(modelMatrix \* vec4\(transformed, 1\.0\)\)\.xyz - cameraPosition;/);
  assert.match(s.fragmentShader, /varying vec3 vSheet;/);
  assert.match(s.fragmentShader, /diffuseColor\.a \*= smoothstep\(6\.0, 20\.0, sheetD\)/);
  // the plain material must not share a program with this one
  assert.notEqual(mat.customProgramCacheKey(), new THREE.MeshBasicMaterial().customProgramCacheKey());
});
