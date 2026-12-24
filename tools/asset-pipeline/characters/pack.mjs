// Game-ready packing for the character pipeline.
//   node characters/pack.mjs <in.glb> <out.glb> --kind person|armour [--tex 1024] [--hi <prefix>]
// Two levels of detail that share one vertex buffer, positions in a fixed 1/16384 m grid (so a garment and a body can be
// merged without unpacking), one morph target per person, KTX2 textures, meshopt. `--hi` also writes 2K base and normal
// maps as separate files, which only the high tiers and the selection screen fetch.
import { statSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { Accessor, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "@gltf-transform/extensions";
import { encodeToKTX2 } from "ktx2-encoder";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const [src, dst] = process.argv.slice(2); const kind = arg("kind", "armour"), tex = Number(arg("tex", "1024")), hi = arg("hi", null);
export const UNIT = 1 / 16384;
// triangles per group of sections that are always shown together, at full and at reduced detail
const BUDGET = {
  person: [[[0, 1, 5], 4400, 1500], [[2, 3], 1800, 640], [[4], 260, 96], [[10, 11, 12, 13], 2700, 1050], [[30, 31, 32], 900, 380], [[40, 41], 1500, 560], [[50], 3600, 1500], [[51], 2200, 800], [[52], 120, 60], [[53], 110, 40]],
  armour: [[[0], 1900, 760], [[10, 11, 12], 4800, 1900], [[20, 21], 2500, 900], [[30, 31], 2600, 1050], [[40, 41], 1100, 440]],
}[kind];

await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(src), root = doc.getRoot(), buffer = root.listBuffers()[0];

for (const node of root.listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const prim = mesh.listPrimitives()[0], sem = prim.listSemantics(), get = (s) => prim.getAttribute(s).getArray();
  const pos = get("POSITION"), nor = get("NORMAL"), uv = get("TEXCOORD_0"), sec = get("_SECTION"), n = pos.length / 3, index = Uint32Array.from(prim.getIndices().getArray());
  const at = new Float32Array(n * 5); for (let i = 0; i < n; i++) at.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 5);
  const lods = [[], []];
  for (const [secs, ...want] of BUDGET) {
    let ix = []; for (let t = 0; t < index.length; t += 3) if (secs.includes(Math.round(sec[index[t]]))) ix.push(index[t], index[t + 1], index[t + 2]);
    ix = Uint32Array.from(ix);
    want.forEach((w, l) => {
      if (ix.length > w * 3) {
        const [r] = MeshoptSimplifier.simplifyWithAttributes(ix, pos, 3, at, 5, [0.5, 0.5, 0.5, 1.2, 1.2], null, w * 3, 1, l ? [] : ["LockBorder"]);
        ix = r.length > w * 3.6 ? MeshoptSimplifier.simplifyWithAttributes(r, pos, 3, at, 5, [0.2, 0.2, 0.2, 0.5, 0.5], null, w * 3, 1, [])[0] : r;
      }
      lods[l].push(...ix);
    });
  }
  // one compact vertex buffer, ordered for the full-detail mesh; the reduced index list points into the same vertices
  const [remap, count] = MeshoptEncoder.reorderMesh(Uint32Array.from(lods[0]), true, true), first = Uint32Array.from(lods[0]);
  const [order, used] = (() => { const o = Uint32Array.from(first); const m = remap; return [o.map((v) => m[v]), count]; })();
  const low = Uint32Array.from(lods[1], (v) => remap[v]);
  const pick = (a, k, T, f = (x) => x) => { const r = new T(used * k); for (let v = 0; v < n; v++) if (remap[v] !== 0xffffffff) for (let c = 0; c < k; c++) r[remap[v] * k + c] = f(a[v * k + c]); return r; };
  const q = (x) => Math.max(-32767, Math.min(32767, Math.round(x / UNIT))), acc = (a, type, norm = false) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(a).setNormalized(norm);
  const next = { POSITION: acc(pick(pos, 3, Int16Array, q), "VEC3"), NORMAL: acc(pick(nor, 3, Int8Array, (x) => Math.round(x * 127)), "VEC3", true), TEXCOORD_0: acc(pick(uv, 2, Uint16Array, (x) => Math.round(Math.max(0, Math.min(1, x)) * 65535)), "VEC2", true),
    JOINTS_0: acc(pick(get("JOINTS_0"), 4, Uint8Array), "VEC4"), WEIGHTS_0: acc(weights(pick(get("WEIGHTS_0"), 4, Float32Array)), "VEC4", true), _SECTION: acc(pick(sec, 1, Uint8Array, Math.round), "SCALAR") };
  const targets = prim.listTargets().map((t) => { const d = t.getAttribute("POSITION").getArray(); return acc(pick(d, 3, Int16Array, q), "VEC3"); });
  const small = (a) => acc(used < 65536 ? Uint16Array.from(a) : a, "SCALAR"), mat = prim.getMaterial(), names = mesh.getExtras();
  const build = (name, ix, morphs) => { const p = doc.createPrimitive().setMaterial(mat).setIndices(small(ix)); for (const [k, v] of Object.entries(next)) p.setAttribute(k, v); if (morphs) for (const t of targets) p.addTarget(doc.createPrimitiveTarget().setAttribute("POSITION", t)); return doc.createMesh(name).addPrimitive(p); };
  const full = build(mesh.getName(), order, true).setExtras(names), less = build(mesh.getName() + "_low", low, false), extras = node.getExtras();
  for (const s of sem) prim.getAttribute(s)?.dispose(); mesh.dispose(); node.setMesh(full).setName(full.getName()).setExtras(extras);
  const twin = doc.createNode(less.getName()).setMesh(less); if (node.getSkin()) twin.setSkin(node.getSkin()); else { node.setScale([UNIT, UNIT, UNIT]); twin.setScale([UNIT, UNIT, UNIT]); }
  root.listScenes()[0].addChild(twin); console.log(`${full.getName()}: ${index.length / 3} → ${order.length / 3} / ${low.length / 3} triangles, ${used} vertices, ${targets.length} people`);
}
// a skinned mesh ignores its node's scale, so the grid unit goes into the inverse bind matrices
for (const skin of root.listSkins()) { const a = skin.getInverseBindMatrices(), m = a.getArray().slice(); for (let i = 0; i < m.length; i += 16) for (let c = 0; c < 12; c++) m[i + c] *= UNIT; a.setArray(m); }

function weights(w) {
  const r = new Uint8Array(w.length);
  for (let i = 0; i < w.length; i += 4) { let s = 0; for (let c = 0; c < 4; c++) s += r[i + c] = Math.round(w[i + c] * 255); let b = 0; for (let c = 1; c < 4; c++) if (r[i + c] > r[i + b]) b = c; r[i + b] += 255 - s; }
  return r;
}
const imageDecoder = async (b) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
const ktx = async (bytes, size, { colour, uastc }) => encodeToKTX2(new Uint8Array(await sharp(bytes).resize(size, size, { kernel: "lanczos3" }).png().toBuffer()), { isUASTC: uastc, generateMipmap: true, isSetKTX2SRGBTransferFunc: colour, isPerceptual: colour, qualityLevel: 230, compressionLevel: 2, needSupercompression: uastc, enableRDO: uastc, rdoQualityLevel: 1.4, imageDecoder });
doc.createExtension(KHRTextureBasisu).setRequired(true); doc.createExtension(KHRMeshQuantization).setRequired(true); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
for (const t of root.listTextures()) {
  const name = t.getName(), what = name.split("_").pop(), png = t.getImage(), mode = { base: { colour: true, uastc: false }, hair: { colour: true, uastc: false }, orm: { colour: false, uastc: false }, normal: { colour: false, uastc: true } }[what];
  t.setImage(await ktx(png, what === "orm" ? tex / 2 : tex, mode)).setMimeType("image/ktx2");
  if (hi && (what === "base" || what === "normal")) { const f = `${hi}_${what}.ktx2`; writeFileSync(f, await ktx(png, 2048, what === "base" ? mode : { colour: false, uastc: false })); console.log(f, statSync(f).size >> 10, "kB"); }
}
await io.write(dst, doc); console.log(dst, statSync(dst).size >> 10, "kB");
