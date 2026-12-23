import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";

// Minimal canvas stub: painting is a no-op, we pin caching/options behaviour.
const ctx = new Proxy(
  {},
  {
    get: (_t, prop) => {
      if (prop === "createImageData")
        return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      if (prop === "createLinearGradient" || prop === "createRadialGradient")
        return () => ({ addColorStop() {} });
      return () => {};
    },
    set: () => true,
  },
);
(globalThis as Record<string, unknown>).document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
};

const { glowTex, stoneTex, waterNormalTex } = await import("./textures.ts");
const { makeMaterials } = await import("./materials.ts");

test("canvas textures are cached per key and honour repeat/color options", () => {
  assert.equal(glowTex(), glowTex(), "same key returns the cached texture");
  assert.notEqual(stoneTex("bone"), stoneTex("grey"), "tint variants are separate textures");
  assert.equal(glowTex().wrapS, THREE.ClampToEdgeWrapping, "glow does not repeat");
  assert.equal(stoneTex("bone").wrapS, THREE.RepeatWrapping, "stone tiles");
  assert.equal(stoneTex("bone").colorSpace, THREE.SRGBColorSpace);
  assert.notEqual(waterNormalTex().colorSpace, THREE.SRGBColorSpace, "normal map stays linear");
});

test("makeMaterials builds the shared set with cached maps", () => {
  const mats = makeMaterials();
  assert.equal(mats.stone.map, stoneTex("bone"), "material reuses the cached stone map");
  assert.equal(mats.window.emissiveIntensity, 0, "windows start unlit");
  assert.ok(mats.metal.metalness > 0.8 && mats.flat.roughness === 1);
});
