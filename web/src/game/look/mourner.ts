import * as THREE from "three";
import { fbm } from "../engine/noise.ts";
import { boxUV, merge, tint } from "../engine/kit.ts";
import { lowTier } from "../engine/lowTier.ts";

/**
 * A mourner cut in stone, worn by weather: a hooded figure bowed over its folded hands, its robe falling in folds to a
 * square plinth. Faces +z and stands on y = 0. In the kit's stone uv (2 m a tile).
 */
export function mourner(seed: number): THREE.BufferGeometry {
  // [height, half width, half depth, lean forward]
  const ALL = [[0.42, 0.5, 0.44, 0], [0.62, 0.45, 0.4, 0.0], [1.05, 0.36, 0.33, 0.0], [1.4, 0.34, 0.29, 0.02], [1.62, 0.44, 0.3, 0.05], [1.8, 0.41, 0.28, 0.09], [1.93, 0.31, 0.26, 0.13], [2.06, 0.26, 0.27, 0.17], [2.22, 0.24, 0.27, 0.2], [2.37, 0.17, 0.2, 0.16], [2.48, 0.03, 0.05, 0.07]] as const;
  const RINGS = lowTier() ? ALL.filter((_, i) => ![1, 3, 6].includes(i)) : ALL;
  const N = lowTier() ? 6 : 16, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  RINGS.forEach(([y, w, d, lean], j) => {
    for (let i = 0; i <= N; i++) {
      const a = ((i % N) / N) * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a), robe = Math.max(0, 1 - (y - 0.42) / 1.1);
      let k = 1 + robe * 0.11 * Math.sin(a * 7 + seed) + (fbm(sx * 2 + seed * 3, cz * 2 + y * 2.2, 2) - 0.5) * 0.16;
      let z = cz * d * k + lean;
      if (y > 1.98 && y < 2.3 && cz > 0.6) z -= 0.17 * (cz - 0.6) / 0.4; // the hollow of the hood
      if (y > 1.3 && y < 1.5 && cz > 0.7) k += 0.24; // folded hands under the sleeves
      pos.push(sx * w * k, y, y > 1.3 && y < 1.5 ? cz * d * k + lean : z);
      uv.push((i / N) * 1.3 * 0.35, y * 0.2);
      if (i && j) {
        const q = j * (N + 1) + i;
        idx.push(q, q - 1, q - N - 2, q, q - N - 2, q - N - 1);
      }
    }
  });
  let g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g = g.toNonIndexed();
  g.computeVertexNormals();
  const low = lowTier(), base = low ? [boxUV(1.12, 0.45, 1.12).translate(0, 0.22, 0)] : [boxUV(1.12, 0.3, 1.12).translate(0, 0.15, 0), boxUV(0.98, 0.14, 0.98).translate(0, 0.36, 0)];
  // rain has washed the shoulders pale; soot and damp keep to the folds and the foot
  return tint(merge([g, ...base]), (x, y, z, _nx, ny) => C.setScalar(0.2 + 0.17 * Math.max(0, ny) + 0.16 * fbm(x * 3 + seed, y * 2 + z, 2) + 0.05 * y).multiply(WARM));
}
const C = new THREE.Color(), WARM = new THREE.Color(1, 0.96, 0.9);
