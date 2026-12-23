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
export const CUT_SIZE = 512;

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
  // Stones first, each laid only on the ground it can reach: worn ovals of very mixed size, a third of the cells empty.
  const REACH = 0.32, inside = new Float32Array(n * n).fill(-1), painted = new Float32Array(n * n).fill(0.5);
  for (let f = 0; f < STONES; f++) for (let e = 0; e < STONES; e++) {
    const at = (f * STONES + e) * 7, big = stones[at + 3], tone = stones[at + 5];
    if (big < 0.34) continue;
    const r = 0.1 + 0.42 * (big - 0.34) ** 1.4 / 0.66 ** 1.4, t = (stones[at + 4] - 0.5) * 1.1, cos = Math.cos(t), sin = Math.sin(t);
    const mu = e + 0.3 + 0.4 * stones[at], mv = f + 0.3 + 0.4 * stones[at + 1], far = (r + REACH) * 1.2, k = n / STONES;
    for (let y = Math.ceil((mv - far) * k); y <= (mv + far) * k; y++) for (let x = Math.ceil((mu - far) * k); x <= (mu + far) * k; x++) {
      const dx = x / k - mu, dy = y / k - mv, p = Math.abs(dx * cos + dy * sin), q = Math.abs(dy * cos - dx * sin) * 1.45;
      if (p > r + REACH || q > r + REACH) continue;
      // between a circle and a box: broken stone, not eggs
      const s = r - (p ** 2.7 + q ** 2.7) ** (1 / 2.7), o = wrap(y, n) * n + wrap(x, n);
      if (s > inside[o]) { inside[o] = s; painted[o] = 0.2 + 0.4 * tone + 0.4 * (dy / r + 0.35 * dx / r * (tone > 0.5 ? 1 : -1)); }
    }
  }
  // Faces: wider than tall, as bedded rock splits. A small tile of the picture can only be won by the few points near it.
  const TILE = 16, half = TILE / 2, span = Math.hypot(COLS * half / n, ROWS * half / n * 1.15 + COLS * half / n * 0.15);
  for (let ty = 0; ty < n; ty += TILE) for (let tx = 0; tx < n; tx += TILE) {
    const mu = (tx + half) / n * COLS, mv = (ty + half) / n * ROWS, a = Math.floor(mu), b = Math.floor(mv), all: number[][] = [];
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const at = (wrap(b + j, ROWS) * COLS + wrap(a + i, COLS)) * 7;
      const pu = a + i + 0.08 + 0.84 * faces[at], pv = b + j + 0.2 + 0.6 * faces[at + 1], bend = 0.3 * (faces[at + 6] - 0.5);
      all.push([pu, pv, bend, faces[at + 2], Math.hypot(mu - pu, (mv - pv) * 1.15 + (mu - pu) * bend)]);
    }
    all.sort((p, q) => p[4] - q[4]);
    const few = all.filter((p) => p[4] <= all[1][4] + span * 2), m = few.length;
    for (let y = ty; y < ty + TILE; y++) for (let x = tx; x < tx + TILE; x++) {
      const fu = x / n * COLS, fv = y / n * ROWS, o = y * n + x;
      let near = 9, next = 9, face = 0, fx = 0, fy = 0;
      for (let q = 0; q < m; q++) {
        const p = few[q], dx = fu - p[0], dy = fv - p[1], lean = dy * 1.15 + dx * p[2], dist = Math.sqrt(dx * dx + lean * lean);
        if (dist < near) { next = near; near = dist; face = p[3]; fx = dx; fy = dy; } else if (dist < next) next = dist;
      }
      // A split face slopes its own way, keeps a bright upper lip and carries the drag of the pick across it.
      // Both faces fade to one dark value where they meet, or the jump between them would show the texture's own steps.
      const edge = Math.min(1, (next - near) * 8), drag = 0.5 + 0.5 * Math.sin((fx * (face - 0.5) * 9 + fy * 11) + face * 40);
      const flat = 0.2 + 0.56 * face + 0.14 * fy + 0.14 * fx * (face > 0.5 ? 1 : -1) + 0.05 * drag;
      out[o * 4] = byte(0.5 + inside[o] * 1.6);
      out[o * 4 + 1] = byte(painted[o]);
      out[o * 4 + 2] = byte((next - near) * 1.6);
      out[o * 4 + 3] = byte(0.16 + (flat - 0.16) * edge + 4 * edge * (1 - edge) * 0.4 * Math.max(0, fy));
    }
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
