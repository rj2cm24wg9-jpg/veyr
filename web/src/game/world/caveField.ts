/** The pure maths of a cave shell (see cave.ts): no three.js, so it runs under the test runner. */

/** Signed distance to the mask's edge on a grid (two-pass chamfer; exact enough at this scale). */
export function wallDistanceField(nx: number, nz: number, step: number, inside: (i: number, j: number) => boolean): Float32Array {
  const BIG = 1e6, D1 = step, D2 = step * Math.SQRT2;
  const pass = (want: boolean) => {
    const d = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) d[j * nx + i] = inside(i, j) === want ? BIG : 0;
    const relax = (k: number, i: number, j: number, c: number) => {
      if (i < 0 || j < 0 || i >= nx || j >= nz) return;
      const v = d[j * nx + i] + c;
      if (v < d[k]) d[k] = v;
    };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      relax(k, i - 1, j, D1); relax(k, i, j - 1, D1); relax(k, i - 1, j - 1, D2); relax(k, i + 1, j - 1, D2);
    }
    for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
      const k = j * nx + i;
      relax(k, i + 1, j, D1); relax(k, i, j + 1, D1); relax(k, i + 1, j + 1, D2); relax(k, i - 1, j + 1, D2);
    }
    return d;
  };
  const inD = pass(true), outD = pass(false);
  const out = new Float32Array(nx * nz);
  for (let k = 0; k < out.length; k++) out[k] = inD[k] > 0 ? inD[k] - step * 0.5 : -(outD[k] - step * 0.5);
  return out;
}

/** Headroom under the roof for a distance from the wall: walls rise fast, then the vault flattens under its cap. */
export function vault(d: number, cap: number) {
  if (d <= 0) return 1.7 + d * 1.55;
  return 1.7 + (cap - 1.7) * (1 - Math.exp(-d / Math.max(0.6, cap * 0.32)));
}
