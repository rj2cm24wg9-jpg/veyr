// Game-ready packing for the character pipeline.
//   node characters/pack.mjs <in.glb> <out stem> --kind person|armour [--level 0|1|2] [--pictures <folder>]
// Writes <stem>.glb (full detail) and <stem>_lod1.glb (the light version for the Low tier and for people further off).
// Level 2 writes <stem>_x.glb for the Godot game (native-godot/tools/heroes): every triangle there is, and no pictures; those
// go to <folder> as they are, for the engine to compress.
// Positions sit on a fixed 1/12288 m grid (0.08 mm, reaching 2.66 m: a plumed helm on the tallest person needs 2.2), so a
// garment, its morph for one person and that person's body can be added up as whole numbers without unpacking.
// One morph target per person, KTX2 textures, meshopt.
import { statSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "@gltf-transform/extensions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { ktx } from "./ktx.mjs";

const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const [src, stem] = process.argv.slice(2), kind = arg("kind", "armour");
export const UNIT = 1 / 12288;
// triangles per group of sections that are always shown together: full detail, light version
const BUDGET = {
  person: [[[0, 1, 5], 4300, 1500], [[2, 3], 1700, 640], [[4], 260, 96], [[10, 11, 12, 13], 2500, 1050], [[30, 31, 32], 800, 380], [[40, 41], 1300, 560], [[50], 3300, 1400], [[51], 1600, 700], [[52], 120, 60], [[53], 110, 40]],
  armour: [[[0], 1900, 760], [[10, 11, 12], 4800, 1900], [[20, 21], 2500, 900], [[30, 31], 2600, 1050], [[40, 41], 1100, 440]],
}[kind];
// texture edge per map: full detail, light version (0 = left out)
const SIZE = { person: { base: [2048, 512], normal: [1024, 0], orm: [512, 256], hair: [1024, 512] }, armour: { base: [1024, 512], normal: [1024, 0], orm: [512, 256] } }[kind];
/** what the mean of a hair region is brought to, linear: the game multiplies it by the chosen hair colour over this */
const HAIR_GREY = 0.22;
/** hair and beard share what the two may cost: a bare chin leaves more for a braid */
const POOL = [50, 51];

await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
for (const level of arg("level") ? [Number(arg("level"))] : [0, 1]) await pack(level === 1 ? 1 : 0, stem + ["", "_lod1", "_x"][level] + ".glb", level === 2);

async function pack(level, dst, whole) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  const doc = await io.read(src), root = doc.getRoot(), buffer = root.listBuffers()[0];
  let hairUv = null, drawn = 0;
  for (const node of root.listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const prim = mesh.listPrimitives()[0], sem = prim.listSemantics(), get = (s) => prim.getAttribute(s).getArray();
    const pos = get("POSITION"), nor = get("NORMAL"), uv = get("TEXCOORD_0"), sec = get("_SECTION"), n = pos.length / 3; let index = Uint32Array.from(prim.getIndices().getArray());
    if (mesh.getName() === "hair") hairUv = { uv: uv.slice(), sec: sec.slice(), index };
    const at = new Float32Array(n * 5); for (let i = 0; i < n; i++) at.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 5);
    if (mesh.getName() === "body") tuck(pos, nor, sec, index, (name) => joint(root, name), level, whole);
    if (kind === "armour") index = shorn(pos, index);
    // the light helm's few triangles would cut across the round of the skull
    if (kind === "armour" && level) for (let i = 0; i < n; i++) if (Math.round(sec[i]) === 0) for (let c = 0; c < 3; c++) pos[i * 3 + c] += nor[i * 3 + c] * 0.005;
    lit(pos, nor, index);
    const kept = [], group = (secs) => { const ix = []; for (let t = 0; t < index.length; t += 3) if (secs.includes(Math.round(sec[index[t]]))) ix.push(index[t], index[t + 1], index[t + 2]); return Uint32Array.from(ix); };
    const spare = (s) => { const b = BUDGET.find(([l]) => l[0] === s); return b ? Math.max(0, b[1 + level] - group(b[0]).length / 3) : 0; };
    for (const [secs, ...want] of BUDGET) {
      let ix = group(secs); const layers = level && secs[0] === 51 ? sheets(ix) : null;
      if (layers) {
        // half a millimetre and more off a face that is itself only roughly the person's
        for (const v of new Set(layers.flat())) for (let c = 0; c < 3; c++) pos[v * 3 + c] += nor[v * 3 + c] * 0.0015;
        for (const v of layers.flat()) kept.push(v);
        continue;
      }
      const strands = secs[0] >= 50, w = whole ? Infinity : want[level] + (POOL.includes(secs[0]) ? POOL.reduce((a, s) => a + (s === secs[0] ? 0 : spare(s)), 0) : 0);
      if (ix.length > w * 3) {
        // a suit's texture lies in many small islands: where their seams have to stay, plates give way instead, by up to 3 cm. So edges may close across them, where the picture suffers least
        const free = () => MeshoptSimplifier.simplifyWithAttributes(group(secs), pos, 3, at, 5, [0.5, 0.5, 0.5, 2.4, 2.4], null, w * 3, 1, ["Permissive"])[0];
        if (kind === "armour") ix = free();
        else {
          const [r] = MeshoptSimplifier.simplifyWithAttributes(ix, pos, 3, at, 5, [0.5, 0.5, 0.5, 1.2, 1.2], null, w * 3, 1, level || strands ? [] : ["LockBorder"]);
          ix = r.length > w * 3.06 ? MeshoptSimplifier.simplifyWithAttributes(r, pos, 3, at, 5, [0.2, 0.2, 0.2, 0.5, 0.5], null, w * 3, 1, [])[0] : r;
          if (ix.length > w * 3.06 && !strands) ix = free();
        }
      }
      for (const v of ix) kept.push(v);
    }
    // hair is drawn from both sides, and which one is seen is told by the winding: a sheet wound against its own normals is lit as from behind
    if (mesh.getName() === "hair") for (let t = 0; t < kept.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => kept[t + k]), d = (x, y, k) => pos[y * 3 + k] - pos[x * 3 + k], m = [0, 1, 2].map((k) => nor[a * 3 + k] + nor[b * 3 + k] + nor[c * 3 + k]);
      if ((d(a, b, 1) * d(a, c, 2) - d(a, b, 2) * d(a, c, 1)) * m[0] + (d(a, b, 2) * d(a, c, 0) - d(a, b, 0) * d(a, c, 2)) * m[1] + (d(a, b, 0) * d(a, c, 1) - d(a, b, 1) * d(a, c, 0)) * m[2] < 0) { kept[t + 1] = c; kept[t + 2] = b; }
    }
    const { faces, extra } = kind === "armour" ? homed(kept, index, pos, uv) : { faces: kept, extra: [] };
    // one compact vertex buffer in drawing order
    const order = Uint32Array.from(faces), [remap, used] = MeshoptEncoder.reorderMesh(order, true, true);
    const pick = (a, k, T, f = (x) => x) => { const r = new T(used * k); remap.forEach((to, v) => { if (to !== 0xffffffff) for (let c = 0; c < k; c++) r[to * k + c] = f(v < n ? a[v * k + c] : a === uv ? extra[v - n].uv[c] : a[extra[v - n].of * k + c]); }); return r; };
    const q = (x) => { const v = Math.round(x / UNIT); if (Math.abs(v) > 32767) throw new Error(`${x} m does not fit the grid`); return v; }, acc = (a, type, norm = false) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(a).setNormalized(norm);
    const next = { POSITION: acc(pick(pos, 3, Int16Array, q), "VEC3"), NORMAL: acc(whole ? pick(nor, 3, Int16Array, (x) => Math.round(x * 32767)) : pick(nor, 3, Int8Array, (x) => Math.round(x * 127)), "VEC3", true), TEXCOORD_0: acc(pick(uv, 2, Uint16Array, (x) => Math.round(Math.max(0, Math.min(1, x)) * 65535)), "VEC2", true),
      JOINTS_0: acc(pick(get("JOINTS_0"), 4, Uint8Array), "VEC4"), WEIGHTS_0: acc(weights(pick(get("WEIGHTS_0"), 4, Float32Array)), "VEC4", true), _SECTION: acc(pick(sec, 1, Uint8Array, Math.round), "SCALAR") };
    const names = mesh.getExtras().targetNames ?? [], fresh = doc.createPrimitive().setMaterial(prim.getMaterial()).setIndices(acc(used < 65536 ? Uint16Array.from(order) : order, "SCALAR"));
    for (const [k, v] of Object.entries(next)) fresh.setAttribute(k, v);
    prim.listTargets().forEach((t, i) => fresh.addTarget(doc.createPrimitiveTarget(names[i]).setAttribute("POSITION", acc(pick(t.getAttribute("POSITION").getArray(), 3, Int16Array, q), "VEC3"))));
    const extras = node.getExtras(), name = mesh.getName(), made = doc.createMesh(name).addPrimitive(fresh).setExtras(names.length ? { targetNames: names } : {});
    for (const s of sem) prim.getAttribute(s)?.dispose(); for (const t of prim.listTargets()) t.getAttribute("POSITION")?.dispose(); mesh.dispose();
    node.setMesh(made).setName(name).setExtras(extras); if (!node.getSkin()) node.setScale([UNIT, UNIT, UNIT]);
    drawn += order.length / 3; console.log(`  ${name}: ${index.length / 3} → ${order.length / 3} triangles, ${used} vertices, ${names.length} people${extra.length ? `, ${extra.length} corners brought home` : ""}`);
  }
  // a skinned mesh ignores its node's scale, so the grid unit goes into the inverse bind matrices
  for (const skin of root.listSkins()) { const a = skin.getInverseBindMatrices(), m = a.getArray().slice(); for (let i = 0; i < m.length; i += 16) for (let c = 0; c < 12; c++) m[i + c] *= UNIT; a.setArray(m); }

  if (!whole) doc.createExtension(KHRTextureBasisu).setRequired(true);
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  for (const t of root.listTextures()) {
    const what = t.getName().split("_").pop(), size = whole ? 0 : SIZE[what][level];
    if (whole && arg("pictures")) await picture(what === "hair" ? await grey(t.getImage(), hairUv) : t.getImage(), what, resolve(arg("pictures"), t.getName() + ".webp"));
    if (!size) { t.dispose(); continue; }
    const colour = what === "base" || what === "hair", png = what === "hair" ? await grey(t.getImage(), hairUv) : t.getImage();
    t.setImage(await ktx(png, size, { colour, uastc: what === "normal" })).setMimeType("image/ktx2");
  }
  await io.write(dst, doc); console.log(dst, drawn, "triangles", statSync(dst).size >> 10, "kB");
}

/** Colour may lose a little; which way a surface faces and what it is made of may not: a picture's three channels are then not one colour. */
async function picture(bytes, what, file) {
  const { width } = await sharp(bytes).metadata(), full = what === "orm" ? Math.min(width, 1024) : width;
  await sharp(bytes).resize(full, full).webp(what === "base" ? { quality: 93, smartSubsample: true } : { nearLossless: true, quality: 50, alphaQuality: 100 }).toFile(file);
}

/** Where a joint rests: the rest pose turns nothing, so its place is the sum of the steps down to it. */
function joint(root, name) { const at = [0, 0, 0]; for (let n = root.listNodes().find((n) => n.getName() === "mixamorig:" + name); n; n = n.getParentNode()) n.getTranslation().forEach((x, c) => (at[c] += x)); return at; }

/**
 * What lies under cloth or plate sinks away from it, further the further it is from the edge: skin under the collar and the
 * sleeves, trousers under the shirt and in the boots.
 * The light version, whose few triangles follow neither shape closely, sinks deeper and at once.
 */
function tuck(pos, nor, sec, index, joint, level, whole) {
  const at = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const key = (i) => at(i).map((x) => Math.round(x * 5000)).join();
  const rim = (lo, hi) => {
    const edges = new Map();
    for (let t = 0; t < index.length; t += 3) if (sec[index[t]] >= lo && sec[index[t]] <= hi) for (let e = 0; e < 3; e++) { const a = index[t + e], b = index[t + ((e + 1) % 3)], k = [key(a), key(b)].sort().join("|"); edges.has(k) ? edges.set(k, null) : edges.set(k, a); }
    return [...edges.values()].filter((i) => i !== null).map(at);
  };
  const sink = (skin, line, open, deep) => {
    if (!line.length) throw new Error(`no edge over section ${skin}`);
    const moves = [];
    for (let i = 0; i < pos.length / 3; i++) {
      if (Math.round(sec[i]) !== skin) continue;
      const p = at(i); let d = 1, near = line[0]; for (const j of line) { const q = far(p, j); if (q < d) { d = q; near = j; } }
      if (open(p, near)) continue;
      const k = Math.min(1, d / (level ? 0.014 : 0.035)); moves.push([i, deep * k * k * (3 - 2 * k)]);
    }
    for (const [i, by] of moves) for (let c = 0; c < 3; c++) pos[i * 3 + c] -= nor[i * 3 + c] * by;
  };
  const [, ny, nz] = joint("Neck");
  // what shows is above the cloth's edge or, in front, nearer the neck than it; down the back everything below the edge is covered
  sink(5, rim(10, 11).filter((p) => Math.abs(p[0]) < 0.16 && Math.abs(p[1] - ny) < 0.16), (p, near) => p[1] > near[1] + (p[2] < nz ? 0.002 : 0.012) || (p[2] >= nz && Math.hypot(p[0], p[2] - nz) <= Math.hypot(near[0], near[2] - nz)), level ? 0.032 : 0.016);
  // the trousers under the shirt's skirt, which strides pull taut over them
  sink(30, rim(10, 10).filter((p) => p[1] < ny - 0.5), (p, near) => p[1] < near[1] + 0.01, level ? 0.024 : 0.018);
  // and inside the boots: their upper edge is a fold, so it is the highest point of the shaft near by
  const shaft = [], legs = [];
  for (let i = 0; i < pos.length / 3; i++) { const s = Math.round(sec[i]); if (s === 40) shaft.push(at(i)); else if (s === 31 || s === 32) legs.push(i); }
  for (const i of legs) {
    const p = at(i); let top = 0; for (const q of shaft) if (q[1] > top && Math.hypot(p[0] - q[0], p[2] - q[2]) < 0.03) top = q[1];
    const k = Math.max(0, Math.min(1, (top - 0.004 - p[1]) / (level ? 0.015 : 0.05))), by = (level ? 0.02 : 0.013) * k * k * (3 - 2 * k);
    for (let c = 0; c < 3; c++) pos[i * 3 + c] -= nor[i * 3 + c] * by;
  }
  // wrists into the cuffs. These are folded in as well: the edge is as far as the sleeve reaches on that side of the arm. The fold itself draws in a little, or it would come through the cloth
  for (const side of ["Left", "Right"]) {
    const hand = joint(side + "Hand"), elbow = joint(side + "ForeArm"), long = far(hand, elbow), axis = hand.map((x, c) => (x - elbow[c]) / long), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sleeve = [], arm = [];
    for (let i = 0; i < pos.length / 3; i++) {
      const s = Math.round(sec[i]); if (pos[i * 3] * hand[0] <= 0 || ![2, 3, 12].includes(s)) continue;
      const d = at(i).map((x, c) => x - hand[c]), along = dot(d, axis), r = d.map((x, c) => x - axis[c] * along), l = Math.hypot(...r) || 1;
      (s === 12 ? sleeve : arm).push({ i, along, out: r.map((x) => x / l) });
    }
    const inside = (p) => sleeve.reduce((m, q) => (q.along > m && dot(p.out, q.out) > 0.85 ? q.along : m), -1) - p.along, step = (x) => (x = Math.max(0, Math.min(1, x))) * x * (3 - 2 * x), move = (p, by) => { for (let c = 0; c < 3; c++) pos[p.i * 3 + c] += nor[p.i * 3 + c] * by; };
    for (const p of arm) move(p, (level ? -0.013 : -0.008) * step((inside(p) - 0.002) / (level ? 0.012 : 0.02)));
    for (const p of sleeve) if (dot([0, 1, 2].map((c) => nor[p.i * 3 + c]), p.out) < -0.3) move(p, (level ? 0.003 : 0.002) * step(inside(p) / 0.006));
  }
  // the outfits come here with every layer in its place (outfits.py), and that section holds the shirts under them as well as belts
  if (whole) return;
  // the belt lies over the shirt, and the light shirt a little looser over the shoulders
  for (let i = 0; i < pos.length / 3; i++) {
    const s = Math.round(sec[i]), by = s === 13 ? 0.007 : level && (s === 10 || s === 11) ? 0.006 * Math.max(0, Math.min(1, (pos[i * 3 + 1] - ny + 0.3) / 0.12)) : 0;
    for (let c = 0; c < 3; c++) pos[i * 3 + c] += nor[i * 3 + c] * by;
  }
}

/**
 * A beard grown as a few like sheets, one over another: every second of them, lowest first. Thinned like other hair, all of
 * them would shrink to their sparse outer edges. Nothing for a beard of any other kind.
 */
function sheets(index) {
  const up = new Map(), find = (x) => { let r = x; while ((up.get(r) ?? r) !== r) r = up.get(r); up.set(x, r); return r; }, all = new Map();
  for (let t = 0; t < index.length; t += 3) for (const k of [1, 2]) up.set(find(index[t + k]), find(index[t]));
  for (let t = 0; t < index.length; t += 3) { const r = find(index[t]); if (!all.has(r)) all.set(r, []); all.get(r).push(index[t], index[t + 1], index[t + 2]); }
  const same = new Map(); for (const s of all.values()) same.set(s.length, [...(same.get(s.length) ?? []), s]);   // a sheet may lie in pieces: one below the lip, one round the jaw
  const piles = [...same.values()], high = piles[0]?.length;
  return high > 2 && high < 9 && piles.every((p) => p.length === high) ? piles.flatMap((p) => p.filter((_, i) => i % 2 === 0)) : null;
}

/** Without the threads and shreds a scanned figure leaves behind: slivers that hang on by one edge, and small scraps that stand off the rest. */
function shorn(pos, index) {
  const at = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const area = (a, b, c) => { const l = [far(a, b), far(b, c), far(c, a)], s = (l[0] + l[1] + l[2]) / 2; return [Math.sqrt(Math.max(0, s * (s - l[0]) * (s - l[1]) * (s - l[2]))), Math.max(...l)]; };
  const size = [], tris = [], key = (i) => at(i).map((x) => Math.round(x * 5000)).join(), side = (t, e) => [key(index[t + e]), key(index[t + ((e + 1) % 3)])].sort().join("|"), used = new Map(), thin = [];
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) used.set(side(t, e), (used.get(side(t, e)) ?? 0) + 1);
  for (let t = 0; t < index.length; t += 3) { const [a, long] = area(at(index[t]), at(index[t + 1]), at(index[t + 2])); if (long > 0.04 && (2 * a) / long < 0.0035) thin.push(t); }
  // a thin triangle inside a closed surface stays: without it the surface has a crack
  const gone = new Set(); for (let more = true; more; ) { more = false; for (const t of thin) if (!gone.has(t) && [0, 1, 2].filter((e) => used.get(side(t, e)) > 1).length < 2) { gone.add(t); more = true; for (let e = 0; e < 3; e++) used.set(side(t, e), used.get(side(t, e)) - 1); } }
  for (let t = 0; t < index.length; t += 3) if (!gone.has(t)) { tris.push(t); size.push(area(at(index[t]), at(index[t + 1]), at(index[t + 2]))[0]); }
  const id = new Map(), up = []; const node = (i) => { const k = key(i); if (!id.has(k)) { id.set(k, up.length); up.push(up.length); } return id.get(k); };
  const find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (const t of tris) { const a = find(node(index[t])); for (const k of [1, 2]) up[find(node(index[t + k]))] = a; }
  const parts = new Map(); tris.forEach((t, n) => { const c = find(node(index[t])), p = parts.get(c) ?? { area: 0, tris: [] }; p.area += size[n]; p.tris.push(t); parts.set(c, p); });
  const cell = (p) => p.map((x) => Math.floor(x / 0.025)), solid = new Set(), whole = [...parts.values()].filter((p) => p.area > 0.003), scraps = [...parts.values()].filter((p) => p.area <= 0.003);
  for (const p of whole) for (const t of p.tris) for (let k = 0; k < 3; k++) solid.add(cell(at(index[t + k])).join());
  const near = (p) => { const [x, y, z] = cell(p); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) if (solid.has([x + a, y + b, z + c].join())) return true; return false; };
  const keep = [...whole, ...scraps.filter((p) => p.tris.every((t) => [0, 1, 2].every((k) => near(at(index[t + k])))))].flatMap((p) => p.tris).sort((a, b) => a - b);
  console.log(`  shorn: ${index.length / 3 - keep.length} of ${index.length / 3} triangles`);
  return Uint32Array.from(keep.flatMap((t) => [index[t], index[t + 1], index[t + 2]]));
}

/**
 * Where an edge has closed across a seam of the texture, a face would show all that lies between its corners in the picture.
 * A corner on another island than the other two gets a point of its own there: the place on their island that is nearest to it.
 */
function homed(kept, index, pos, uv) {
  const up = new Map(), find = (x) => { let r = x; while (up.has(r)) r = up.get(r); while (up.has(x)) { const y = up.get(x); up.set(x, r); x = y; } return r; }, join = (a, b) => { const p = find(a), q = find(b); if (p !== q) up.set(p, q); };
  const same = new Map(), at = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  for (const i of index) { const k = [...at(i).map((x) => Math.round(x * 1e5)), Math.round(uv[i * 2] * 1e5), Math.round(uv[i * 2 + 1] * 1e5)].join(); same.has(k) ? join(i, same.get(k)) : same.set(k, i); }
  for (let t = 0; t < index.length; t += 3) { join(index[t], index[t + 1]); join(index[t], index[t + 2]); }
  const island = new Map(); for (let t = 0; t < index.length; t += 3) { const k = find(index[t]); if (!island.has(k)) island.set(k, []); island.get(k).push(t); }
  const sub = (a, b) => a.map((x, c) => x - b[c]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], clamp = (x) => Math.max(0, Math.min(1, x));
  /** the nearest point of a triangle, as shares of its corners */
  const nearest = (p, [a, b, c]) => {
    const u = sub(b, a), v = sub(c, a), w = sub(p, a), uu = dot(u, u), vv = dot(v, v), uv = dot(u, v), wu = dot(w, u), wv = dot(w, v), det = uu * vv - uv * uv, s = (wu * vv - wv * uv) / det, r = (wv * uu - wu * uv) / det;
    if (det > 1e-18 && s >= 0 && r >= 0 && s + r <= 1) return [1 - s - r, s, r];
    const e = clamp(wu / (uu || 1)), f = clamp(wv / (vv || 1)), x = sub(c, b), g = clamp(dot(sub(p, b), x) / (dot(x, x) || 1)), all = [[1 - e, e, 0], [1 - f, 0, f], [0, 1 - g, g]], far = (q) => [0, 1, 2].reduce((m, k) => m + (q[0] * a[k] + q[1] * b[k] + q[2] * c[k] - p[k]) ** 2, 0);
    return all.reduce((m, q) => (far(q) < far(m) ? q : m));
  };
  const seen = new Map(), extra = [], place = (v, home) => {
    const key = v + "|" + home; if (seen.has(key)) return seen.get(key);
    const p = at(v); let best = null, d = Infinity;
    for (const t of island.get(home)) {
      const c = [index[t], index[t + 1], index[t + 2]], corners = c.map(at), q = nearest(p, corners), e = [0, 1, 2].reduce((m, k) => m + (q[0] * corners[0][k] + q[1] * corners[1][k] + q[2] * corners[2][k] - p[k]) ** 2, 0);
      if (e < d) { d = e; best = [0, 1].map((k) => q[0] * uv[c[0] * 2 + k] + q[1] * uv[c[1] * 2 + k] + q[2] * uv[c[2] * 2 + k]); }
    }
    extra.push({ of: v, uv: best, d }); seen.set(key, pos.length / 3 + extra.length - 1); return seen.get(key);
  };
  const faces = kept.slice();
  for (let t = 0; t < faces.length; t += 3) {
    const v = [0, 1, 2].map((k) => faces[t + k]), on = v.map(find); if (on[0] === on[1] && on[1] === on[2]) continue;
    const cost = (home) => v.reduce((m, x, k) => m + (on[k] === home ? 0 : extra[place(x, home) - pos.length / 3].d), 0), home = on[0] === on[1] || on[0] === on[2] ? on[0] : on[1] === on[2] ? on[1] : on.reduce((m, h) => (cost(h) < cost(m) ? h : m));
    v.forEach((x, k) => { if (on[k] !== home) faces[t + k] = place(x, home); });
  }
  return { faces, extra };
}

/** A corner of nothing but slivers has no normal of its own: it takes that of the largest face it has, or points up. */
function lit(pos, nor, index) {
  const best = new Map(), at = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(index[t + k])), u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    for (let k = 0; k < 3; k++) { const i = index[t + k]; if (Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) < 0.5 && l > (best.get(i)?.l ?? -1)) best.set(i, { l, n: l > 1e-12 ? n.map((x) => x / l) : [0, 1, 0] }); }
  }
  for (const [i, { n }] of best) for (let c = 0; c < 3; c++) nor[i * 3 + c] = n[c];
}

function weights(w) {
  const r = new Uint8Array(w.length);
  for (let i = 0; i < w.length; i += 4) { let s = 0; for (let c = 0; c < 4; c++) s += r[i + c] = Math.round(w[i + c] * 255); let b = 0; for (let c = 1; c < 4; c++) if (r[i + c] > r[i + b]) b = c; r[i + b] += 255 - s; }
  return r;
}

// Hair, beard and brows become neutral strands of one brightness, so any hair colour can be laid over them in the game.
async function grey(bytes, { uv, sec, index }) {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height;
  const owner = new Uint8Array(W * H), lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  for (let t = 0; t < index.length; t += 3) {
    const p = [0, 1, 2].map((c) => [uv[index[t + c] * 2] * W, uv[index[t + c] * 2 + 1] * H]), s = Math.round(sec[index[t]]);
    const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]); if (!area) continue;
    for (let y = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1])) - 1); y <= Math.min(H - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])) + 1); y++)
      for (let x = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0])) - 1); x <= Math.min(W - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])) + 1); x++) {
        const e = (a, b) => ((p[b][0] - p[a][0]) * (y + 0.5 - p[a][1]) - (p[b][1] - p[a][1]) * (x + 0.5 - p[a][0])) / area;
        if (e(0, 1) > -0.02 && e(1, 2) > -0.02 && e(2, 0) > -0.02) owner[y * W + x] = s;
      }
  }
  const sum = {}, count = {}, lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) { lum[i] = 0.2126 * lin(data[i * 4]) + 0.7152 * lin(data[i * 4 + 1]) + 0.0722 * lin(data[i * 4 + 2]); if (owner[i] && data[i * 4 + 3] > 128) { sum[owner[i]] = (sum[owner[i]] ?? 0) + lum[i]; count[owner[i]] = (count[owner[i]] ?? 0) + 1; } }
  const mean = Object.fromEntries(Object.keys(sum).map((s) => [s, sum[s] / count[s]])), all = Object.values(sum).reduce((a, b) => a + b, 0) / Object.values(count).reduce((a, b) => a + b, 0);
  for (let i = 0; i < W * H; i++) data.fill(Math.max(0, Math.min(255, Math.round(srgb(Math.min(1, (lum[i] / (mean[owner[i]] ?? all)) * HAIR_GREY))))), i * 4, i * 4 + 3);
  return sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}
