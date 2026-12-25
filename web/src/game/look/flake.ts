import * as THREE from "three";

/** A flake close to the lens is never wider than this share of half the screen's height. */
export const FLAKE_MAX = 0.03;

/** A small soft round dot: without one a point sprite is a hard square. */
export function flakeSprite(n = 16): THREE.DataTexture {
  const px = new Uint8Array(n * n * 4).fill(255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
    const t = Math.min(1, Math.max(0, (1 - d) / 0.55));
    px[(y * n + x) * 4 + 3] = Math.round(255 * t * t * (3 - 2 * t));
  }
  const map = new THREE.DataTexture(px, n, n);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
