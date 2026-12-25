// Paints and packs the bodies made by figure.py for the game.
//   node figures/pack.mjs <figures.json> <name,name> <raw dir> <stage dir> <models dir> [--plain]
// Writes <file>.glb (off Low: base, normal and roughness-metal maps) and <file>_lod1.glb (Low: a light mesh, one 512 px coat).
// The coat is the sculptor's own, regraded to the painted dusk: open sky and hollows, wear on the edges, mud at the hem.
// --plain keeps PNG textures and no compression, for looking at in tools that read neither.
import { readFileSync, statSync } from "node:fs";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, resample } from "@gltf-transform/functions";
import { encodeToKTX2 } from "ktx2-encoder";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { fur, ruff } from "./fur.mjs";
import { finder, recoat, weld } from "./recoat.mjs";
import { cloud, dent, press, soil, spots } from "./wear.mjs";

const [specs, only, raw, stage, out] = process.argv.slice(2), plain = process.argv.includes("--plain");
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
// a place in the spec has Blender's axes, a place on the packed body has y up and faces +z
const turned = (s) => ({ ...s, at: [s.at[0], s.at[2], -s.at[1]], r: Array.isArray(s.r) ? [s.r[0], s.r[2], s.r[1]] : s.r }), grown = (s) => ({ ...s, ...(s.only && { only: s.only.map(turned) }), ...(s.rump !== undefined && { rump: -s.rump }), ...(s.face !== undefined && { face: -s.face }) });
const FIG = JSON.parse(readFileSync(specs, "utf8")), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055), LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i / 255));
const hex = (h) => { const n = parseInt(h.replace("#", ""), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => LIN[v]); };

for (const name of only.split(",")) for (const lod of [0, 1]) await pack(name, FIG[name], lod);

async function pack(name, spec, lod) {
  const doc = await io.read(`${stage}/${name}.glb`), root = doc.getRoot(), prim = root.listMeshes()[0].listPrimitives()[0], buffer = root.listBuffers()[0], get = (s) => prim.getAttribute(s)?.getArray();
  let pos = get("POSITION"), nor = get("NORMAL"), skin = ["JOINTS_0", "WEIGHTS_0"].map(get); const uv = get("TEXCOORD_0"), ao = get("_AO"), given = Uint32Array.from(prim.getIndices().getArray()), n = pos.length / 3;
  // what an opened mouth shows (fourlegs.py marks it off the coat) keeps every triangle, and so do the lips it is joined to
  const inside = given.filter((v, i) => uv[given[i - (i % 3)] * 2] < -0.5), all = given.filter((v, i) => uv[given[i - (i % 3)] * 2] >= -0.5), spot = (v) => [0, 1, 2].map((c) => Math.round(pos[v * 3 + c] * 2e4)).join(), lips = new Set([...inside].map(spot)), still_ = inside.length ? Uint8Array.from({ length: n }, (_, v) => (lips.has(spot(v)) ? 1 : 0)) : null;
  const coats = (await io.read(spec.rigged ? `${stage}/${name}.coat.glb` : `${raw}/${spec.src}`)).getRoot().listMaterials()[0], img = (t) => t && Buffer.from(t.getImage());
  const size = lod ? 512 : (spec.size ?? 1024), painted = await paint({ base: img(coats.getBaseColorTexture()), normal: img(coats.getNormalTexture()), metal: img(coats.getMetallicRoughnessTexture()), bare: !lod, pos, nor, uv, ao, index: all, spec, size: 1024 });

  // fewer triangles: the eye reads outline, folds and seams, in that order
  const want = (lod ? (spec.light ?? 2800) : (spec.tris ?? 10000)) - inside.length / 3, few = all.length > want * 3, at = new Float32Array(n * 5); for (let i = 0; i < n; i++) at.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 5);
  const thin = (from, pos, at, weights, how, hold) => { const cut = (h) => MeshoptSimplifier.simplifyWithAttributes(from, pos, 3, at, weights.length, weights, hold, want * 3, 1, h)[0]; const r = cut(how); return r.length < want * 1.5 && how.includes("Prune") ? cut(how.filter((h) => h !== "Prune")) : r; }; // pruning may throw a thing made of plates away whole
  let index = all, of = null, point = uv;
  if (lod && few) {
    const one = weld(pos), body = spec.strands ? comb(all, one, spec.strands) : all, places = [...new Set(one)], no = new Map(places.map((v, i) => [v, i])), only = (a) => Float32Array.from(places.flatMap((v) => [a[v * 3], a[v * 3 + 1], a[v * 3 + 2]]));
    const light = thin(body.map((v) => no.get(one[v])), only(pos), only(nor), [0.3, 0.3, 0.3], ["Prune"], still_ && Uint8Array.from(places, (v) => still_[v])).map((i) => places[i]), r = recoat({ index: light, pos, full: all, uv, coats: [painted.coat, painted.glow].filter(Boolean), T: 1024, S: size });
    ({ of, uv: point, index } = r); [painted.coat, painted.glow] = r.coats; painted.held = r.held; painted.wide = size; for (const c of r.coats) bleed(c, size, r.held);
  } else if (few) {
    const fewer = (how) => thin(all, new Float32Array(pos), at, [0.5, 0.5, 0.5, 1, 1], how, still_);
    index = fewer(["Prune"]); if (index.length > want * 3.15) index = fewer(["Prune", "Permissive"]);
    const patch = []; index = Uint32Array.from(index); athome(index, all, pos, uv, patch, n);
    if (patch.length) { of = [...Array(n).keys(), ...patch.map((q) => q[0])]; point = Float32Array.from([...uv, ...patch.flatMap((q) => [uv[q[1] * 2], uv[q[1] * 2 + 1]])]); }
  }
  index = Uint32Array.from(index);
  if (spec.tufts) {
    const body = Uint32Array.from(of ?? pos.keys().filter((v) => v % 3 === 0).map((v) => v / 3)), worn = (a) => Float32Array.from({ length: body.length * 3 }, (_, i) => a[body[(i / 3) | 0] * 3 + (i % 3)]), at = worn(pos);
    const r = ruff({ pos: at, nor: worn(nor), uv: point, index, near: finder(at, index), few: lod ? 0.35 : 1 }, spec.tufts.map(turned), grown(spec.fur)), more = (a, b) => { const t = new a.constructor(a.length + b.length); t.set(a); t.set(b, a.length); return t; };
    index = more(index, r.index.map((v) => v + body.length)); of = [...body, ...r.from.map((_, i) => n + i)]; point = more(Float32Array.from(point), r.uv);
    pos = more(pos, r.pos); nor = more(nor, r.nor); skin = skin.map((a) => more(a, r.from.flatMap((v) => Array.from(a.subarray(body[v] * 4, body[v] * 4 + 4)))));
  }
  if (inside.length) {
    const S = painted.wide ?? 1024, w = S >> 7, [x, y] = room(painted.held, S, w * 3, w), from = (of ??= Array.from({ length: n }, (_, v) => v)).length; painted.mouth = { x, y, w, S };
    for (const [i, c] of ["#260c0b", "#7d322d", "#c9bb98"].entries()) for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) { const k = (y + b) * S + x + i * w + a; painted.held[k] = 1; hex(spec.mouth?.paint?.[i] ?? c).forEach((v, d) => { painted.coat[k * 3 + d] = Math.round(255 * srgb(v)); }); }
    index = Uint32Array.from([...index, ...inside.map((_, i) => from + i)]); of = [...of, ...inside]; point = Float32Array.from([...point, ...[...inside].flatMap((v) => [(x + (Math.round(-uv[v * 2]) - 0.5) * w) / S, (y + w / 2) / S])]);
  }
  const N = of?.length ?? n;
  const [remap, used] = MeshoptEncoder.reorderMesh(index, true, true), acc = (a, type, norm = false) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(a).setNormalized(norm);
  const pick = (a, k, T) => { const r = new T(used * k); for (let v = 0; v < N; v++) if (remap[v] !== undefined && remap[v] !== 0xffffffff) for (let c = 0; c < k; c++) r[remap[v] * k + c] = a[(a === point || !of ? v : of[v]) * k + c]; return r; };
  const shine = !lod && coats.getMetallicRoughnessTexture(), mat = doc.createMaterial(name).setDoubleSided(spec.doubleSided ?? coats.getDoubleSided()).setMetallicFactor(shine ? 1 : 0).setRoughnessFactor(shine ? 1 : 0.9), fresh = doc.createPrimitive().setMaterial(mat).setIndices(acc(used < 65536 ? Uint16Array.from(index) : index, "SCALAR"));
  fresh.setAttribute("POSITION", acc(pick(pos, 3, Float32Array), "VEC3")).setAttribute("NORMAL", acc(pick(nor, 3, Float32Array), "VEC3")).setAttribute("TEXCOORD_0", acc(pick(point, 2, Float32Array), "VEC2"));
  if (skin[0]) fresh.setAttribute("JOINTS_0", acc(pick(skin[0], 4, Uint8Array), "VEC4")).setAttribute("WEIGHTS_0", acc(pick(skin[1], 4, Float32Array), "VEC4"));
  const mesh = root.listMeshes()[0]; for (const p of mesh.listPrimitives()) { mesh.removePrimitive(p); p.dispose(); } mesh.addPrimitive(fresh);

  const even = async (b, s) => { const r = await sharp(b).resize(s, s, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer(); bleed(r, s, await mask(painted.held, 1024, s)); return sharp(r, { raw: { width: s, height: s, channels: 3 } }).png().toBuffer(); };
  const png = (b, s) => { const S = painted.wide ?? 1024; return sharp(Buffer.from(b), { raw: { width: S, height: S, channels: 3 } }).resize(s, s, { kernel: "lanczos3" }).png().toBuffer(); }, put = async (label, buf, uastc = false) => { const t = doc.createTexture(`${name}_${label}`); return plain ? t.setMimeType("image/png").setImage(new Uint8Array(buf)) : t.setMimeType("image/ktx2").setImage(await ktx(buf, uastc, label === "base" || label === "glow")); };
  mat.setBaseColorTexture(await put("base", await png(painted.coat, size)));
  if (!lod) {
    if (coats.getNormalTexture()) mat.setNormalTexture(await put("normal", await even(await wet(await dented(img(coats.getNormalTexture()), painted, spec.grade?.dents), painted.mouth, 1024, [128, 128, 255]), spec.normalSize ?? 1024), !!spec.uastc)).setNormalScale(spec.relief ?? 1);
    if (shine) mat.setMetallicRoughnessTexture(await put("orm", await polish(await even(await wet(img(shine), painted.mouth, 1024, [255, 110, 0]), 512), spec, 512, painted.aged)));
  }
  if (painted.glow) mat.setEmissiveTexture(await put("glow", await png(painted.glow, lod ? 128 : 256))).setEmissiveFactor([1, 1, 1]);
  if (!plain) doc.createExtension(KHRTextureBasisu).setRequired(true);
  // the maker's own line in the file stays in it, and says that this is no longer the file they made
  const whole = readFileSync(`${raw}/${spec.src}`), owed = JSON.parse(whole.subarray(20, 20 + whole.readUInt32LE(12)).toString("utf8")).asset.copyright;
  if (owed) root.getAsset().copyright = `${owed.replace(/\.$/, "")}. Changed for Veyrmarch: simplified, recoloured, re-weighted.`;
  still(root);
  await doc.transform(resample(), dedup(), prune({ keepLeaves: true }), ...(plain ? [] : [meshopt({ encoder: MeshoptEncoder, level: "medium" })]));
  if (!plain) doc.getRoot().listExtensionsUsed().find((e) => e.extensionName === "KHR_mesh_quantization")?.setRequired(false);
  const file = `${out}/${spec.file ?? name}${lod ? "_lod1" : ""}.glb`; await io.write(file, doc);
  console.log(file, index.length / 3, "triangles", used, "vertices", statSync(file).size >> 10, "kB", root.listTextures().map((t) => `${t.getName().split("_").pop()} ${t.getImage().byteLength >> 10}`).join(" "));
}

/** Hundreds of strands of hair would eat the light body's triangles: only this share of its small loose parts stays, every so many. */
function comb(all, one, share) {
  const up = Uint32Array.from({ length: one.length }, (_, i) => i), top = (v) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; }, size = new Map(), stays = new Map();
  for (let t = 0; t < all.length; t += 3) { const a = top(one[all[t]]); up[top(one[all[t + 1]])] = a; up[top(one[all[t + 2]])] = a; }
  for (let t = 0; t < all.length; t += 3) { const a = top(one[all[t]]); size.set(a, (size.get(a) ?? 0) + 1); }
  let sum = 0; for (const [a, n] of size) { if (n > 40) { stays.set(a, true); continue; } sum += share; stays.set(a, sum >= 1); if (sum >= 1) sum--; }
  const body = []; for (let t = 0; t < all.length; t += 3) if (stays.get(top(one[all[t]]))) body.push(all[t], all[t + 1], all[t + 2]);
  return Uint32Array.from(body);
}

/** Tracks that hold a bone where it rests say nothing: without them a file is a third smaller. */
function still(root) {
  for (const clip of root.listAnimations()) for (const ch of clip.listChannels()) {
    const node = ch.getTargetNode(), path = ch.getTargetPath(), rest = path === "scale" ? node.getScale() : path === "translation" ? node.getTranslation() : node.getRotation(), out = ch.getSampler().getOutput().getArray();
    if (!out.every((v, i) => Math.abs(v - rest[i % rest.length]) < 3e-4)) continue;
    const s = ch.getSampler(); clip.removeChannel(ch).removeSampler(s); ch.dispose(); s.dispose();
  }
}

/** The coat at `size`: AO and height carried from the body into its texture, then grade, wear, hollows and mud. */
async function paint({ base, normal, metal, bare, pos, nor, uv, ao, index, spec, size: S }) {
  const rgb = await sharp(base).resize(S, S, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer(), N = normal && (await sharp(normal).resize(S, S).removeAlpha().raw().toBuffer()), M = metal && (await sharp(metal).resize(S, S).removeAlpha().raw().toBuffer());
  const open = new Float32Array(S * S).fill(-1), high = new Float32Array(S * S), at = new Float32Array(S * S * 3).fill(NaN), out = Buffer.alloc(S * S * 3), light = new Float32Array(S * S * 3), glow = spec.glow ? Buffer.alloc(S * S * 3) : null, hair = spec.fur && fur(grown(spec.fur)), pelt = spec.fur?.only?.map(turned), way = hair && new Float32Array(S * S * 3), fluff = hair && new Float32Array(S * S).fill(NaN);
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]], x = v.map((i) => uv[i * 2] * S - 0.5), y = v.map((i) => uv[i * 2 + 1] * S - 0.5), d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]); if (Math.abs(d) < 1e-9) continue;
    for (let j = Math.max(0, Math.floor(Math.min(...y)) - 1); j <= Math.min(S - 1, Math.ceil(Math.max(...y)) + 1); j++) for (let i = Math.max(0, Math.floor(Math.min(...x)) - 1); i <= Math.min(S - 1, Math.ceil(Math.max(...x)) + 1); i++) {
      const a = ((y[1] - y[2]) * (i - x[2]) + (x[2] - x[1]) * (j - y[2])) / d, b = ((y[2] - y[0]) * (i - x[2]) + (x[0] - x[2]) * (j - y[2])) / d, c = 1 - a - b, k = j * S + i, inside = a >= 0 && b >= 0 && c >= 0; if (!inside && (Math.min(a, b, c) < -0.6 || open[k] >= 0)) continue;
      const w = [a, b, c].map((q) => clamp(q)), sum = w[0] + w[1] + w[2]; open[k] = (w[0] * ao[v[0]] + w[1] * ao[v[1]] + w[2] * ao[v[2]]) / sum; for (let q = 0; q < 3; q++) at[k * 3 + q] = (w[0] * pos[v[0] * 3 + q] + w[1] * pos[v[1] * 3 + q] + w[2] * pos[v[2] * 3 + q]) / sum; high[k] = at[k * 3 + 1]; if (way) for (let q = 0; q < 3; q++) way[k * 3 + q] = w[0] * nor[v[0] * 3 + q] + w[1] * nor[v[1] * 3 + q] + w[2] * nor[v[2] * 3 + q];
    }
  }
  // the relief's own hollows and edges, from how its slopes open and close, at two widths
  const curve = new Float32Array(S * S);
  if (N) for (const r of [1, 4]) for (let j = r; j < S - r; j++) for (let i = r; i < S - r; i++) { const k = j * S + i, dx = N[(k + r) * 3] - N[(k - r) * 3], dy = N[(k + r * S) * 3 + 1] - N[(k - r * S) * 3 + 1]; curve[k] += (dx + dy) / 255 / (r === 1 ? 1.6 : 2.4); }
  const g = { sat: 0.86, gain: 1, contrast: 1.06, wear: 0.5, hollow: 0.75, mud: 0.55, mudTop: 0.42, shade: "#3a3050", tint: "#ffffff", ...spec.grade }, shade = hex(g.shade).map((v) => v * 6), tint = hex(g.tint), mud = hex(g.mudColour ?? "#3b2c1e"), dyes = (spec.dye ?? []).map((d) => ({ ...d, to: hex(d.to), near: d.near && { at: [d.near.at[0], d.near.at[2], -d.near.at[1]], r: [d.near.r[0], d.near.r[2], d.near.r[1]] } }));
  // the lamps of the sculptor's studio are painted on his plate: `plain` takes them off, towards the metal's middle tone.
  // On Low they stay, and most of the rust stays off: nothing is mirrored there, and only painted light tells plate from clay
  if (!bare) { g.plain = 0; g.patina = (g.patina ?? 0) * 0.3; }
  const plate = (k) => (M && open[k] >= 0 ? step(0.3, 0.7, M[k * 3 + 2] / 255) : 0), grey = (k) => 0.2126 * LIN[rgb[k * 3]] + 0.7152 * LIN[rgb[k * 3 + 1]] + 0.0722 * LIN[rgb[k * 3 + 2]], tones = []; if (g.plain) for (let k = 0; k < S * S; k += 3) if (plate(k) > 0.5) tones.push(grey(k));
  const steel = tones.sort((a, b) => a - b)[tones.length >> 1], rust = hex(g.rust ?? "#3a2418"), paintOn = spots((spec.spots ?? []).map((s) => ({ ...turned(s), colour: hex(s.colour) }))), aged = g.patina ? new Float32Array(S * S) : null;
  // the sculptor's coat keeps its markings and takes the colours of a beast that lives outdoors: a dark back, a pale belly
  const hues = spec.fur?.back && Object.fromEntries(["back", "flank", "belly"].map((s) => [s, hex(spec.fur[s])])), greys = []; if (hues) for (let k = 0; k < S * S; k += 7) if (open[k] >= 0) greys.push(grey(k) * g.gain); const fair = greys.sort((a, b) => a - b)[greys.length >> 1];
  for (let k = 0; k < S * S; k++) {
    let c = [LIN[rgb[k * 3]], LIN[rgb[k * 3 + 1]], LIN[rgb[k * 3 + 2]]]; const [h, s, v] = hsv(rgb[k * 3], rgb[k * 3 + 1], rgb[k * 3 + 2]);
    if (glow) { const q = spec.glow, m = step(q.hue[0] - 12, q.hue[0], h) * (1 - step(q.hue[1], q.hue[1] + 12, h)) * step(q.sat ?? 0.35, (q.sat ?? 0.35) + 0.15, s) * step(q.value ?? 0.55, (q.value ?? 0.55) + 0.2, v), e = hex(q.colour); for (let i = 0; i < 3; i++) glow[k * 3 + i] = Math.round(255 * srgb(clamp(e[i] * m * (q.gain ?? 1)))); if (m > 0) c = c.map((x, i) => mix(x, e[i] * 0.35, m)); }
    let l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const there = (d) => (d.near ? 1 - step(0.8, 1, Math.hypot(...[0, 1, 2].map((i) => (at[k * 3 + i] - d.near.at[i]) / d.near.r[i]))) || 0 : 1); // a dye may keep to one place: hair and beard, not the fur beside them
    for (const d of dyes) { const m = there(d) * step(d.hue[0] - 8, d.hue[0], d.hue[0] < 0 && h > 180 ? h - 360 : h) * (1 - step(d.hue[1], d.hue[1] + 8, d.hue[0] < 0 && h > 180 ? h - 360 : h)) * step((d.sat ?? 0.25) - 0.08, d.sat ?? 0.25, s) * (1 - step(d.below ?? 2, (d.below ?? 2) + 0.05, v)) * step((d.above ?? -1) - 0.05, d.above ?? -1, v) * step((d.from ?? -9) - 0.015, (d.from ?? -9) + 0.015, high[k]) * (1 - step((d.up ?? 9) - 0.015, (d.up ?? 9) + 0.015, high[k])); if (m > 0) { const base = 0.2126 * d.to[0] + 0.7152 * d.to[1] + 0.0722 * d.to[2]; c = c.map((x, i) => mix(x, (d.to[i] * mix(base, l * (d.raise ?? 1), d.keep ?? 0.6)) / base, m)); } }
    l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; const mid = 0.12, m = plate(k), p = [at[k * 3], at[k * 3 + 1], at[k * 3 + 2]];
    if (steel && m) { const even = (steel / Math.max(l, 1e-3)) ** (g.plain * m); c = c.map((x) => x * even); l *= even; }
    c = c.map((x, i) => Math.max(0, mix(l, x, g.sat)) * g.gain * tint[i]); l = Math.max(1e-4, l * g.gain); const con = (l / mid) ** (g.contrast - 1); c = c.map((x) => x * con);
    const sky = open[k] < 0 ? 1 : step(0.12, 0.78, open[k]), q = clamp(curve[k], -1, 1), pit = clamp(1 - g.hollow * (1 - sky)) * (q < 0 ? 1 + q * 0.55 : 1), rub = q > 0 ? q * g.wear * sky : 0;
    c = c.map((x, i) => mix(x * mix(shade[i], 1, 0.45), x, pit) * mix(0.55, 1, pit) + rub * (0.16 + x * 0.6));
    if (aged && m) { aged[k] = m * soil(p, sky, g.patina); const tone = mix(1, 0.6 + 0.8 * cloud(...p, 0.045), g.patina * m); c = c.map((x, i) => mix(x * tone, rust[i] * (0.5 + cloud(...p, 0.02)), aged[k])); }
    if (hair && open[k] >= 0) {
      const n = [way[k * 3], way[k * 3 + 1], way[k * 3 + 2]], long = Math.hypot(...n) || 1, f = hair(p, n.map((x) => x / long)), up = n[1] / long, here = pelt ? Math.max(...pelt.map((s) => 1 - step(0.8, 1, Math.hypot(...p.map((v, i) => (v - s.at[i]) / (Array.isArray(s.r) ? s.r[i] : s.r)))))) : 1;
      if (hues) { const light = ((0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / fair) ** (spec.fur.keep ?? 0.8), to = hues.flank.map((x, i) => (up > 0 ? mix(x, hues.back[i], step(0.1, 0.85, up)) : mix(x, hues.belly[i], step(0, -0.7, up))) * light); c = c.map((x, i) => mix(x, to[i], (spec.fur.share ?? 0.75) * here)); }
      c = c.map((x) => x * mix(1, f.shade, here)); fluff[k] = f.high * here;
    }
    if (open[k] >= 0) c = paintOn(p, c);
    if (g.mud && open[k] >= 0) { const m = g.mud * (1 - step(0.02, g.mudTop, high[k] + (noise(k % S, (k / S) | 0) - 0.5) * 0.22)); c = c.map((x, i) => mix(x, mud[i] * (0.7 + 0.6 * clamp(l * 3)), m)); }
    if (M && !bare) c = c.map((x) => x * (1 - (spec.dull ?? 0.45) * (M[k * 3 + 2] / 255)));  // bare metal mirrors a dark world: without its map it would shine like chalk
    light.set(c, k * 3);
  }
  lift(light, open, M, bare, spec.aim);
  for (let k = 0; k < S * S * 3; k++) out[k] = Math.round(255 * srgb(clamp(light[k])));
  const held = Uint8Array.from(open, (x) => (x < 0 ? 0 : 1)); bleed(out, S, held); if (glow) bleed(glow, S, held);
  return { coat: out, glow, held, aged, at, fluff, plate: Float32Array.from({ length: S * S }, (_, k) => plate(k)) };
}
/**
 * Sculptors paint for a white studio. In the shade of a real day a coat much darker than charred wood is a black hole, and
 * metal darker than old rust is one everywhere: it has no colour but what it mirrors. A coat whose middle tone lies under
 * the floor is raised to it, its highlights less than its folds. `aim` in the spec sets other floors (`clothLow` for the
 * light body alone).
 */
function lift(light, open, M, bare, aim) {
  const floor = { cloth: 0.075, metal: bare ? 0.2 : 0.09, ...aim }; if (!bare && aim?.clothLow) floor.cloth = aim.clothLow; const lum = (k) => 0.2126 * light[k * 3] + 0.7152 * light[k * 3 + 1] + 0.0722 * light[k * 3 + 2], tones = { cloth: [], metal: [] };
  for (let k = 0; k < open.length; k += 3) if (open[k] >= 0) tones[M && M[k * 3 + 2] > 127 ? "metal" : "cloth"].push(lum(k));
  const gain = {}; for (const g of ["cloth", "metal"]) { const a = tones[g].sort((x, y) => x - y), mid = a.length > 200 ? a[a.length >> 1] : floor[g]; gain[g] = Math.max(1, floor[g] / Math.max(mid, 1e-3)); }
  if (gain.cloth === 1 && gain.metal === 1) return;
  for (let k = 0; k < open.length; k++) { const m = M ? step(0.3, 0.7, M[k * 3 + 2] / 255) : 0, g = mix(gain.cloth, gain.metal, m), top = 1 + lum(k) * (g - 1) / 0.5; for (let i = 0; i < 3; i++) light[k * 3 + i] *= g / top; }
}
/** Between the islands of a coat lies whatever the sculptor's tool left there. Small mips and thinned meshes reach into it, so it takes the colour next to it. */
function bleed(px, S, held) {
  const levels = [{ S, c: Float32Array.from(px), w: Float32Array.from(held) }];
  while (levels.at(-1).S > 1) {
    const a = levels.at(-1), H = a.S >> 1, c = new Float32Array(H * H * 3), w = new Float32Array(H * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) { const k = y * H + x; for (const q of [0, 1, a.S, a.S + 1]) { const u = 2 * y * a.S + 2 * x + q; if (!a.w[u]) continue; w[k] += a.w[u]; for (let i = 0; i < 3; i++) c[k * 3 + i] += a.c[u * 3 + i] * a.w[u]; } if (w[k]) { for (let i = 0; i < 3; i++) c[k * 3 + i] /= w[k]; w[k] = Math.min(1, w[k]); } }
    levels.push({ S: H, c, w });
  }
  for (let l = levels.length - 2; l >= 0; l--) { const a = levels[l], b = levels[l + 1]; for (let y = 0; y < a.S; y++) for (let x = 0; x < a.S; x++) { const k = y * a.S + x, u = (y >> 1) * b.S + (x >> 1); if (!a.w[k]) for (let i = 0; i < 3; i++) a.c[k * 3 + i] = b.c[u * 3 + i]; } }
  for (let i = 0; i < px.length; i++) px[i] = Math.round(levels[0].c[i]);
}
async function mask(held, S, s) { const r = await sharp(Buffer.from(held.map((v) => v * 255)), { raw: { width: S, height: S, channels: 1 } }).resize(s, s, { kernel: "nearest" }).toColourspace("b-w").raw().toBuffer(); return Uint8Array.from(r, (v) => (v > 127 ? 1 : 0)); }

/** Thinning joins corners of different islands of the coat. Each such triangle goes back to one island: to the corner's twin there, or to the nearest point of it. */
function athome(index, all, pos, uv, patch, n) {
  const up = Uint32Array.from({ length: n }, (_, i) => i), top = (v) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
  for (let t = 0; t < all.length; t += 3) { const a = top(all[t]); up[top(all[t + 1])] = a; up[top(all[t + 2])] = a; }
  const isle = Uint32Array.from({ length: n }, (_, i) => top(i)), folk = new Map(), key = (v) => [0, 1, 2].map((c) => Math.round(pos[v * 3 + c] * 2e4)).join(), twins = new Map(), there = new Set(all);
  for (const v of there) { (folk.get(isle[v]) ?? folk.set(isle[v], []).get(isle[v])).push(v); const k = key(v); (twins.get(k) ?? twins.set(k, []).get(k)).push(v); }
  const far = (a, b) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
  const home = (v, i) => { if (isle[v] === i) return [v, 0]; const twin = twins.get(key(v))?.find((q) => isle[q] === i); if (twin !== undefined) return [twin, 0]; let best = v, d = Infinity; for (const q of folk.get(i)) { const e = far(v, q); if (e < d) { d = e; best = q; } } return [best, d]; };
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]], isles = new Set(v.map((q) => isle[q])); if (isles.size === 1) continue;
    const best = [...isles].map((i) => { const to = v.map((q) => home(q, i)); return { to, cost: to.reduce((s, q) => s + q[1], 0) }; }).sort((a, b) => a.cost - b.cost)[0];
    v.forEach((q, c) => { const [to, d] = best.to[c]; if (to === q) return; if (d === 0) index[t + c] = to; else { patch.push([q, to]); index[t + c] = n + patch.length - 1; } });
  }
}
function hsv(r, g, b) { const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; let h = 0; if (d) h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, M ? d / M : 0, M / 255]; }
function noise(x, y) { let v = 0, a = 0.5; for (const f of [1 / 90, 1 / 34, 1 / 13]) { const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y), u = X - i, w = Y - j, s = u * u * (3 - 2 * u), t = w * w * (3 - 2 * w), H = (p, q) => { const z = Math.sin(p * 127.1 + q * 311.7) * 43758.5453; return z - Math.floor(z); }; v += a * mix(mix(H(i, j), H(i + 1, j), s), mix(H(i, j + 1), H(i + 1, j + 1), s), t); a /= 2; } return v / 0.875; }

/** A place on the coat that no triangle uses, `w` x `h` pixels with a rim. */
function room(held, S, w, h) {
  for (let y = 2; y < S - h - 2; y += 2) for (let x = 2; x < S - w - 2; x += 2) { let free = true; for (let b = -2; free && b < h + 2; b++) for (let a = -2; a < w + 2; a++) if (held[(y + b) * S + x + a]) { free = false; break; } if (free) return [x, y]; }
  throw Error("no room on the coat for the mouth");
}
/** What the mouth's own pixels hold on the other maps: no relief, and the shine of something wet. */
async function wet(map, mouth, S, px) {
  if (!mouth) return map; const d = await sharp(map).resize(S, S).removeAlpha().raw().toBuffer(); for (let b = 0; b < mouth.w; b++) for (let a = 0; a < mouth.w * 3; a++) px.forEach((v, c) => { d[((mouth.y + b) * S + mouth.x + a) * 3 + c] = v; });
  return sharp(d, { raw: { width: S, height: S, channels: 3 } }).png().toBuffer();
}

/** Roughness and metal: old iron is duller than the sculptor's, and cloth has no sheen. */
async function polish(buf, spec, S, aged) {
  const { data } = await sharp(buf).resize(S, S).removeAlpha().raw().toBuffer({ resolveWithObject: true }), g = { rough: 0.14, metal: 0.8, ...spec.finish };
  for (let k = 0; k < data.length; k += 3) { data[k] = 255; data[k + 1] = Math.round(255 * clamp(mix(data[k + 1] / 255, 1, g.rough), 0.28, 1)); data[k + 2] = Math.round(data[k + 2] * g.metal); if (!aged) continue; const q = k / 3, old = aged[(((q / S) | 0) * 2) * S * 2 + (q % S) * 2]; data[k + 1] = Math.round(mix(data[k + 1], 225, old)); data[k + 2] = Math.round(data[k + 2] * (1 - 0.8 * old)); }
  return sharp(data, { raw: { width: S, height: S, channels: 3 } }).png().toBuffer();
}
/** The sculptor's relief with what the coat got since: hammer marks in its plate, locks in its fur. */
async function dented(normal, { at, plate, fluff, held }, deep) {
  if (!deep && !fluff) return normal; const S = 1024, map = sharp(normal).resize(S, S).removeAlpha(), N = await (fluff ? map.blur(4) : map).raw().toBuffer(); if (deep) dent(N, S, at, plate, deep); if (fluff) press(N, S, at, fluff, held); return sharp(N, { raw: { width: S, height: S, channels: 3 } }).png().toBuffer();
}
async function ktx(png, uastc, colour) {
  const decoded = async (b) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
  return encodeToKTX2(new Uint8Array(png), uastc ? { isUASTC: true, generateMipmap: true, needSupercompression: true, uastcLDRQualityLevel: 2, enableRDO: true, rdoQualityLevel: 1.5, isPerceptual: colour, isSetKTX2SRGBTransferFunc: colour, imageDecoder: decoded } : { isUASTC: false, generateMipmap: true, qualityLevel: 230, compressionLevel: 2, isPerceptual: colour, isSetKTX2SRGBTransferFunc: colour, imageDecoder: decoded });
}
