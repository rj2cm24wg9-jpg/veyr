// A light body gets a coat of its own. Thinned to a fifth, a figure no longer fits the islands its sculptor cut the coat into:
// triangles reach across them and show flecks of whatever lies between. So the light mesh is cut into flat pieces afresh, the
// pieces are laid out side by side, and every point of them takes the colour of the nearest point of the full body.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** One number per place: corners that differ only in their point of the coat share it. */
export function weld(pos) {
  const seen = new Map(), out = new Uint32Array(pos.length / 3);
  for (let v = 0; v < out.length; v++) { const k = `${Math.round(pos[v * 3] * 2e4)},${Math.round(pos[v * 3 + 1] * 2e4)},${Math.round(pos[v * 3 + 2] * 2e4)}`; if (!seen.has(k)) seen.set(k, v); out[v] = seen.get(k); }
  return out;
}

/** `index`: the light triangles, over welded corners. `full`: the triangles they were thinned from, with `uv` into `coats` (RGB, `T` pixels wide).
 *  Returns the new corners (`of`: the old corner each one copies), their points of the coat, the triangles, and the coats laid out anew, `S` pixels wide. */
export function recoat({ index, pos, full, uv, coats, T, S }) {
  const P = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], n = index.length / 3, face = [], area = new Float32Array(n);
  for (let t = 0; t < n; t++) { const a = P(index[t * 3]), c = cross(sub(P(index[t * 3 + 1]), a), sub(P(index[t * 3 + 2]), a)); area[t] = Math.hypot(...c) / 2; face.push(unit(c)); }
  const across = new Map(), edge = (a, b) => (a < b ? a * 4294967 + b : b * 4294967 + a);
  for (let t = 0; t < n; t++) for (let c = 0; c < 3; c++) { const k = edge(index[t * 3 + c], index[t * 3 + ((c + 1) % 3)]); (across.get(k) ?? across.set(k, []).get(k)).push(t); }

  // pieces: grown from the largest triangle left, as long as they stay nearly flat and do not come to lie over themselves
  const pieceOf = new Int32Array(n).fill(-1), pieces = [], order = [...area.keys()].sort((a, b) => area[b] - area[a]);
  const grow = (seed) => {
    const own = [seed], id = pieces.length; let sum = face[seed].map((x) => x * area[seed]); pieceOf[seed] = id;
    for (let i = 0; i < own.length; i++) for (let c = 0; c < 3; c++) for (const q of across.get(edge(index[own[i] * 3 + c], index[own[i] * 3 + ((c + 1) % 3)]))) {
      if (pieceOf[q] >= 0 || dot(face[q], unit(sum)) < 0.55 || dot(face[q], face[own[i]]) < 0.3) continue;
      pieceOf[q] = id; own.push(q); sum = sum.map((x, k) => x + face[q][k] * area[q]);
    }
    const N = unit(sum), X = unit(cross(Math.abs(N[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], N)), Y = cross(N, X), flat = (v) => { const p = P(v); return [dot(p, X), dot(p, Y)]; };
    // a triangle seen from behind, or lying on one already laid, starts a piece of its own
    const cell = 0.006, taken = new Map(), kept = [];
    for (const t of own) {
      const q = [0, 1, 2].map((c) => flat(index[t * 3 + c])), turn = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]), spots = []; let hit = 0;
      each(q.map(([x, y]) => [x / cell, y / cell]), (i, j) => { const k = i * 100003 + j; spots.push(k); if (taken.has(k)) hit++; });
      if (turn <= 0 || (spots.length > 3 && hit > spots.length * 0.25)) { if (kept.length) { pieceOf[t] = -1; continue; } }
      for (const k of spots) taken.set(k, t); kept.push(t);
    }
    pieces.push({ tris: kept, flat });
  };
  for (const t of order) if (pieceOf[t] < 0) grow(t);

  // each piece turned to fill its box best
  for (const p of pieces) {
    const at = new Map(); for (const t of p.tris) for (let c = 0; c < 3; c++) { const v = index[t * 3 + c]; if (!at.has(v)) at.set(v, p.flat(v)); }
    let best = null; for (let a = 0; a < 18; a++) { const s = Math.sin((a * Math.PI) / 36), c = Math.cos((a * Math.PI) / 36); let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9; for (const [x, y] of at.values()) { const u = x * c - y * s, w = x * s + y * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, w); y1 = Math.max(y1, w); } const box = (x1 - x0) * (y1 - y0) + 0.01 * (x1 - x0 + y1 - y0); if (!best || box < best.box) best = { box, s, c, x0, y0, w: x1 - x0, h: y1 - y0 }; }
    p.at = new Map([...at].map(([v, [x, y]]) => [v, [x * best.c - y * best.s - best.x0, x * best.s + y * best.c - best.y0]])); p.w = best.w; p.h = best.h;
  }
  pieces.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);
  const total = area.reduce((s, x) => s + x, 0); let scale = Math.sqrt((S * S * 0.8) / total); while (!lay(scale)) scale *= 0.965;

  // corners, and the paint
  const of = [], point = [], tris = new Uint32Array(index.length), spots = coats.map(() => new Uint8Array(S * S * 3)), held = new Uint8Array(S * S), near = finder(pos, full); let k = 0;
  for (const p of pieces) {
    const mine = new Map(), px = (v) => { const [x, y] = p.at.get(v); return [x * scale + p.x + 1.5, y * scale + p.y + 1.5]; };
    for (const t of p.tris) {
      const v = [0, 1, 2].map((c) => index[t * 3 + c]), q = v.map(px), a = P(v[0]), b = P(v[1]), c = P(v[2]);
      for (const u of v) { if (!mine.has(u)) { mine.set(u, of.length); of.push(u); const [x, y] = px(u); point.push(x / S, y / S); } tris[k++] = mine.get(u); }
      each(q, (i, j, w) => {
        const o = j * S + i; if (i < 0 || j < 0 || i >= S || j >= S || (held[o] && Math.min(...w) < 0)) return;
        const hit = near([0, 1, 2].map((d) => w[0] * a[d] + w[1] * b[d] + w[2] * c[d]), face[t]), [u, s] = [0, 1].map((d) => hit.w[0] * uv[hit.v[0] * 2 + d] + hit.w[1] * uv[hit.v[1] * 2 + d] + hit.w[2] * uv[hit.v[2] * 2 + d]);
        for (const [m, coat] of coats.entries()) for (let d = 0; d < 3; d++) spots[m][o * 3 + d] = sample(coat, T, u, s, d);
        held[o] = 1;
      }, 0.75);
    }
  }
  return { of, uv: Float32Array.from(point), index: tris, coats: spots, held, pieces: pieces.length, scale };

  /** Finds room for every piece, largest first, on a sheet of squares two pixels wide. */
  function lay(scale) {
    const B = S >> 1, full = new Uint8Array(B * B); let from = 0;
    for (const p of pieces) {
      const w = Math.ceil((p.w * scale + 3) / 2), h = Math.ceil((p.h * scale + 3) / 2), mask = new Uint8Array(w * h); if (w > B || h > B) return false;
      for (const t of p.tris) each([0, 1, 2].map((c) => { const [x, y] = p.at.get(index[t * 3 + c]); return [x * scale + 1.5, y * scale + 1.5]; }), (i, j) => { for (const [a, b] of [[i - 1, j - 1], [i + 1, j - 1], [i - 1, j + 1], [i + 1, j + 1]]) { const x = Math.min(w - 1, Math.max(0, a >> 1)), y = Math.min(h - 1, Math.max(0, b >> 1)); mask[y * w + x] = 1; } }, 0.75);
      const cells = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) cells.push([x, y]);
      let put = false;
      search: for (let y = from; y <= B - h; y++) for (let x = 0; x <= B - w; x++) { let free = true; for (const [a, b] of cells) if (full[(y + b) * B + x + a]) { free = false; break; } if (free) { for (const [a, b] of cells) full[(y + b) * B + x + a] = 1; p.x = x * 2; p.y = y * 2; put = true; break search; } }
      if (!put) return false;
      while (from < B && full.subarray(from * B, from * B + B).every(Boolean)) from++;
    }
    return true;
  }
}

/** Every pixel whose middle lies in the triangle, or within `over` pixels of it, with its share of each corner. */
function each(q, put, over = 0) {
  const [a, b, c] = q, d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-12) return;
  const long = [Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1]), Math.hypot(b[0] - a[0], b[1] - a[1])], least = long.map((l) => (-over * l) / Math.abs(d));
  for (let j = Math.floor(Math.min(a[1], b[1], c[1]) - 0.5 - over); j <= Math.ceil(Math.max(a[1], b[1], c[1]) - 0.5 + over); j++) for (let i = Math.floor(Math.min(a[0], b[0], c[0]) - 0.5 - over); i <= Math.ceil(Math.max(a[0], b[0], c[0]) - 0.5 + over); i++) {
    const x = i + 0.5, y = j + 0.5, v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d, u = 1 - v - w;
    if (u >= least[0] && v >= least[1] && w >= least[2]) put(i, j, [u, v, w]);
  }
}
function sample(coat, T, u, v, d) {
  const x = u * T - 0.5, y = v * T - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, at = (p, q) => coat[(Math.min(T - 1, Math.max(0, q)) * T + Math.min(T - 1, Math.max(0, p))) * 3 + d];
  return Math.round((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
}

/** Looks up the point of a mesh that lies nearest to a given one and faces the same way: the lining of a cloak is not its outside. */
export function finder(pos, tris) {
  const cell = 0.04, n = tris.length / 3, grid = new Map(), key = (i, j, k) => ((i + 512) * 1024 + j + 512) * 1024 + k + 512, seen = new Int32Array(n).fill(-1), nor = new Float32Array(n * 3); let ask = 0;
  const P = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
  for (let t = 0; t < n; t++) {
    const q = [0, 1, 2].map((c) => P(tris[t * 3 + c])), lo = [0, 1, 2].map((d) => Math.floor(Math.min(q[0][d], q[1][d], q[2][d]) / cell)), hi = [0, 1, 2].map((d) => Math.floor(Math.max(q[0][d], q[1][d], q[2][d]) / cell)); nor.set(unit(cross(sub(q[1], q[0]), sub(q[2], q[0]))), t * 3);
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const h = key(i, j, k); (grid.get(h) ?? grid.set(h, []).get(h)).push(t); }
  }
  return (p, way) => {
    ask++; let best = Infinity, out = null, spare = Infinity, other = null; const at = p.map((x) => Math.floor(x / cell));
    for (let r = 0; r < 12; r++) {
      if (out && best < ((r - 1) * cell) ** 2) break;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
        for (const t of grid.get(key(at[0] + i, at[1] + j, at[2] + k)) ?? []) {
          if (seen[t] === ask) continue; seen[t] = ask;
          const v = [tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2]], w = nearest(p, P(v[0]), P(v[1]), P(v[2])), d = w[3], same = nor[t * 3] * way[0] + nor[t * 3 + 1] * way[1] + nor[t * 3 + 2] * way[2] > 0.15;
          if (same && d < best) { best = d; out = { v, w }; } if (d < spare) { spare = d; other = { v, w }; }
        }
      }
      if (!out && other && r > 2) break;
    }
    return out ?? other;
  };
}
/** The point of triangle abc nearest to p: its three shares, and the square of the distance. */
function nearest(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap), far = (u, v, w) => { let s = 0; for (let i = 0; i < 3; i++) s += (p[i] - u * a[i] - v * b[i] - w * c[i]) ** 2; return [u, v, w, s]; };
  if (d1 <= 0 && d2 <= 0) return far(1, 0, 0);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return far(0, 1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return far(1 - v, v, 0); }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return far(0, 0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return far(1 - w, 0, w); }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return far(0, 1 - w, w); }
  const s = 1 / (va + vb + vc); return far(1 - vb * s - vc * s, vb * s, vc * s);
}
