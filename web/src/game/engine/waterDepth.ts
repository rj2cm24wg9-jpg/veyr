import * as THREE from "three";

/** world box a depth map covers, and its resolution */
export type DepthBox = { minX: number; minZ: number; w: number; d: number; nx: number; nz: number };

/**
 * Water depth under a flat surface at `level`, sampled at texel centres over `box`: 0 on land and at the waterline,
 * rising to 255 at `full` metres deep. A flat water plane has no depth pass to read; this lets its shader shade the
 * shallows, the waterline and the deeps apart (Mire water).
 */
export function bakeDepth(box: DepthBox, heightAt: (x: number, z: number) => number, level = 0, full = 1.8): Uint8Array {
  const out = new Uint8Array(box.nx * box.nz);
  for (let j = 0; j < box.nz; j++) {
    const z = box.minZ + ((j + 0.5) / box.nz) * box.d;
    for (let i = 0; i < box.nx; i++) {
      const x = box.minX + ((i + 0.5) / box.nx) * box.w;
      const dep = (level - heightAt(x, z)) / full;
      out[j * box.nx + i] = Math.round(Math.min(1, Math.max(0, dep)) * 255);
    }
  }
  return out;
}

/** about one texel a metre, at most 512 a side */
export function depthBox(minX: number, minZ: number, w: number, d: number, perMetre = 1): DepthBox {
  return { minX, minZ, w, d, nx: Math.min(512, Math.max(2, Math.ceil(w * perMetre))), nz: Math.min(512, Math.max(2, Math.ceil(d * perMetre))) };
}

/** the baked depths as a linear-filtered single-channel texture (row j is world z rising, matching the shader's lookup) */
export function depthTexture(box: DepthBox, data: Uint8Array): THREE.DataTexture {
  const t = new THREE.DataTexture(data, box.nx, box.nz, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
