// Second half of the hero build: check the skeleton against the source, then KTX2 + quantise + Meshopt.
//   node hero/optimize-hero.mjs <built.glb> <out.glb> [--source <source.glb>] [--maxdim 2048]
import { statSync } from "node:fs";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRTextureBasisu } from "@gltf-transform/extensions";
import { dedup, prune, reorder, resample } from "@gltf-transform/functions";
import { encodeToKTX2 } from "ktx2-encoder";
import { MeshoptEncoder } from "meshoptimizer";

const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const [src, dst] = process.argv.slice(2, 4), source = arg("source"), maxDim = Number(arg("maxdim", "2048"));
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(src), root = doc.getRoot();

for (const n of root.listNodes()) n.setExtras({});
for (const m of root.listMaterials()) m.setEmissiveFactor([0, 0, 0]).setMetallicFactor(0).setRoughnessFactor(0.86).setDoubleSided(true);
for (const a of root.listAnimations()) for (const c of a.listChannels()) if (/^cape_/.test(c.getTargetNode()?.getName() ?? "")) c.dispose();
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
  const r = p.getAttribute("_REGION");
  if (r) r.setArray(Uint8Array.from(r.getArray(), (v) => Math.round(v))).setNormalized(false);
}

if (source) { // NPCs borrow this skeleton and its clips: joints must rest where the source's do
  const s = (await io.read(source)).getRoot();
  const at = (r) => new Map(r.listSkins()[0].listJoints().map((j) => [j.getName(), j.getWorldMatrix()]));
  const a = at(s), b = at(root);
  let worst = 0;
  for (const [k, m] of a) {
    const o = b.get(k);
    if (!o) throw new Error(`joint ${k} is missing`);
    for (let i = 0; i < 16; i++) worst = Math.max(worst, Math.abs(m[i] - o[i]));
  }
  const names = (r) => r.listAnimations().map((x) => x.getName()).sort().join();
  console.log(`skeleton: ${a.size} source joints, worst rest difference ${worst.toExponential(2)} m; clips same: ${names(s) === names(root)}`);
  if (names(s) !== names(root)) throw new Error(`clips differ: ${names(s)} / ${names(root)}`);
}

for (const tex of root.listTextures()) {
  const png = await sharp(Buffer.from(tex.getImage())).removeAlpha().resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  tex.setImage(await encodeToKTX2(new Uint8Array(png), {
    isUASTC: false, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 230,
    imageDecoder: async (bytes) => { const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; },
  })).setMimeType("image/ktx2").setURI("");
}
const kit = !root.listAnimations().length; // the armour kit: its pieces are merged at run time, so they keep one shared, unquantised space
if (kit) for (const m of root.listMeshes()) for (const p of m.listPrimitives()) p.setAttribute("TEXCOORD_0", null); // no texture
await doc.transform(resample(), dedup(), prune({ keepAttributes: true, keepLeaves: true }));
await doc.transform(reorder({ encoder: MeshoptEncoder }));
if (root.listTextures().length) doc.createExtension(KHRTextureBasisu).setRequired(true);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(dst, doc);
const tris = root.listMeshes().map((m) => `${m.getName()} ${m.listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0)} tris ${m.listPrimitives()[0].listSemantics().join("/")}`);
console.log(`${dst}: ${statSync(dst).size} bytes; ${tris.join("; ")}; ${root.listAnimations().length} clips; ${root.listSkins()[0].listJoints().length} joints`);
