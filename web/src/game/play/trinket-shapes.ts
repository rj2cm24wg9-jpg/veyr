// Small painted shapes for things too small to be worth a download: closed pieces, millimetres in, `facets` rows out (held-look.ts).
export type P = readonly [number, number, number];

export class Shapes {
  rows: number[] = [];
  tri(a: P, b: P, c: P, k: P) { for (const v of [a, b, c]) this.rows.push(...v, ...k); }
  quad(a: P, b: P, c: P, d: P, k: P) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
  /** Rings of points joined side by side and closed at both ends. Rings run counter-clockwise seen from the first end. */
  loft(rings: P[][], paint: P | ((i: number, j: number) => P)) {
    const n = rings[0].length, k = (i: number, j: number) => (typeof paint === "function" ? paint(i, j) : paint);
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) this.quad(rings[i][j], rings[i + 1][j], rings[i + 1][(j + 1) % n], rings[i][(j + 1) % n], k(i, j));
    const last = rings[rings.length - 1];
    for (let j = 1; j + 1 < n; j++) {
      this.tri(rings[0][0], rings[0][j], rings[0][j + 1], k(0, 0));
      this.tri(last[0], last[j + 1], last[j], k(rings.length - 2, 0));
    }
  }
  /** A turned piece: (height, radius) going up. */
  turned(at: P, sections: readonly (readonly [number, number])[], sides: number, paint: P | ((i: number, j: number) => P)) {
    this.loft(sections.map(([y, r]) => Array.from({ length: sides }, (_, j) => {
      const a = (2 * Math.PI * j) / sides;
      return [at[0] + Math.cos(a) * r, at[1] + y, at[2] + Math.sin(a) * r] as const;
    })), paint);
  }
  /** A flat strap from a to b: `w` wide across `side`, `t` thick. */
  strap(a: P, b: P, side: P, w: number, t: number, k: P) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
    const n = [(d[1] * side[2] - d[2] * side[1]) / l, (d[2] * side[0] - d[0] * side[2]) / l, (d[0] * side[1] - d[1] * side[0]) / l];
    const end = (p: P): P[] => ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([u, v]) => [0, 1, 2].map((i) => p[i] + (side[i] * u * w + n[i] * v * t) / 2) as unknown as P);
    this.loft([end(a), end(b)], k);
  }
}

/** A round hound bell, slit across the bottom, hung by its loop from (x, y, z). `r` its radius. */
export function houndBell(s: Shapes, x: number, y: number, z: number, r: number, sides: number) {
  const BRASS: P = [204, 150, 66], RIM: P = [150, 104, 44], SLIT: P = [30, 22, 18];
  s.turned([x, y - r * 1.3, z], [[-r, r * 0.3], [-r * 0.55, r * 0.84], [-r * 0.06, r * 1.08], [r * 0.1, r], [r * 0.7, r * 0.7], [r, r * 0.2], [r * 1.3, r * 0.2]], sides,
    (i, j) => (i < 2 && j % Math.ceil(sides / 2) === 0 ? SLIT : i === 2 ? RIM : BRASS));
}
