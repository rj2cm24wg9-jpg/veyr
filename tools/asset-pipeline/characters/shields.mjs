// The library's shields made ready to carry: one drawing each, about a thousand triangles, KTX2 pictures.
//   node characters/shields.mjs <folder with the library files> <out folder> [name…]
// `ward.glb` is not from the library: characters/ward.py builds it, into the same folder.
// The out folder is web/public/models. Each run prints the line for GLB_HELD in web/src/game/play/weapons.ts: a shield is
// carried by the point its fist closes round, its face to +z.
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "@gltf-transform/extensions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { ktx } from "./ktx.mjs";

/** Metres from the fist to the back of the board, and to the middle of the bar it holds. */
const BOARD = 0.012, BAR = -0.05;
/** What stands further than this behind the board, in the source's metres, is the bar. */
const STANDS = 0.045;
const light = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b, hue = (h) => [16, 8, 0].map((s) => ((h >> s) & 255) / 255);
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
/** `to` with the light and dark of `c`, which is `mean` light on the whole. */
const dyed = (c, to, mean, keep = 1) => hue(to).map((x) => x * Math.min(2.2, (light(c) / mean) ** keep));
const blue = ([r, g, b]) => step(0.03, 0.1, b - Math.max(r, 0.9 * g)), red = ([r, g, b]) => step(0.04, 0.3, r - Math.max(g, b)), pale = (c) => step(0.45, 0.65, Math.min(...c));
const IRON = 0x77797c, STEEL = 0xa3a7ac, OAK = 0x94703f, WALNUT = 0x4f3520, BONE = 0xb3a383, OXBLOOD = 0x571b18, HIDE = 0x3f2a1a;

// What a point of the shield becomes: its colour, and if they change its metal and its roughness.
const metal = (c, to, mean, p, rough = p.rough) => ({ c: dyed(c, to, mean, 0.8), metal: 1, rough });
const wood = (p, to = 0x6f5438, dark = 1) => ({ c: p.grain.map((x, i) => hue(to)[i] * x * dark), metal: 0, rough: 0.8 });
const hide = (c, mean) => ({ c: dyed(c, HIDE, mean, 0.5), metal: 0, rough: 0.72 });
/** The board's back: old wood inside a rim of its own metal, a bar bound in hide. */
const inside = (c, p, rim, to, mean) => (p.bar ? hide(c, 0.2) : p.edge < rim ? metal(c, to, mean, p) : wood(p, undefined, 0.55 + 0.45 * step(rim, rim + 0.1, p.edge)));
/** a band pointing up: the arms of the iron heater */
const chevron = (x, y) => step(0.2, 0.185, Math.abs(y - 0.12 + 0.62 * Math.abs(x)));

// What each is made from: source file, height in metres, triangles; [half width, low, high] of the bar the hand holds and the board's
// back there, in metres of the source; and its paint, from a colour of the picture and what is known of the point: x and y from -1 to 1,
// `edge` how far it is from the outline (1 = half the width), whether it is on the back or on the bar, and the wood's grain there.
const SHIELDS = {
  shared_shield_heater_iron: { from: "mint_knight-heater-shield.glb", high: 0.72, tris: 1100, bar: [0.32, 0, 0.38, 0.03], at: 0.17,
    paint: (c, p) => p.back || p.bar ? inside(c, p, 0.07, IRON, 0.66) : p.metal > 0.5 ? metal(c, IRON, 0.72, p) : { c: mix(dyed(c, OXBLOOD, 0.27, 0.8), dyed(c, BONE, 0.27, 0.8), chevron(p.x, p.y) * (1 - 0.7 * step(0.34, 0.42, light(c)))) } },
  shared_shield_kite_steel: { from: "mint_norman-kite-shield.glb", high: 0.82, tris: 1200, bar: [0.1, -0.2, 0.4, -0.012], at: 0.1,
    paint: (c, p) => p.back || p.bar ? inside(c, p, 0.1, STEEL, 0.4) : p.metal > 0.5 ? metal(c, STEEL, 0.55, p) : { c: mix(c, dyed(c, 0x4d5661, 0.5, 0.9), blue(c)).map((x, i) => x * p.grain[i] ** 0.5) } },
  shared_shield_kite_silver: { from: "polyhaven_kite_shield.glb", high: 0.84, wide: 0.42, tris: 1300,
    paint: (c, p) => p.trim ? { c: mix(hue(0x66645f), hue(0xc3c6ca), 0.25 + 0.75 * p.metal), metal: 1, rough: 0.62 - 0.3 * p.metal } : { c: mix(mix(c, dyed(c, 0x2f3b5c, 0.22, 0.8), red(c)), dyed(c, 0xb9b6ad, 0.75), pale(c)) } },
  shared_shield_round_oak: { from: "mint_round-wooden-viking-shield.glb", high: 0.62, tris: 1100, bar: [0.1, -0.7, 0.7, -0.11], at: 0,
    paint: (c, p) => p.back || p.bar ? (p.bar ? wood(p, WALNUT) : inside(c, p, 0.05, IRON, 0.4)) : p.metal > 0.5 ? metal(c, IRON, 0.45, p) : { ...wood(p, red(c) > 0.5 ? WALNUT : OAK), c: mix(dyed(c, OAK, 0.88, 1.2), dyed(c, WALNUT, 0.3, 0.9), red(c)).map((x, i) => x * p.grain[i]) } },
  shared_shield_buckler_oak: { from: "mint_steel-round-buckler.glb", high: 0.4, tris: 900, bar: [0.14, -0.4, 0.4, -0.12], at: 0,
    paint: (c, p) => { const far = Math.hypot(p.x, p.y); return p.back || p.bar ? inside(c, p, 0.16, IRON, 0.4) : far > 0.8 ? metal(c, IRON, 0.6, p, 0.5) : far > 0.36 ? { ...wood(p, OAK), c: dyed(c, OAK, 0.88, 0.8).map((x, i) => x * p.grain[i]) } : metal(c, IRON, 0.6, p, 0.42); } },
  // built by ward.py, which paints it too: only packed here
  shared_shield_ward_grave: { from: "ward.glb", high: 0.86, tris: 1100, bar: [0.05, 0.34, 0.6, 0], at: 0.47, paint: (c) => ({ c }) },
};

/** Points across the picture of colour; shine and bumps have half as many. */
const E = 1024;
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const [from, to, ...only] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

/** Everything the file draws as one list of points, its pictures side by side where it has two sets. */
async function read(file) {
  const doc = await io.read(join(from, file)), parts = [], sets = [];
  for (const node of doc.getRoot().listNodes()) for (const prim of node.getMesh()?.listPrimitives() ?? []) {
    const m = prim.getMaterial(); let set = sets.indexOf(m); if (set < 0) set = sets.push(m) - 1;
    const by = node.getWorldMatrix(), P = prim.getAttribute("POSITION").getArray(), pos = Float32Array.from(P, (x, i) => x + by[12 + (i % 3)]);
    parts.push({ mesh: node.getName() || node.getMesh().getName(), set, pos, nor: Float32Array.from(prim.getAttribute("NORMAL").getArray()), uv: Float32Array.from(prim.getAttribute("TEXCOORD_0").getArray()), index: Uint32Array.from(prim.getIndices().getArray()) });
  }
  return { parts, sets };
}

/** The pieces of a part that hang together, as lists of triangles. */
function pieces({ pos, index }) {
  const n = pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, first = new Map();
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((c) => Math.round(pos[i * 3 + c] * 4000)).join(); first.has(k) ? (up[top(i)] = top(first.get(k))) : first.set(k, i); }
  for (let t = 0; t < index.length; t += 3) for (let e = 1; e < 3; e++) up[top(index[t])] = top(index[t + e]);
  const out = new Map(); for (let t = 0; t < index.length; t += 3) { const k = top(index[t]); (out.get(k) ?? out.set(k, []).get(k)).push(index[t], index[t + 1], index[t + 2]); }
  return [...out.values()].map((ix) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const v of ix) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], pos[v * 3 + c]); hi[c] = Math.max(hi[c], pos[v * 3 + c]); } return { ix, lo, hi, mid: lo.map((x, c) => (x + hi[c]) / 2) }; }).sort((a, b) => b.ix.length - a.ix.length);
}

async function make(name, s) {
  const { parts, sets } = await read(s.from), box = [[9, 9, 9], [-9, -9, -9]];
  for (const p of parts) for (let i = 0; i < p.pos.length; i++) { box[0][i % 3] = Math.min(box[0][i % 3], p.pos[i]); box[1][i % 3] = Math.max(box[1][i % 3], p.pos[i]); }
  const k = s.high / (box[1][1] - box[0][1]), kx = s.wide ? s.wide / (box[1][0] - box[0][0]) : k, mid = (box[0][0] + box[1][0]) / 2;
  let grip, board = s.bar?.[3] ?? 0;
  const where = places(parts, sets.length, box, board);
  if (s.bar) {
    // the bar stands off far enough for a fist: its feet stay on the board, the rest goes back by `off`
    const [w, y0, y1, back] = s.bar, p = parts[0], z = []; grip = [mid, s.at];
    const near = (i) => Math.abs(p.pos[i * 3] - mid) < w && p.pos[i * 3 + 1] > y0 && p.pos[i * 3 + 1] < y1 && p.pos[i * 3 + 2] < back - STANDS;
    for (let i = 0; i < p.pos.length / 3; i++) if (near(i) && Math.abs(p.pos[i * 3 + 1] - s.at) < 0.08) z.push(p.pos[i * 3 + 2]);
    const bar = (Math.min(...z) + Math.max(...z)) / 2, off = Math.max(0, bar - back - (BAR - BOARD) / k);
    for (let i = 0; i < p.pos.length / 3; i++) if (near(i)) p.pos[i * 3 + 2] -= off * Math.min(1, step(y0, y0 + 0.3 * (s.at - y0), p.pos[i * 3 + 1]) * step(y1, y1 - 0.3 * (y1 - s.at), p.pos[i * 3 + 1]));
  } else {
    // Poly Haven's kite is in pieces: one of its two straps becomes the grip, the bolts are left to the picture
    const [body, trim, clamps] = parts, all = pieces(body), strap = all.filter((q) => q.hi[1] - q.lo[1] > 0.2 && q.hi[0] - q.lo[0] < 0.1);
    const held = strap[0]; body.index = Uint32Array.from(all.filter((q) => !strap.includes(q) && q.ix.length > 300 * 3 || q === held).flatMap((q) => q.ix));
    clamps.index = Uint32Array.from(pieces(clamps).filter((q) => q.ix.length > 300 * 3).flatMap((q) => q.ix));
    board = held.hi[2]; grip = [mid, held.mid[1]];
    const off = Math.max(0, held.lo[2] + 0.008 - board - (BAR - BOARD) / k);
    for (const v of new Set(held.ix)) { body.pos[v * 3] += mid - held.mid[0]; body.pos[v * 3 + 2] -= off * step(held.hi[2], held.lo[2], body.pos[v * 3 + 2]); }
    body.want = 0.36; trim.want = 0.36; clamps.want = 0.28;
  }
  const pos = [], nor = [], uv = [], index = [];
  for (const p of parts) {
    const n = p.pos.length / 3, at = new Float32Array(n * 5); for (let i = 0; i < n; i++) at.set([p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2], p.uv[i * 2], p.uv[i * 2 + 1]], i * 5);
    const want = Math.min(p.index.length, Math.round(s.tris * (p.want ?? 1)) * 3); let ix = p.index;
    ix = MeshoptSimplifier.simplifyWithAttributes(ix, p.pos, 3, at, 5, [0.2, 0.2, 0.2, 0.5, 0.5], null, want, 1, [])[0];
    if (ix.length > want * 1.05) ix = MeshoptSimplifier.simplifyWithAttributes(p.index, p.pos, 3, at, 5, [0.2, 0.2, 0.2, 1.4, 1.4], null, want, 1, ["Permissive"])[0];
    const first = pos.length / 3; for (const v of ix) index.push(first + v);
    for (let i = 0; i < n; i++) {
      pos.push((p.pos[i * 3] - grip[0]) * kx, (p.pos[i * 3 + 1] - box[0][1]) * k, (p.pos[i * 3 + 2] - board) * k);
      const m = [p.nor[i * 3] / kx, p.nor[i * 3 + 1] / k, p.nor[i * 3 + 2] / k], l = Math.hypot(...m) || 1; nor.push(...m.map((x) => x / l));
      uv.push(sets.length > 1 ? (p.uv[i * 2] + p.set) / sets.length : p.uv[i * 2], p.uv[i * 2 + 1]);
    }
  }
  const [remap, used] = MeshoptEncoder.reorderMesh(Uint32Array.from(index), true, true), order = Uint32Array.from(index, (v) => remap[v]);
  const pick = (a, c, T, f = (x) => x) => { const r = new T(used * c); for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) for (let e = 0; e < c; e++) r[remap[v] * c + e] = f(a[v * c + e]); return r; };
  const doc = new Document(), buffer = doc.createBuffer(), acc = (a, type, norm = false) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(a).setNormalized(norm);
  const maps = await pictures(sets, s, where, [((box[1][0] - box[0][0]) / 2) * kx, s.high / 2, k], (box[0][1] + box[1][1]) / 2), mat = doc.createMaterial(name).setMetallicFactor(1).setRoughnessFactor(1), tex = (what) => doc.createTexture(what).setImage(maps[what]).setMimeType("image/ktx2");
  const orm = tex("orm"); mat.setBaseColorTexture(tex("base")).setNormalTexture(tex("normal")).setMetallicRoughnessTexture(orm).setOcclusionTexture(orm);
  const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc(Uint16Array.from(order), "SCALAR")).setAttribute("POSITION", acc(pick(pos, 3, Float32Array), "VEC3")).setAttribute("NORMAL", acc(pick(nor, 3, Int8Array, (x) => Math.round(x * 127)), "VEC3", true)).setAttribute("TEXCOORD_0", acc(pick(uv, 2, Uint16Array, (x) => Math.round(Math.max(0, Math.min(1, x)) * 65535)), "VEC2", true));
  doc.createScene().addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  doc.createExtension(KHRTextureBasisu).setRequired(true); doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const file = join(to, name + ".glb"); await io.write(file, doc);
  console.log(`${name}: ${order.length / 3} triangles, ${used} vertices, ${statSync(file).size >> 10} kB; at: [0, ${(-(grip[1] - box[0][1]) * k).toFixed(3)}, ${BOARD}]`);
}

/** What is known of every point of the picture: x and y from -1 to 1, how far it faces forward, how far it stands behind the board, how far it is from the outline. */
function places(parts, sets, box, board) {
  const wide = E / sets, out = new Float32Array(E * E * 5).fill(NaN), half = [(box[1][0] - box[0][0]) / 2, (box[1][1] - box[0][1]) / 2], mid = [box[0][0] + half[0], box[0][1] + half[1]];
  // the outline: the points furthest out all round, joined by straight lines
  const all = parts.flatMap(({ pos }) => Array.from({ length: pos.length / 3 }, (_, i) => [pos[i * 3], pos[i * 3 + 1]])).sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const chain = (list) => { const h = []; for (const p of list) { while (h.length > 1 && cross(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, hull = [...chain(all), ...chain(all.reverse())];
  const edge = (x, y) => { let d = 9; for (let i = 0; i < hull.length; i++) { const a = hull[i], b = hull[(i + 1) % hull.length]; d = Math.min(d, cross(a, b, [x, y]) / Math.hypot(b[0] - a[0], b[1] - a[1])); } return d / half[0]; };
  for (const { set, pos, nor, uv, index } of parts) for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]], p = v.map((i) => [(uv[i * 2] + set) * wide, uv[i * 2 + 1] * E]), area = cross(p[0], p[1], p[2]);
    if (!area) continue;
    const span = (c) => [Math.max(0, Math.floor(Math.min(...p.map((q) => q[c]))) - 1), Math.min(E - 1, Math.ceil(Math.max(...p.map((q) => q[c]))) + 1)], [x0, x1] = span(0), [y0, y1] = span(1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const at = [x + 0.5, y + 0.5], w = [cross(p[1], p[2], at) / area, cross(p[2], p[0], at) / area, cross(p[0], p[1], at) / area], near = Math.min(...w), o = (y * E + x) * 5;
      // a little over its edges, where nothing else lies
      if (near < -0.001 && (near < -0.6 || !Number.isNaN(out[o]))) continue;
      const of = (a, c) => w.reduce((sum, k, i) => sum + k * a[v[i] * 3 + c], 0), px = of(pos, 0), py = of(pos, 1);
      out[o] = (px - mid[0]) / half[0]; out[o + 1] = (py - mid[1]) / half[1]; out[o + 2] = of(nor, 2); out[o + 3] = board - of(pos, 2); out[o + 4] = edge(px, py);
    }
  }
  return out;
}

/** The empty places of a picture take the colour of what lies nearest, so that nothing of them shows at a distance. */
function fill(px, empty, size = E) {
  if (size === 1) return;
  const half = size / 2, sum = new Float32Array(half * half * 3), n = new Uint8Array(half * half);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, o = (y >> 1) * half + (x >> 1); if (empty[i]) continue; n[o]++; for (let c = 0; c < 3; c++) sum[o * 3 + c] += px[i * 3 + c]; }
  for (let o = 0; o < n.length; o++) if (n[o]) for (let c = 0; c < 3; c++) sum[o * 3 + c] /= n[o];
  fill(sum, n.map((k) => (k ? 0 : 1)), half);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, o = (y >> 1) * half + (x >> 1); if (empty[i]) for (let c = 0; c < 3; c++) px[i * 3 + c] = sum[o * 3 + c]; }
}

/** Old wood, photographed: Poly Haven's kite from behind, 0.37 by 0.43 m of it, as shares of its mean colour. */
let planks;
async function grain() {
  const { sets } = await read("polyhaven_kite_shield.glb"), W = 276, H = 307, px = await sharp(sets[0].getBaseColorTexture().getImage()).extract({ left: 502, top: 369, width: W, height: H }).removeAlpha().raw().toBuffer(), mean = [0, 0, 0];
  for (let i = 0; i < px.length; i++) mean[i % 3] += px[i] / (W * H);
  const fold = (t, n) => { const u = ((t % 2) + 2) % 2; return Math.min(n - 1, Math.floor((u < 1 ? u : 2 - u) * n)); };
  return (x, y) => { const i = (fold(y / 0.43 + 0.3, H) * W + fold(x / 0.37 + 0.5, W)) * 3; return mean.map((m, c) => px[i + c] / m); };
}

/** The three pictures, painted, and half a picture wide for each set. */
async function pictures(sets, s, where, metres, middle) {
  const wide = E / sets.length, at = await (planks ??= grain()), one = async (get) => {
    const tiles = await Promise.all(sets.map((m) => sharp(get(m).getImage()).resize(wide, E, { fit: "fill", kernel: "lanczos3" }).removeAlpha().raw().toBuffer()));
    const out = Buffer.alloc(E * E * 3); tiles.forEach((t, i) => { for (let y = 0; y < E; y++) t.copy(out, (y * E + i * wide) * 3, y * wide * 3, (y + 1) * wide * 3); });
    return out;
  };
  const base = await one((m) => m.getBaseColorTexture()), orm = await one((m) => m.getMetallicRoughnessTexture()), normal = await one((m) => m.getNormalTexture()), empty = new Uint8Array(E * E), byte = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255);
  for (let n = 0; n < E * E; n++) {
    const i = n * 3, [x, y, front, behind, edge] = where.subarray(n * 5, n * 5 + 5);
    if (Number.isNaN(x)) { empty[n] = 1; continue; }
    // a set without shade of its own has none
    if (sets.length > 1) orm[i] = 255;
    const trim = sets.length > 1 && n % E >= wide, h = (y * s.high) / 2 / metres[2] + middle, bar = !!s.bar && Math.abs(x * metres[0]) < s.bar[0] * metres[2] && h > s.bar[1] && h < s.bar[2] && behind > STANDS;
    const to = s.paint([base[i] / 255, base[i + 1] / 255, base[i + 2] / 255], { x, y, edge, bar, trim, back: front < -0.25, rough: orm[i + 1] / 255, metal: orm[i + 2] / 255, grain: at(x * metres[0], y * metres[1]) });
    to.c.forEach((v, e) => { base[i + e] = byte(v); }); if (to.metal !== undefined) orm[i + 2] = byte(to.metal); if (to.rough !== undefined) orm[i + 1] = byte(to.rough);
  }
  fill(base, empty); fill(orm, empty);
  const png = (b) => sharp(b, { raw: { width: E, height: E, channels: 3 } }).png().toBuffer();
  return { base: await ktx(await png(base), E, { colour: true }), orm: await ktx(await png(orm), E / 2, {}), normal: await ktx(await png(normal), E / 2, { uastc: true }) };
}

for (const [name, s] of Object.entries(SHIELDS)) if (!only.length || only.includes(name)) await make(name, s);
