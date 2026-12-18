// glTF-Transform optimise step (tools/asset-pipeline).
// Same pattern as web/scripts/optimize-meshy19.mjs, with one deliberate change:
// normal / metallic-roughness / occlusion maps are encoded UASTC linear, not
// ETC1S sRGB (meshy19 used ETC1S for everything; sRGB on a normal map is wrong).
//   node optimize.mjs <in.glb> <out.glb> [--scale n] [--maxdim px] [--simplify ratio] [--mask material[,material]]
// --mask: those materials are alpha-tested (MASK, cutoff 0.4) instead of blended: hair cards, foliage.
// Pivots the model so its lowest point sits at y = 0 (asset-gate pivot rule),
// scales to metres, KTX2-encodes embedded textures, then dedup / prune /
// quantize / meshopt. Prints BEFORE/AFTER bytes and triangles.
import { readFileSync, statSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, quantize, simplify } from "@gltf-transform/functions";
import { encodeToKTX2 } from "ktx2-encoder";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const arg = (k, d) => { const eq = process.argv.find((x) => x.startsWith(`--${k}=`)); if (eq) return eq.slice(k.length + 3); const i = process.argv.indexOf(`--${k}`); if (i >= 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--")) return process.argv[i + 1]; return d; };
const [src, dst] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!src || !dst) { console.log("usage: node optimize.mjs <in.glb> <out.glb> [--scale n] [--maxdim px] [--simplify ratio]"); process.exit(2); }
const scale = Number(arg("scale", "1"));
const maxDim = Number(arg("maxdim", "1024"));
const simplifyRatio = arg("simplify", null);
const masked = new Set((arg("mask", "") || "").split(",").filter(Boolean));

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const imageDecoder = async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
async function packedImage(bytes, colour) {
  const png = await sharp(bytes).resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  return encodeToKTX2(new Uint8Array(png), {
    isUASTC: !colour, generateMipmap: true,
    isSetKTX2SRGBTransferFunc: colour, qualityLevel: 255, imageDecoder,
  });
}
function trisOf(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const idx = prim.getIndices(), pos = prim.getAttribute("POSITION");
    tris += Math.floor(((idx ? idx.getCount() : pos.getCount()) / 3));
  }
  return tris;
}
function minY(doc) {
  let lo = Infinity;
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const p = prim.getAttribute("POSITION");
    for (let i = 0; i < p.getCount(); i++) lo = Math.min(lo, p.getElement(i, [0, 0, 0])[1]);
  }
  return lo;
}

const beforeBytes = statSync(src).size;
const doc = await io.read(src);
const root = doc.getRoot();
const beforeTris = trisOf(doc);
// Which textures are colour maps (baseColor / emissive) vs data maps (normal / MR / occlusion)?
const colour = new Set();
for (const mat of root.listMaterials()) {
  const bc = mat.getBaseColorTexture(), em = mat.getEmissiveTexture();
  if (bc) colour.add(bc);
  if (em) colour.add(em);
}
for (const mat of root.listMaterials()) if (masked.has(mat.getName())) mat.setAlphaMode("MASK").setAlphaCutoff(0.4);
const lo = minY(doc);
for (const node of root.listScenes()[0].listChildren()) {
  node.setScale(node.getScale().map((v) => v * scale));
  const t = node.getTranslation();
  node.setTranslation([t[0], t[1] - lo * scale, t[2]]);
}
for (const tex of root.listTextures()) {
  const img = tex.getImage();
  if (!img) continue;
  tex.setImage(await packedImage(Buffer.from(img), colour.has(tex))).setMimeType("image/ktx2");
}
if (simplifyRatio) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Number(simplifyRatio), error: 0.01 }));
await doc.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
doc.createExtension(KHRTextureBasisu).setRequired(true);
doc.createExtension(KHRMeshQuantization).setRequired(false);
doc.createExtension(EXTMeshoptCompression).setRequired(true);
const afterTris = trisOf(doc); // in-memory: meshopt/quantize do not change the count
await io.write(dst, doc);
const afterBytes = statSync(dst).size;
console.log(`OPTIMISE ${src} -> ${dst}: ${beforeBytes} -> ${afterBytes} bytes, ${beforeTris} -> ${afterTris} tris, scale ${scale}, maxDim ${maxDim}${simplifyRatio ? `, simplify ${simplifyRatio}` : ""}`);
