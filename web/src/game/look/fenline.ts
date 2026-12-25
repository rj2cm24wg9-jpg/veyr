/**
 * What closes the Mire off: beds of broken reed and low willows standing in the haze past the edge of the land, in three
 * rows, so that the marsh ends in uneven dark masses and not in a ruled line. One draw, seen only as an outline.
 */
import * as THREE from "three";
import { fbm, lerp, smoothstep } from "../engine/noise.ts";
import { tag } from "../engine/tag.ts";

const h01 = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/** How high the growth stands `along` metres round a row: 0 where there is open water. */
export function fenHeight(along: number, row: number) {
  const bed = smoothstep(0.4, 0.62, fbm(along * 0.021 + row * 7.3, row * 3.1, 3)) * (1.6 + 2.8 * fbm(along * 0.13, row + 4.2, 2));
  let top = bed;
  // a willow every thirty metres or so, where the dice allow it: a lopsided crown, not a dome
  const cell = Math.floor(along / 27);
  for (let c = cell - 1; c <= cell + 1; c++) {
    const pick = h01(c * 3.7 + row * 51);
    if (pick < 0.42) continue;
    const mid = (c + 0.2 + 0.6 * h01(c + row * 17)) * 27, wide = lerp(6, 15, h01(c * 1.9 + row)), high = lerp(4.5, 13, pick * h01(c * 5.1 + row * 9) + 0.15);
    const off = (along - mid) / wide;
    if (Math.abs(off) >= 1) continue;
    const crown = Math.sqrt(1 - off * off) * (0.72 + 0.28 * Math.sin(off * 5 + c)) * (0.62 + 0.75 * fbm(along * 0.42, c + row, 2));
    top = Math.max(top, high * crown);
  }
  return top;
}

/** `box` is the edge of the land, in world metres; `open` leaves a gap where a road or a wall stands. */
export function fenline(box: { minX: number; maxX: number; minZ: number; maxZ: number }, open: (x: number, z: number) => boolean): THREE.Mesh {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], STEP = 1.1;
  [5, 19, 34].forEach((out, row) => {
    const x0 = box.minX - out, x1 = box.maxX + out, z0 = box.minZ - out, z1 = box.maxZ + out, w = x1 - x0, d = z1 - z0, round = 2 * (w + d), n = Math.round(round / STEP);
    let was = false;
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * round, wander = (fbm(s * 0.03, row * 9 + 1, 2) - 0.5) * 11;
      const [x, z, nx, nz] = s < w ? [x0 + s, z0 + wander, 0, 1] : s < w + d ? [x1 - wander, z0 + s - w, -1, 0] : s < 2 * w + d ? [x1 - (s - w - d), z1 - wander, 0, -1] : [x0 + wander, z1 - (s - 2 * w - d), 1, 0];
      const h = fenHeight(s, row), up = h < 0.25 || open(x, z) ? 0 : h * (0.7 + 0.55 * h01(i * 1.7 + row * 31)), at = pos.length / 3;
      const lean = (h01(i + 0.3) - 0.5) * 0.9;
      pos.push(x, -0.4, z, x + nz * lean, up - 0.1, z - nx * lean);
      nor.push(nx, 0.5, nz, nx, 1.2, nz);
      const k = 0.75 + 0.5 * h01(i * 3.3 + row);
      col.push(0.016, 0.02, 0.011, 0.052 * k, 0.056 * k, 0.027 * k);
      const now = up > 0;
      if (i && (now || was)) idx.push(at - 2, at, at - 1, at - 1, at, at + 1);
      was = now;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const m = tag(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), "foliage");
  m.name = "fenline";
  return m;
}
