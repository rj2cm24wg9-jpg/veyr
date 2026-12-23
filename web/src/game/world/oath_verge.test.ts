import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import * as THREE from "three";
import { fernGeo, leafLit, painted, windy } from "../engine/kit.ts";
import { distToPolyline } from "../engine/noise.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
});
const { VERGE, vergeFerns } = await import("./oath_verge.ts");
const { CLEARINGS, PATH_SHRINE, VILLAGE } = await import("./layout.ts");

test("oath verge: the ferns line the road to the grove, and leave the road and the fighting ground open", () => {
  const ferns = vergeFerns(() => true), grove = CLEARINGS.find((c) => c.name === "shrine")!;
  assert.deepEqual(ferns, vergeFerns(() => true), "every player in a realm sees the same ones");
  assert.ok(ferns.length > 80 && ferns.length <= VERGE.along + VERGE.ring);
  for (const f of ferns) {
    assert.ok(distToPolyline(f.x, f.z, PATH_SHRINE) >= VERGE.near);
    assert.ok(Math.hypot(f.x - grove.x, f.z - grove.z) > grove.r);
    assert.ok(Math.hypot(f.x - VILLAGE.x, f.z - VILLAGE.z) > VILLAGE.r + VERGE.sight / 2);
  }
  assert.ok(vergeFerns((x) => x > 20).every((f) => f.x > 20), "nothing grows where the world says no");
});

test("fern: arching fronds at no more triangles than before, rooted, with its upper side to the light", () => {
  const g = fernGeo(), p = g.getAttribute("position"), n = g.getAttribute("normal");
  assert.equal(g.index!.count / 3, 36);
  let wide = 0, tall = 0;
  for (let i = 0; i < p.count; i++) {
    wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)));
    tall = Math.max(tall, p.getY(i));
    assert.ok(n.getY(i) > 0.5 && p.getY(i) > -0.1);
  }
  assert.ok(wide > 0.7 && wide < 1.1 && tall > 0.4 && tall < 0.85);
});

test("fern: the shader still finds the line that would darken the underside of a leaf", () => {
  const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  const mat = leafLit(painted(windy(new THREE.MeshStandardMaterial(), 0.1, 0, 1)));
  mat.onBeforeCompile(s as never, null as never);
  assert.match(s.fragmentShader, /float faceDirection = 1\.0;/);
  assert.match(s.vertexShader, /vBrush/);
  assert.match(mat.customProgramCacheKey(), /\|leaf$/);
});
