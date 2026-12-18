// MESHY-NPC-02: fifteen Meshy library NPC models -> web/public/models/shared_npc_*.glb.
// Same pattern as build-meshy20.mjs: only the base-colour map is kept (normal, metal-rough,
// occlusion and emissive maps are dropped), re-encoded to KTX2 (ETC1S) at the edge below and
// embedded; the mesh is rescaled to metres, stood on y = 0 (pivot: bbox centre), quantised and
// Meshopt-compressed. Rigged models are decimated in Blender FIRST (see the Blender report in
// hidden_files/meshy-npc02-blender/) and arrive here already at or under the 12,000-tri npc gate;
// this script does not decimate. Output is committed; CI does not run this.
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions ktx2-encoder meshoptimizer sharp
//   node scripts/build-meshy-npc.mjs --src <dir holding the source .glb files (decimated + originals)> [--only <out name>]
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
const only = arg("only");
if (!src) throw new Error("--src <dir with the MESHY-NPC-02 source .glb files> is required");

/** match (normalised substring of the source file name) -> shipped name, final height in metres, texture edge, pivot */
const MODELS = [
  // rigged (skinned: scale only — the rig already stands on y = 0); heights are the models' natural heights
  { match: "whiskerwoodforger", out: "shared_npc_forger_a", axis: 1, size: 1.7, edge: 1024, pivot: "centre", skinned: true },
  { match: "mineshaftmouser", out: "shared_npc_mouser_a", axis: 1, size: 1.7, edge: 1024, pivot: "centre", skinned: true },
  { match: "steadfastminer", out: "shared_npc_miner_a", axis: 1, size: 1.6, edge: 1024, pivot: "centre", skinned: true },
  { match: "lumbercarrier", out: "shared_npc_lumber_a", axis: 1, size: 1.72, edge: 1024, pivot: "centre", skinned: true },
  // TANIC-01: rigged here for free (scripts/blender/rig-meshy-npc.py); source file tanic_rigged.glb
  { match: "tanicrigged", out: "shared_npc_tanic_a", axis: 1, size: 1.9, edge: 1024, pivot: "centre", skinned: true },
  { match: "wanderingoutrider", out: "shared_npc_outrider_a", axis: 1, size: 1.64, edge: 1024, pivot: "centre", skinned: true },
  // static (recentered to y = 0 and rescaled; the ~0.95 m T-pose models are half-scale exports, rescaled here to adult height)
  { match: "barmaid", out: "shared_npc_barmaid_a", axis: 1, size: 1.74, edge: 1024, pivot: "centre" },
  { match: "theironforger", out: "shared_npc_ironforger_a", axis: 1, size: 1.9, edge: 1024, pivot: "centre" },
  { match: "whiskerwarden", out: "shared_npc_warden_a", axis: 1, size: 1.91, edge: 1024, pivot: "centre" },
  { match: "jovialcraftsman", out: "shared_npc_jovial_a", axis: 1, size: 1.89, edge: 1024, pivot: "centre" },
  { match: "wearypeasant", out: "shared_npc_weary_a", axis: 1, size: 1.9, edge: 1024, pivot: "centre" },
  { match: "villagemaiden", out: "shared_npc_maiden_a", axis: 1, size: 1.7, edge: 1024, pivot: "centre" },
  { match: "forestvillager", out: "shared_npc_forest_a", axis: 1, size: 1.72, edge: 1024, pivot: "centre" },
  { match: "forestapprentice", out: "shared_npc_apprentice_a", axis: 1, size: 1.55, edge: 1024, pivot: "centre" },
  { match: "ironboundblacksmith", out: "shared_npc_ironbound_a", axis: 1, size: 1.82, edge: 1024, pivot: "centre" },
  { match: "humblefriar", out: "shared_npc_friar_a", axis: 1, size: 1.9, edge: 1024, pivot: "centre" },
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

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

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
for (const spec of MODELS.filter((m) => !only || m.out === only)) {
  const file = readdirSync(src).find((f) => f.endsWith(".glb") && norm(f).includes(spec.match));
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
    mat.setNormalTexture(null).setOcclusionTexture(null).setEmissiveTexture(null).setMetallicRoughnessTexture(null).setEmissiveFactor([0, 0, 0]);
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
  const move = [-cx * s, -b0.lo[1] * s, -cz * s];
  for (const n of root.listScenes()[0].listChildren()) {
    const sc = n.getScale(), tr = n.getTranslation();
    n.setScale(sc.map((v) => v * s));
    // a skinned model stays where its rig puts it (lowest rest-pose point is already y = 0); only its scale changes
    if (!spec.skinned) n.setTranslation([tr[0] * s + move[0], tr[1] * s + move[1], tr[2] * s + move[2]]);
  }

  // Positions stay float32 for ALL models (metres, so the asset gate can read the pivot and
  // scale from the accessor bounds; it does not undo `normalized` integers). Normals and UVs
  // are quantised. Both are then Meshopt-compressed without filters.
  // NOTE (12 Dec 2026, verified empirically): quantizePosition on a skinned mesh CORRUPTS the
  // geometry — glTF-Transform's quantize recentres the POSITION bounds to a [-1, 1] box and
  // rescales the longest axis to 2 m (a 1.70 m model standing on y = 0 came out 2.00 m tall
  // with lowY = -1). Do NOT re-enable quantizePosition here; the float32 cost is ~100-200 KB.
  await doc.transform(dedup(), prune(), quantize({ pattern: /^(NORMAL|TEXCOORD_\d+)$/, quantizeNormal: 10, quantizeTexcoord: 12 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const outPath = join(web, "public/models", spec.out + ".glb");
  await io.write(outPath, doc);
  const chk = bounds(await io.read(outPath));
  report.push({ out: spec.out, src: file, texBefore: before.join(","), texAfter: after, srcKB: Math.round(statSync(join(src, file)).size / 1024), outKB: Math.round(statSync(outPath).size / 1024), size: chk.hi.map((h, k) => +(h - chk.lo[k]).toFixed(3)), lowY: +chk.lo[1].toFixed(3) });
}
console.table(report);
if (!only) writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "build-meshy-npc.report.json"), JSON.stringify(report, null, 1));
