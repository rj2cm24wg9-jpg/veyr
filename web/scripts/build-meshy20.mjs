// MESHY-20: eight Meshy library models -> web/public/models/*.glb. For each: only the base-colour map is kept (normal,
// metal-rough, occlusion and emissive maps are dropped, as in the other shipped GLBs), re-encoded to KTX2 (ETC1S) at the
// edge below and embedded; the mesh is rescaled to metres, stood on y = 0 (pivot: bbox centre, or the lowest point of the
// handle for held tools), quantised and Meshopt-compressed. Output is committed; CI does not run this.
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions ktx2-encoder meshoptimizer sharp
//   node scripts/build-meshy20.mjs --src <dir holding the browser-download-*.glb files>
import { readFileSync, readdirSync, writeFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu, KHRMeshQuantization, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { prune, dedup, quantize, reorder } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder } from "meshoptimizer";
import { encodeToKTX2 } from "ktx2-encoder";
import sharp from "sharp";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : undefined; };
const src = arg("src");
if (!src) throw new Error("--src <dir with the MESHY-20 source .glb files> is required");

/** match (substring of the source file name) -> shipped name, final size in metres along `axis`, texture edge, pivot */
const MODELS = [
  { match: "Stonebound_Hammer", out: "shared_weapon_hammer_stonebound", axis: 1, size: 0.55, edge: 1024, pivot: "butt" },
  { match: "Low_Poly_Scythe", out: "shared_tool_scythe_a", axis: 1, size: 1.6, edge: 512, pivot: "butt" },
  { match: "mature_pumpkin_crop", out: "over_crop_pumpkin_mature", axis: 0, size: 1.1, edge: 1024, pivot: "centre" },
  { match: "Moonlit_Badger", out: "shared_creature_badger_a", axis: 2, size: 0.85, edge: 1024, pivot: "centre" },
  { match: "Silent_Exorcist", out: "shared_npc_exorcist_silent", axis: 1, size: 1.78, edge: 1024, pivot: "centre", skinned: true },
  { match: "red_demon_boss", out: "shared_boss_demon_red", axis: 1, size: 2.5, edge: 1024, pivot: "centre" },
  { match: "Crystal_Studded_Boulder", out: "over_rock_boulder_crystal", axis: 0, size: 1.8, edge: 1024, pivot: "centre" },
  { match: "Rustic_Wishing_Well", out: "over_prop_well_wishing", axis: 1, size: 2.3, edge: 1024, pivot: "centre" },
];

/** world-space positions of every mesh vertex (rest pose for skinned meshes), plus bounds */
function bounds(doc) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], pts = [];
  doc.getRoot().listScenes()[0].traverse((n) => {
    const m = n.getMesh();
    if (!m) return;
    const w = n.getWorldMatrix();
    for (const p of m.listPrimitives()) {
      const P = p.getAttribute("POSITION");
      for (let i = 0; i < P.getCount(); i++) {
        const v = P.getElement(i, [0, 0, 0]);
        const q = [w[0] * v[0] + w[4] * v[1] + w[8] * v[2] + w[12], w[1] * v[0] + w[5] * v[1] + w[9] * v[2] + w[13], w[2] * v[0] + w[6] * v[1] + w[10] * v[2] + w[14]];
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
        pts.push(q);
      }
    }
  });
  return { lo, hi, pts };
}

const encode = async (png) =>
  encodeToKTX2(new Uint8Array(png), {
    isUASTC: false, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 255,
    imageDecoder: async (d) => {
      const { data, info } = await sharp(Buffer.from(d)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
    },
  });

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const report = [];
for (const spec of MODELS) {
  const file = readdirSync(src).find((f) => f.endsWith(".glb") && f.includes(spec.match));
  if (!file) throw new Error("missing source for " + spec.match);
  const doc = await io.read(join(src, file));
  const root = doc.getRoot();

  // ---- textures: keep the base colour map only, measured, downscaled, KTX2
  const before = [];
  for (const t of root.listTextures()) { const m = await sharp(Buffer.from(t.getImage())).metadata(); before.push(`${m.width}x${m.height}`); }
  const keep = new Set();
  for (const mat of root.listMaterials()) {
    const base = mat.getBaseColorTexture();
    if (base) keep.add(base);
    mat.setNormalTexture(null).setOcclusionTexture(null).setEmissiveTexture(null).setMetallicRoughnessTexture(null);
    mat.setMetallicFactor(0).setRoughnessFactor(0.85);
  }
  let after = "";
  for (const t of root.listTextures()) {
    if (!keep.has(t)) { t.dispose(); continue; }
    const png = await sharp(Buffer.from(t.getImage())).resize(spec.edge, spec.edge, { fit: "inside", kernel: "lanczos3" }).png().toBuffer();
    const m = await sharp(png).metadata();
    after = `${m.width}x${m.height}`;
    t.setImage(await encode(png)).setMimeType("image/ktx2");
  }
  doc.createExtension(KHRTextureBasisu).setRequired(true);

  // ---- scale to metres, stand on y = 0
  const b0 = bounds(doc);
  const s = spec.size / (b0.hi[spec.axis] - b0.lo[spec.axis]);
  let cx = (b0.lo[0] + b0.hi[0]) / 2, cz = (b0.lo[2] + b0.hi[2]) / 2;
  if (spec.pivot === "butt") { // the handle's foot: mean x/z of vertices within 3 cm of the lowest point
    const near = b0.pts.filter((p) => p[1] < b0.lo[1] + 0.03 / s);
    cx = near.reduce((a, p) => a + p[0], 0) / near.length; cz = near.reduce((a, p) => a + p[2], 0) / near.length;
  }
  const move = [-cx * s, -b0.lo[1] * s, -cz * s];
  for (const n of root.listScenes()[0].listChildren()) {
    const sc = n.getScale(), tr = n.getTranslation();
    n.setScale(sc.map((v) => v * s));
    // a skinned model stays where its rig puts it (lowest rest-pose point is already y = 0); only its scale changes
    if (!spec.skinned) n.setTranslation([tr[0] * s + move[0], tr[1] * s + move[1], tr[2] * s + move[2]]);
  }

  // Skinned: positions quantised to 14 bits like the other rigged GLBs. Unskinned: positions stay float32 (metres, so the
  // asset gate can read the pivot and scale from the accessor bounds; it does not undo `normalized` integers), normals
  // and UVs quantised. Both are then Meshopt-compressed without filters.
  await doc.transform(dedup(), prune(), quantize(spec.skinned ? { quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 } : { pattern: /^(NORMAL|TEXCOORD_\d+)$/, quantizeNormal: 10, quantizeTexcoord: 12 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const outPath = join(web, "public/models", spec.out + ".glb");
  await io.write(outPath, doc);
  const chk = bounds(await io.read(outPath));
  report.push({ out: spec.out, texBefore: before.join(","), texAfter: after, srcKB: Math.round(statSync(join(src, file)).size / 1024), outKB: Math.round(statSync(outPath).size / 1024), size: chk.hi.map((h, k) => +(h - chk.lo[k]).toFixed(3)), lowY: +chk.lo[1].toFixed(3) });
}
console.table(report);
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "build-meshy20.report.json"), JSON.stringify(report, null, 1));
