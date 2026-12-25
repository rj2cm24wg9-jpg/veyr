/**
 * One garment over another. The suits were fitted to bodies, and people keep wool of their own on where a suit has no piece:
 * thicker than the body, so it would show through what is worn over it. Both are measured round the limb they lie on, and
 * either the outer one is let out over the inner (a mail skirt over trousers) or the inner drawn in under the outer (trousers
 * into boots, a sleeve into a gauntlet). Long hair is laid over what is worn on the back. Done once for each person and pair, on
 * the points at rest; it works for any suit.
 */
type V3 = readonly [number, number, number];
/** Triangles in numbered sections; the points are whole numbers, four apart, `unit` metres each. */
export type Cloth = { position: Int16Array; section: Uint8Array; index: ArrayLike<number> };
/** A bone at rest. `side`: 1 for the left of the body (x > 0), -1 for the right, 0 for what is in the middle and has both. */
export type Limb = { from: V3; to: V3; side: 1 | -1 | 0 };

/** 2 cm along the limb, 15° round it. */
const STEP = 0.02, COLS = 24;
/** How far above the joint measuring starts and below the next one it ends, and how far from the bone anything counts, in metres. */
const ABOVE = 0.12, BELOW = 0.3, FAR = 0.3;

/** Where a point lies on a limb: how far down it, how far out to its own side, and how far to the front (on a foot: up). */
function axes({ from, to, side }: Limb) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], length = Math.hypot(...d), dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let c = 0; c < 3; c++) d[c] /= length;
  const ref = Math.abs(d[2]) > 0.7 ? [0, 1, 0] : [0, 0, 1], k = dot(ref, d), v = ref.map((x, c) => x - k * d[c]), l = Math.hypot(...v);
  for (let c = 0; c < 3; c++) v[c] /= l;
  const u = [v[1] * d[2] - v[2] * d[1], v[2] * d[0] - v[0] * d[2], v[0] * d[1] - v[1] * d[0]], s = Math.sign(u[0] * side) || 1;
  return { from, side, length, d, u: u.map((x) => x * s), v, rows: Math.ceil((length + ABOVE + BELOW) / STEP) };
}
type Axes = ReturnType<typeof axes>;
const at = (a: Axes, x: number, y: number, z: number) => {
  const p = x - a.from[0], q = y - a.from[1], r = z - a.from[2];
  return [p * a.d[0] + q * a.d[1] + r * a.d[2], p * a.u[0] + q * a.u[1] + r * a.u[2], p * a.v[0] + q * a.v[1] + r * a.v[2]] as const;
};
const turn = (u: number, v: number) => (Math.atan2(u, v) / (2 * Math.PI) + 1) * COLS;

/** Points 12 mm apart all over the triangles of these sections, so that none of the steps they cross is missed. `to` says how a corner is measured; only what its first number puts between `low` and `high` counts. */
function strew(c: Cloth, unit: number, sections: readonly number[], side: number, to: (x: number, y: number, z: number) => V3, low: number, high: number, f: (a: number, b: number, c: number) => void) {
  const P = c.position, on = new Set(sections);
  for (let t = 0; t < c.index.length; t += 3) {
    if (!on.has(c.section[c.index[t]])) continue;
    const [i, j, k] = [c.index[t] * 4, c.index[t + 1] * 4, c.index[t + 2] * 4];
    if ((P[i] + P[j] + P[k]) * side < 0) continue;
    const A = to(P[i] * unit, P[i + 1] * unit, P[i + 2] * unit), B = to(P[j] * unit, P[j + 1] * unit, P[j + 2] * unit), C = to(P[k] * unit, P[k + 1] * unit, P[k + 2] * unit);
    if (Math.max(A[0], B[0], C[0]) < low || Math.min(A[0], B[0], C[0]) > high) continue;
    const long = Math.max(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]), Math.hypot(B[0] - C[0], B[1] - C[1], B[2] - C[2]), Math.hypot(C[0] - A[0], C[1] - A[1], C[2] - A[2])), n = Math.min(16, Math.ceil(long / 0.012));
    for (let g = 0; g <= n; g++) for (let h = 0; h <= n - g; h++) {
      const x = g / n, y = h / n, w = 1 - x - y;
      f(A[0] * w + B[0] * x + C[0] * y, A[1] * w + B[1] * x + C[1] * y, A[2] * w + B[2] * x + C[2] * y);
    }
  }
}

/** How far out the outermost of these sections reaches, in each step along the limb and round it; 0 where there is none of it. */
export function reach(c: Cloth, unit: number, sections: readonly number[], limb: Limb) {
  const a = axes(limb), out = new Float32Array(a.rows * COLS);
  strew(c, unit, sections, limb.side, (x, y, z) => at(a, x, y, z), -ABOVE, a.length + BELOW, (down, u, v) => {
    const r = Math.hypot(u, v), row = Math.floor((down + ABOVE) / STEP);
    if (row < 0 || row >= a.rows || r > FAR) return;
    const e = row * COLS + (Math.floor(turn(u, v)) % COLS);
    if (r > out[e]) out[e] = r;
  });
  return out;
}

/** The two columns a direction lies between, and how far towards the second. */
function between(u: number, v: number) {
  const x = turn(u, v) - 0.5, c = Math.floor(x);
  return [(c + COLS) % COLS, (c + 1 + COLS) % COLS, x - c] as const;
}
const each = (c: Cloth, sections: readonly number[], side: number, f: (i: number) => void) => {
  const on = new Set(sections);
  for (let i = 0; i < c.section.length; i++) if (on.has(c.section[i]) && c.position[i * 4] * side >= 0) f(i);
};
const put = (c: Cloth, unit: number, i: number, a: Axes, du: number, dv: number) => { for (let k = 0; k < 3; k++) c.position[i * 4 + k] = Math.round(c.position[i * 4 + k] + (a.u[k] * du + a.v[k] * dv) / unit); };

/**
 * Lets the outer garment out until it clears the inner by `gap` all the way down the limb. It keeps its folds: what lies
 * together moves together. Towards the other leg it only moves to the front or back. Changes `outer` in place.
 */
export function letOut(outer: Cloth, over: readonly number[], inner: Cloth, under: readonly number[], unit: number, limb: Limb, gap: number) {
  const a = axes(limb), I = reach(inner, unit, under, limb);
  // evening out leaves a little undone where the need is sharpest: the second time finishes that
  for (let pass = 0; pass < 2; pass++) ease(outer, over, I, a, unit, limb, gap);
}
function ease(outer: Cloth, over: readonly number[], I: Float32Array, a: Axes, unit: number, limb: Limb, gap: number) {
  const O = reach(outer, unit, over, limb), R = a.rows;
  let need = I.map((r, e) => (r && O[e] ? Math.min(0.05, Math.max(0, r + gap - O[e])) : -1));
  const around = (f: (near: number[]) => number) => need.map((_, e) => {
    const row = Math.floor(e / COLS), col = e % COLS, near: number[] = [];
    for (let y = Math.max(0, row - 1); y <= Math.min(R - 1, row + 1); y++) for (let x = -1; x < 2; x++) near.push(need[y * COLS + ((col + x + COLS) % COLS)]);
    return f(near);
  });
  // as much as the neediest place next to it, then evened out: a skirt has no dents
  for (let k = 0; k < 2; k++) need = around((near) => Math.max(...near));
  need = need.map((x) => Math.max(0, x));
  for (let k = 0; k < 2; k++) need = around((near) => near.reduce((t, x) => t + x, 0) / near.length);
  each(outer, over, limb.side, (i) => {
    const P = outer.position, [down, u, v] = at(a, P[i * 4] * unit, P[i * 4 + 1] * unit, P[i * 4 + 2] * unit), r = Math.hypot(u, v), y = (down + ABOVE) / STEP - 0.5;
    if (y < 0 || y >= R - 1 || r > FAR || r < 0.01) return;
    const row = Math.floor(y), f = y - row, [c, d, g] = between(u, v), line = (n: number) => need[n * COLS + c] * (1 - g) + need[n * COLS + d] * g;
    const start = Math.min(1, Math.max(0, (down + 0.02) / 0.06)), by = (line(row) * (1 - f) + line(row + 1) * f) * start * start * (3 - 2 * start);
    if (u >= 0) put(outer, unit, i, a, (u / r) * by, (v / r) * by);
    else put(outer, unit, i, a, 0, Math.sign(v) * by * Math.min(1.5, r / Math.max(1e-6, Math.abs(v))));
  });
}

/**
 * Draws the inner garment in until it lies `gap` under the outer one wherever there is any of that, and lets it widen again
 * past the outer one's edge as fast as it goes on from there. With `fade` it stops that far past the end of the limb. Changes
 * `inner` in place.
 */
export function drawIn(inner: Cloth, under: readonly number[], outer: Cloth, over: readonly number[], unit: number, limb: Limb, gap: number, fade = Infinity) {
  const a = axes(limb), O = reach(outer, unit, over, limb);
  const most = (col: number, down: number) => {
    let r = Infinity;
    for (let row = 0; row < a.rows; row++) if (O[row * COLS + col]) r = Math.min(r, O[row * COLS + col] - gap + Math.max(0, Math.abs(down - ((row + 0.5) * STEP - ABOVE)) - STEP / 2));
    return r;
  };
  each(inner, under, limb.side, (i) => {
    const P = inner.position, [down, u, v] = at(a, P[i * 4] * unit, P[i * 4 + 1] * unit, P[i * 4 + 2] * unit), r = Math.hypot(u, v);
    if (r < 1e-3 || down < -ABOVE || down > a.length + Math.min(BELOW, fade)) return;
    const [c, d, g] = between(u, v), p = most(c, down), q = most(d, down), to = Math.max(r * 0.35, p === Infinity ? q : q === Infinity ? p : p * (1 - g) + q * g);
    const by = (to - r) * Math.min(1, 1 - (down - a.length) / fade);
    if (by < 0) put(inner, unit, i, a, (u / r) * by, (v / r) * by);
  });
}

/** Hair is measured from behind, in steps of 2 cm across and up, 64 cm wide. */
const WIDE = 32;
/** How far back the hindmost of these sections lies in each step from `top` down, seen from behind; -Infinity where there is none of it. */
export function behind(c: Cloth, unit: number, sections: readonly number[], top: number, rows: number) {
  const out = new Float32Array(rows * WIDE).fill(-Infinity);
  strew(c, unit, sections, 0, (x, y, z) => [top - y, x, -z], 0, rows * STEP, (down, x, back) => {
    const row = Math.floor(down / STEP), col = Math.floor(x / STEP + WIDE / 2);
    if (row >= 0 && row < rows && col >= 0 && col < WIDE) out[row * WIDE + col] = Math.max(out[row * WIDE + col], back);
  });
  return out;
}
/**
 * Lays hair that falls down the back over what is worn there, `gap` clear of it, from the height `top` down. It moves straight
 * back, what lies together moves together, and under an edge that stands out it hangs on from there. Hair that ends less than
 * `long` below `top` lies on the head, not on the back, and stays as it is. Changes `hair` in place.
 */
export function layOver(hair: Cloth, strands: readonly number[], inner: Cloth, under: readonly number[], unit: number, top: number, gap: number, long = 0.14) {
  let end = top;
  each(hair, strands, 0, (i) => { end = Math.min(end, hair.position[i * 4 + 1] * unit); });
  if (top - end < long) return;
  const rows = Math.ceil((top - end) / STEP) + 1;
  const worn = behind(inner, unit, under, top, rows);
  // evening out leaves a little undone where the need is sharpest: the second time finishes that
  for (let pass = 0; pass < 2; pass++) {
    const own = behind(hair, unit, strands, top, rows);
    let need = own.map((z, e) => (z > -Infinity && worn[e] > -Infinity ? Math.min(0.12, Math.max(0, worn[e] + gap - z)) : 0));
    const cell = (row: number, col: number) => need[Math.min(rows - 1, Math.max(0, row)) * WIDE + Math.min(WIDE - 1, Math.max(0, col))];
    const over = (f: (row: number, col: number) => number) => { need = need.map((_, e) => f(Math.floor(e / WIDE), e % WIDE)); };
    over((r, c) => Math.max(cell(r, c), cell(r - 1, c), cell(r + 1, c), cell(r, c - 1), cell(r, c + 1)));
    for (let e = WIDE; e < need.length; e++) need[e] = Math.max(need[e], need[e - WIDE] - 0.3 * STEP);
    for (let k = 0; k < 2; k++) over((r, c) => (4 * cell(r, c) + cell(r - 1, c) + cell(r + 1, c) + cell(r, c - 1) + cell(r, c + 1)) / 8);
    each(hair, strands, 0, (i) => {
      const y = (top - hair.position[i * 4 + 1] * unit) / STEP - 0.5, x = (hair.position[i * 4] * unit) / STEP + WIDE / 2 - 0.5;
      if (y < -0.5) return;
      const r = Math.floor(y), c = Math.floor(x), f = y - r, g = x - c, line = (n: number) => cell(n, c) * (1 - g) + cell(n, c + 1) * g;
      hair.position[i * 4 + 2] -= Math.round((line(r) * (1 - f) + line(r + 1) * f) / unit);
    });
  }
}

/** Lengthens what ends above a shoe until it stands in it: its lowest `part` metres stretch down to `floor`. Changes `c` in place. */
export function standIn(c: Cloth, sections: readonly number[], unit: number, side: Limb["side"], floor: number, part = 0.07) {
  let edge = Infinity;
  each(c, sections, side, (i) => { edge = Math.min(edge, c.position[i * 4 + 1] * unit); });
  const top = edge + part, k = (top - floor) / part;
  if (k > 1) each(c, sections, side, (i) => { const y = c.position[i * 4 + 1] * unit; if (y < top) c.position[i * 4 + 1] = Math.round((top - (top - y) * k) / unit); });
}
