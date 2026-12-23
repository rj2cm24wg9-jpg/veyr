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

const { FOLIAGE_CUTOFF, foliageFrom, foliageMips, glowTex, stoneTex, waterNormalTex } = await import("./textures.ts");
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

/** Four leaf kinds, each a scatter of 9 px dabs of its own colour on empty (black, alpha 0) ground, in canvas order. */
function leaves(size: number, tints: number[][]) {
  const src = new Uint8ClampedArray(size * size * 4), half = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const h = Math.sin(Math.floor(x / 9) * 12.9898 + Math.floor(y / 9) * 78.233) * 43758.5453;
    if (h - Math.floor(h) > 0.55) continue;
    const row = size - 1 - y, tint = tints[(row >= half ? 2 : 0) + (x >= half ? 1 : 0)]; // texture order: tile 0 is bottom left
    src.set([...tint, 255], (y * size + x) * 4);
  }
  return src;
}
const TINTS = [[120, 140, 60], [180, 170, 80], [60, 90, 60], [100, 120, 50]];

test("foliage mips keep each leaf kind as full in the distance as it is up close", () => {
  const mips = foliageMips(leaves(256, TINTS), 256, 2);
  assert.deepEqual(mips.map((m) => m.width), [256, 128, 64, 32, 16, 8, 4, 2, 1], "a complete chain");
  const kept = (m: (typeof mips)[number], tile: number) => {
    const t = m.width / 2;
    let n = 0;
    for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) {
      const o = (((tile >> 1) * t + y) * m.width + (tile & 1) * t + x) * 4;
      if (m.data[o + 3] / 255 > FOLIAGE_CUTOFF) n++;
    }
    return n / (t * t);
  };
  for (let tile = 0; tile < 4; tile++) {
    const near = kept(mips[0], tile);
    for (const m of mips.slice(1, 5)) assert.ok(Math.abs(kept(m, tile) - near) < 0.06, `tile ${tile} at ${m.width}px keeps ${kept(m, tile).toFixed(2)} of ${near.toFixed(2)}`);
  }
});

test("foliage mips carry leaf colour only: no black behind a leaf, no other kind's colour", () => {
  for (const m of foliageMips(leaves(256, TINTS), 256, 2).slice(0, 8)) {
    const t = m.width / 2;
    for (let y = 0; y < m.width; y++) for (let x = 0; x < m.width; x++) {
      const tint = TINTS[(y >= t ? 2 : 0) + (x >= t ? 1 : 0)];
      for (let c = 0; c < 3; c++) assert.ok(Math.abs(m.data[(y * m.width + x) * 4 + c] - tint[c]) <= 2, `${m.width}px ${x},${y}`);
    }
  }
});

test("the foliage cut-off used for the mips is the one the material cuts at", () => {
  assert.equal(makeMaterials().foliage.alphaTest, FOLIAGE_CUTOFF);
});

test("the foliage texture carries the hand-built mips, and falls back to the canvas when its pixels are unreadable or made up", () => {
  const src = leaves(512, TINTS);
  for (let y = 500; y < 512; y++) for (let x = 0; x < 12; x++) src.set([214, 206, 194, 255], (y * 512 + x) * 4); // the patch trunks sample
  src.fill(0, 511 * 4, 512 * 4);
  const canvas = (data?: Uint8ClampedArray) => new THREE.CanvasTexture({ width: 512, height: 512, getContext: () => ({ getImageData: () => data && { data } }) } as unknown as HTMLCanvasElement);
  const t = foliageFrom(canvas(src));
  assert.equal(t.mipmaps?.length, 10, "512 down to 1");
  assert.equal(t.minFilter, THREE.LinearMipmapLinearFilter);
  assert.equal(t.colorSpace, THREE.SRGBColorSpace);
  assert.ok(t.version > 0, "marked for upload");
  assert.deepEqual([...(t.mipmaps![0] as { data: Uint8Array }).data.slice((6 * 512 + 6) * 4, (6 * 512 + 6) * 4 + 4)], [214, 206, 194, 255], "trunks still find their patch, at the bottom left");
  for (const bad of [undefined, new Uint8ClampedArray(src.length).fill(255), src.map((_, i) => (i * 97) % 256)]) {
    const c = canvas(bad);
    assert.equal(foliageFrom(c), c);
  }
});
