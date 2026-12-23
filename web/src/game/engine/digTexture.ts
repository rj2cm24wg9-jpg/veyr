import * as THREE from "three";
import { hash3 } from "../data/strata.ts";

/**
 * What cut ground is made of, close to. A miner stands a metre from the wall, where an ordinary picture of
 * soil is only a blur, so this holds distances and soft shading instead: the shader cuts the distances at a
 * threshold, so shapes keep a clean painted edge at any range, and lays the shading inside them. Up in the
 * picture is up on a wall, so stones and faces are painted lit from above. Built in code, tileable, one texture for all ground.
 *
 * R: how far inside a buried stone (0.5 is its edge, more is deeper in). G: that stone, painted.
 * B: distance to the nearest crack between two faces of split rock. A: that face, painted.
 */
export const CUT_SIZE = 256;

/** Faces and stones both come from points scattered one to a cell on a wrapped grid. */
export function cutLayer(n = CUT_SIZE): Uint8Array {
  const out = new Uint8Array(n * n * 4), byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const wrap = (v: number, m: number) => ((v % m) + m) % m;
  const COLS = 5, ROWS = 11, STONES = 9;
  // every point's numbers once, not once for each of the 25 cells around each pixel
  const table = (w: number, h: number, seed: number) => {
    const t = new Float32Array(w * h * 7);
    for (let d = 0; d < h; d++) for (let c = 0; c < w; c++) for (let k = 0; k < 7; k++) t[(d * w + c) * 7 + k] = hash3(c, d, k, seed);
    return t;
  };
  const faces = table(COLS, ROWS, 601), stones = table(STONES, STONES, 602);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, o = (y * n + x) * 4;
    // faces: wider than tall, as bedded rock splits
    let near = 9, next = 9, face = 0, fx = 0, fy = 0;
    const fu = u * COLS, fv = v * ROWS, a = Math.floor(fu), b = Math.floor(fv);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const at = (wrap(b + j, ROWS) * COLS + wrap(a + i, COLS)) * 7;
      const dx = fu - (a + i + 0.08 + 0.84 * faces[at + 0]), dy = fv - (b + j + 0.2 + 0.6 * faces[at + 1]);
      const lean = dy * 1.15 + dx * 0.3 * (faces[at + 6] - 0.5), dist = Math.sqrt(dx * dx + lean * lean);
      if (dist < near) { next = near; near = dist; face = faces[at + 2]; fx = dx; fy = dy; } else if (dist < next) next = dist;
    }
    // stones: worn ovals of very mixed size, a third of the cells empty
    let inside = -1, tone = 0.5, lift = 0;
    const su = u * STONES, sv = v * STONES, e = Math.floor(su), f = Math.floor(sv);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const at = (wrap(f + j, STONES) * STONES + wrap(e + i, STONES)) * 7, big = stones[at + 3];
      if (big < 0.34) continue;
      const r = 0.1 + 0.42 * (big - 0.34) ** 1.4 / 0.66 ** 1.4, t = (stones[at + 4] - 0.5) * 1.1;
      const dx = su - (e + i + 0.3 + 0.4 * stones[at + 0]), dy = sv - (f + j + 0.3 + 0.4 * stones[at + 1]);
      const p = dx * Math.cos(t) + dy * Math.sin(t), q = (dy * Math.cos(t) - dx * Math.sin(t)) * 1.45;
      // between a circle and a box: broken stone, not eggs
      const s = r - (Math.abs(p) ** 2.7 + Math.abs(q) ** 2.7) ** (1 / 2.7);
      if (s > inside) { inside = s; tone = stones[at + 5]; lift = dy / r + 0.35 * dx / r * (tone > 0.5 ? 1 : -1); }
    }
    out[o] = byte(0.5 + inside * 1.6);
    out[o + 1] = byte(0.2 + 0.4 * tone + 0.4 * lift);
    out[o + 2] = byte((next - near) * 1.6);
    // A split face slopes its own way, keeps a bright upper lip and carries the drag of the pick across it.
    // Both faces fade to one dark value where they meet, or the jump between them would show the texture's own steps.
    const edge = Math.min(1, (next - near) * 8), drag = 0.5 + 0.5 * Math.sin((fx * (face - 0.5) * 9 + fy * 11) + face * 40);
    const flat = 0.2 + 0.56 * face + 0.14 * fy + 0.14 * fx * (face > 0.5 ? 1 : -1) + 0.05 * drag;
    out[o + 3] = byte(0.16 + (flat - 0.16) * edge + 4 * edge * (1 - edge) * 0.4 * Math.max(0, fy));
  }
  return out;
}

let cut: THREE.DataTexture | null = null;
/** Shared by every world, like the ground's own layers, and never thrown away. */
export function cutTexture() {
  if (cut) return cut;
  cut = new THREE.DataTexture(cutLayer(), CUT_SIZE, CUT_SIZE, THREE.RGBAFormat);
  cut.wrapS = cut.wrapT = THREE.RepeatWrapping;
  cut.magFilter = THREE.LinearFilter;
  cut.minFilter = THREE.LinearMipmapLinearFilter;
  cut.generateMipmaps = true;
  cut.anisotropy = 4;
  cut.needsUpdate = true;
  return cut;
}
