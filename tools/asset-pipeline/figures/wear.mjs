// What a war leaves on plate, laid on in the body's own space: a sculptor's coat is cut into hundreds of islands, and a pattern
// laid on the picture instead would break at each of their seams. Used by pack.mjs; the entry's keys are in README.md.
const mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const grain = (i, j, k) => {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(k, 0x1b873593);
  h = Math.imul(h ^ (h >>> 15), 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 0x2545f491); return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
};
/** Soft patches in space, 0 to 1, about `size` metres across, each with a smaller one in it. */
export function cloud(x, y, z, size) {
  let sum = 0;
  for (const [s, part] of [[size, 0.68], [size * 0.43, 0.32]]) {
    const X = x / s, Y = y / s, Z = z / s, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), [u, v, w] = [X - i, Y - j, Z - k].map((t) => t * t * (3 - 2 * t));
    const edge = (b, c) => mix(grain(i, j + b, k + c), grain(i + 1, j + b, k + c), u);
    sum += part * mix(mix(edge(0, 0), edge(1, 0), v), mix(edge(0, 1), edge(1, 1), v), w);
  }
  return sum;
}

/** How soiled the plate is at `p`: soot and rust sit in patches, thicker where the open sky (`sky`, 0 to 1) does not reach. */
export const soil = ([x, y, z], sky, share) => share * step(0.6 - 0.3 * (1 - sky), 0.86 - 0.3 * (1 - sky), cloud(x, y, z, 0.12));

/** Paint put on by hand: `[{ at, r: one radius or three, colour, share, both }]`, full in the middle of the spot and gone at its rim; `both` paints the other side of the body too. */
export function spots(list) {
  const all = list.flatMap((s) => { const r = Array.isArray(s.r) ? s.r : [s.r, s.r, s.r], one = { ...s, r }; return s.both ? [one, { ...one, at: [-s.at[0], s.at[1], s.at[2]] }] : [one]; });
  return (p, c) => { for (const s of all) { const m = (s.share ?? 1) * (1 - step(0.3, 1, Math.hypot(...p.map((v, i) => (v - s.at[i]) / s.r[i])))); if (m > 0) c = c.map((x, i) => mix(x, s.colour[i], m)); } return c; };
}

/** Hammer marks and dents, `deep` metres, written into the relief `N` where `metal` says plate. */
export function dent(N, S, at, metal, deep) {
  const high = new Float32Array(S * S); for (let k = 0; k < S * S; k++) high[k] = metal[k] > 0 ? deep * (cloud(at[k * 3], at[k * 3 + 1], at[k * 3 + 2], 0.075) + 0.3 * cloud(at[k * 3], at[k * 3 + 1], at[k * 3 + 2], 0.02)) : NaN;
  press(N, S, at, high, metal);
}
/** Heights, in metres over the skin, written into the relief `N` (S x S, rgb), `share` of each. `at` holds the place of each texel on the body, NaN off it. */
export function press(N, S, at, high, share) {
  const slope = (a, b) => { const far = Math.hypot(at[a * 3] - at[b * 3], at[a * 3 + 1] - at[b * 3 + 1], at[a * 3 + 2] - at[b * 3 + 2]), t = (high[b] - high[a]) / far; return far > 1e-5 && far < 0.03 && Number.isFinite(t) ? t : 0; };
  for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) {
    const k = j * S + i; if (!(share[k] > 0)) continue;
    // the picture's rows run down, the relief's green points up
    const n = [N[k * 3] / 127.5 - 1 - slope(k - 1, k + 1) * share[k], N[k * 3 + 1] / 127.5 - 1 + slope(k - S, k + S) * share[k], N[k * 3 + 2] / 127.5 - 1], l = Math.hypot(...n);
    for (let c = 0; c < 3; c++) N[k * 3 + c] = Math.round((n[c] / l + 1) * 127.5);
  }
}
