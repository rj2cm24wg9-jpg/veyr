import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import * as THREE from "three";

registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); } catch (e) {
      if (specifier.startsWith(".")) return next(specifier + ".ts", context);
      throw e;
    }
  },
});
(await import("../engine/shading.ts")).installShading();
const { HAZE_SHARE, ridgeMaterial, skyline } = await import("./horizon.ts");

test("the far woods fade into the haze of the hour, by less than their full distance", () => {
  const m = ridgeMaterial();
  assert.equal(m.fog, true);
  const shader = { vertexShader: THREE.ShaderLib.lambert.vertexShader } as THREE.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
  assert.match(shader.vertexShader, /#include <fog_vertex>\s+#ifdef USE_FOG\s+vAirRay \*= 0\.6;\s+#endif/);
  assert.match(THREE.ShaderChunk.fog_vertex, /vAirRay = /, "the ray it shortens is the one the haze is read along");
  // a clear day's density, looking a little up at the crest
  const haze = (metres: number, density = 0.006) => 1 - Math.exp(-((density * metres * HAZE_SHARE * 0.62) ** 2));
  assert.ok(haze(310) > 0.3 && haze(310) < haze(390) && haze(390) < haze(480) && haze(480) < 0.75, "each ridge paler than the one before it, and none gone");
  assert.ok(haze(310, 0.014) > 0.85, "a storm takes them");
});

test("a skyline meets itself after a full turn", () => {
  const r = { far: 390, high: 50, tooth: 5.2, color: new THREE.Color(0x4f6256), seed: 2 };
  assert.ok(Math.abs(skyline(r, 0) - skyline(r, Math.PI * 2)) < 1e-6);
});
