// Hair for the beasts. A sculptor's wolf is as smooth as a china one: its coat has the colours of fur and none of its locks.
// Here every lock lies in the body's own space, its root upstream and its tip downstream of the way the hair grows, one over
// the other like shingles, so that no seam of the coat shows. pack.mjs takes their light and shade for the coat, their height
// for the relief, and a few hundred small spikes that break the smooth outline. The entry's keys are in README.md.
import { cloud } from "./wear.mjs";
const mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j, k, s) => { let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(k, 0x1b873593) ^ Math.imul(s, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 0x2545f491); return (h ^ (h >>> 16)) >>> 0; };
const share = (h, n) => ((h >>> (n * 10)) & 1023) / 1023;

/**
 * The way hair grows at `p` on a side that faces `n`: from the nose back along the trunk, a little down the flanks, and
 * straight down the legs, the chest and the hanging tail. The beast stands on y = 0 and faces +z; its legs begin at the
 * height `legs`, its tail hangs behind `rump`. `down`: a pelt that a man wears, which hangs down all over.
 */
export function lie([x, y, z], [nx, ny, nz], { legs = 0.5, rump = -0.6, down = false } = {}) {
  const fall = down ? 1 : Math.max(step(legs + 0.1, legs - 0.12, y), step(rump + 0.04, rump - 0.08, z)), t = [Math.sign(x) * 0.12 * (1 - fall), mix(-0.32, -1, fall), mix(-1, -0.4, fall)];
  const on = (a) => { const d = a[0] * nx + a[1] * ny + a[2] * nz, r = [a[0] - nx * d, a[1] - ny * d, a[2] - nz * d], l = Math.hypot(...r); return [r, l]; };
  let [r, l] = on(t); if (l < 0.12) [r, l] = on([0, -1, -0.02]); if (l < 1e-3) return [0, 0, -1];
  return r.map((v) => v / l);
}

/** How long the hair is at `p`, as a share of the longest: short on the face and the paws. `face`: where the head begins (z). */
export const length = ([, y, z], { legs = 0.5, face = 0.5, down = false } = {}) => down ? 1 : mix(1, 0.36, step(face - 0.06, face + 0.14, z)) * mix(1, 0.5, step(legs - 0.05, legs - 0.36, y));

/** `at(p, n)`: the hair at one place of the body: `shade`, times the coat's own light, about 1 on the whole, and `high`, metres over the skin. */
export function fur(spec) {
  const { wide = 0.018, long = 0.075, deep = 0.0024, strong = 1 } = spec, cell = wide * 1.05, reach = Math.ceil(long / cell) + 1;
  return (p, n) => {
    const t = lie(p, n, spec), b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], k = length(p, spec), L = long * k, W = wide * (0.5 + 0.5 * k) * 0.74;
    let top = -1, tip = 0, side = 0, tone = 0.5;
    for (let s = 0; s <= reach; s++) for (let j = -1; j <= 1; j++) for (let m = -1; m <= 1; m += 2) {
      const q = [0, 1, 2].map((c) => Math.floor((p[c] - t[c] * s * cell + b[c] * j * cell + n[c] * m * cell * 0.4) / cell)), h = hash(q[0], q[1], q[2], 1), g = hash(q[0], q[1], q[2], 2);
      const dx = p[0] - (q[0] + share(h, 0)) * cell, dy = p[1] - (q[1] + share(h, 1)) * cell, dz = p[2] - (q[2] + share(h, 2)) * cell; if (Math.abs(dx * n[0] + dy * n[1] + dz * n[2]) > cell * 0.8) continue;
      const turn = (share(g, 0) - 0.5) * 0.62, a = dx * t[0] + dy * t[1] + dz * t[2], c = dx * b[0] + dy * b[1] + dz * b[2], along = (a + c * turn) / (L * (0.65 + 0.5 * share(g, 1))); if (along <= 0 || along >= 1) continue;
      const u = Math.abs(c - a * turn) / (W * (1 - along) ** 0.6 * Math.min(1, 0.45 + along * 3)); if (u >= 1) continue;
      const high = (1 - u * u) * (0.45 + 0.55 * along) + 0.5 * share(g, 2); if (high > top) { top = high; tip = along; side = u; tone = share(g, 2); }
    }
    let strand = 0; for (let s = -3; s <= 3; s++) strand += cloud(p[0] + t[0] * s * 0.0055, p[1] + t[1] * s * 0.0055, p[2] + t[2] * s * 0.0055, 0.0062); strand = (strand / 7 - 0.5) * 2.4;
    const lock = top < 0 ? 0.62 : mix(0.7, 1.32, tip ** 0.75) * (1 - 0.3 * side * side) * (0.86 + 0.28 * tone);
    return { shade: 1 + strong * (0.3 + 0.7 * k) * (lock * (1 + strand * 0.42) - 1), high: deep * k * (Math.max(0, top) + strand * 0.35) };
  };
}

/**
 * Spikes of hair that stand off the body where it is long: the ruff, the breeches, the tail. `tufts`: `[{ at, r, n, long, wide, lift, both }]`,
 * `n` spikes on the skin within `r` of `at`. A spike has four corners and three sides, closed, its root sunk into the body; it is lit like
 * the skin it grows from, so that only the outline tells it. `near(p, n)` finds the point of the body's skin nearest to a place.
 * Returns the new corners (`from`: the body's corner whose bones each one follows) and their triangles, counted from 0.
 */
export function ruff({ pos, nor, uv, index, near, few = 1 }, tufts, spec) {
  const out = { pos: [], nor: [], uv: [], from: [], index: [] }, P = (a, v, k = 3) => Array.from(a.subarray(v * k, v * k + k)), add = (a, b, s) => a.map((x, i) => x + b[i] * s), len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((x) => x / l); }; let seed = 0;
  let A = 0, U = 0; const area = (v) => { const [a, b, c] = v.map((q) => P(pos, q)), e = add(b, a, -1), f = add(c, a, -1); return len([e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]) / 2; };
  for (let t = 0; t < index.length; t += 3) { const v = [index[t], index[t + 1], index[t + 2]], [a, b, c] = v.map((q) => P(uv, q, 2)); A += area(v); U += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; }
  const fine = Math.sqrt(U / A), paint = (hit) => [0, 1].map((d) => hit.v.reduce((s, v, i) => s + uv[v * 2 + d] * hit.w[i], 0));
  for (const one of tufts.flatMap((q) => (q.both ? [q, { ...q, at: [-q.at[0], q.at[1], q.at[2]] }] : [q]))) {
    const r = Array.isArray(one.r) ? one.r : [one.r, one.r, one.r], here = []; let sum = 0;
    for (let t = 0; t < index.length; t += 3) { const v = [index[t], index[t + 1], index[t + 2]], m = [0, 1, 2].map((c) => (pos[v[0] * 3 + c] + pos[v[1] * 3 + c] + pos[v[2] * 3 + c]) / 3); if (Math.hypot(...m.map((x, c) => (x - one.at[c]) / r[c])) < 1) { sum += area(v); here.push([sum, v]); } }
    for (let i = 0; i < Math.round(one.n * few) && here.length; i++) {
      const g = hash(++seed, 7, 13, 3), e = hash(seed, 17, 5, 4), pick = ((i + share(g, 0)) / Math.round(one.n * few)) * sum, v = here.find(([s]) => s >= pick)?.[1] ?? here.at(-1)[1]; let [a, b] = [share(g, 1), share(g, 2)]; if (a + b > 1) [a, b] = [1 - a, 1 - b];
      const w = [1 - a - b, a, b], p = [0, 1, 2].map((c) => v.reduce((s, q, d) => s + pos[q * 3 + c] * w[d], 0)), n = unit([0, 1, 2].map((c) => v.reduce((s, q, d) => s + nor[q * 3 + c] * w[d], 0))), t = lie(p, n, spec), side = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
      const L = (one.long ?? 0.08) * (0.7 + 0.6 * share(e, 0)), W = (one.wide ?? 0.03) * (0.75 + 0.5 * share(e, 1)), up = (one.lift ?? 0.4) * (0.6 + 0.8 * share(e, 2)), root = add(add(p, t, -0.18 * L), n, -0.2 * W), way = unit(add(t, n, up));
      const at = [add(root, side, -W / 2), add(root, side, W / 2), add(add(p, n, W * 0.3), t, 0.1 * L), add(p, way, L)], lit = [unit(add(n, side, -0.5)), unit(add(n, side, 0.5)), n, unit(add(n, t, 0.25))], mid = paint(near(p, n));
      const marks = [add(p, side, -W / 2), add(p, side, W / 2), p, add(p, t, L * 0.8)].map((q) => { const m = paint(near(q, n)); return Math.hypot(m[0] - mid[0], m[1] - mid[1]) > 1.6 * fine * (len(add(q, p, -1)) + 0.004) ? mid : m; }), k = out.from.length, body = v[w.indexOf(Math.max(...w))]; // the other side of a seam lies elsewhere on the coat
      for (let c = 0; c < 4; c++) { out.pos.push(...at[c]); out.nor.push(...lit[c]); out.uv.push(...marks[c]); out.from.push(body); }
      out.index.push(k, k + 3, k + 2, k + 2, k + 3, k + 1, k + 1, k + 3, k);
    }
  }
  return out;
}
