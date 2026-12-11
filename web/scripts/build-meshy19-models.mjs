// MESHY-19: builds the eight Meshy-library models under public/models from the downloaded originals.
// Each original is re-scaled to metres with its lowest point on y = 0 (unskinned ones; skinned bodies keep their bind pose
// and are scaled by the engine), its textures are cut to the size below and re-encoded to KTX2 (KHR_texture_basisu:
// ETC1S for colour, UASTC for normals), and its geometry is welded, quantised and Meshopt-compressed like the in-game GLBs.
// The birch also gets _lod1 and _lod2 (Meshopt simplification); its _impostor is made by build-meshy19-impostor.mjs.
//   node scripts/build-meshy19-models.mjs <dir with the eight originals>
// Needs @gltf-transform/{core,extensions,functions}, ktx2-encoder, meshoptimizer and sharp resolvable from this script
// (install them in a scratch directory and set NODE_PATH; they are build tools, not game dependencies).
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRTextureBasisu } from "@gltf-transform/extensions";
import { dedup, flatten, getBounds, prune, quantize, reorder, simplify, transformMesh, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { mat4 } from "gl-matrix";
import { readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = process.argv[2];
if (!srcDir) throw new Error("usage: node scripts/build-meshy19-models.mjs <dir>");

// original (matched by name fragment) -> public/models name; `fit` = [axis, metres] the model is scaled to; `tex` = texture edge
export const MESHY19 = [
  { match: "builder_hammer_prop_lowpoly", out: "shared_tool_hammer_builder", fit: ["max", 0.62], tex: 1024 },
  { match: "Crossbow_closely", out: "shared_weapon_crossbow_a", fit: ["max", 0.78], tex: 1024 },
  { match: "ps1_realistic_birch_tree", out: "over_tree_birch_a", fit: ["y", 6.2], tex: 1024, lods: [0.5, 0.18] },
  { match: "Low_Poly_Wolf_Model", out: "shared_mob_wolf_a", skinned: true, tex: 1024 },
  { match: "Mossmound_Guardian", out: "shared_npc_guardian_mossmound", fit: ["max", 2.2], tex: 1024 },
  { match: "Ironclad_Orc_Warlord", out: "shared_boss_warlord_ironclad", skinned: true, tex: 2048 },
  { match: "Weathered_Stone_Boulder", out: "over_rock_boulder_weathered", fit: ["max", 1.9], tex: 1024 },
  { match: "Druml", out: "shared_prop_drum_a", fit: ["max", 0.85], tex: 1024 },
];

const imageDecoder = async (buf) => {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

// Meshopt as gltf-transform's meshopt() does it (reorder, quantise what the encoder does not filter, EXT_meshopt_compression),
// but positions stay float32: meshopt() would quantise them to normalised integers, and the asset gate reads those boxes as metres.
const QUANTISED = /^(TEXCOORD|JOINTS|WEIGHTS|COLOR)(_\d+)?$/;
const compress = async (d) => {
  await d.transform(reorder({ encoder: MeshoptEncoder, target: "size" }), quantize({ pattern: QUANTISED, quantizeTexcoord: 12 }));
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
};

async function resizeTextures(doc, edge) {
  for (const t of doc.getRoot().listTextures()) {
    const buf = Buffer.from(t.getImage());
    const m = await sharp(buf).metadata();
    const target = Math.min(edge, Math.max(m.width, m.height));
    const out = await sharp(buf).resize(target, target, { fit: "fill" }).png().toBuffer();
    t.setImage(new Uint8Array(out)).setMimeType("image/png");
  }
}

async function toKtx2(doc) {
  // colour and ORM maps: ETC1S; normal maps: UASTC. Slots are read from the material that uses each texture.
  const slotOf = new Map();
  for (const mat of doc.getRoot().listMaterials()) {
    if (mat.getBaseColorTexture()) slotOf.set(mat.getBaseColorTexture(), "color");
    if (mat.getNormalTexture()) slotOf.set(mat.getNormalTexture(), "normal");
    if (mat.getMetallicRoughnessTexture()) slotOf.set(mat.getMetallicRoughnessTexture(), "orm");
    if (mat.getOcclusionTexture() && !slotOf.has(mat.getOcclusionTexture())) slotOf.set(mat.getOcclusionTexture(), "orm");
    if (mat.getEmissiveTexture()) slotOf.set(mat.getEmissiveTexture(), "color");
  }
  const { encodeToKTX2 } = await import("ktx2-encoder");
  for (const t of doc.getRoot().listTextures()) {
    const kind = slotOf.get(t) ?? "color";
    const opts = kind === "normal"
      ? { isUASTC: true, isNormalMap: true, generateMipmap: true, imageDecoder, enableRDO: true, rdoQualityLevel: 1.0, needSupercompression: true }
      : { isUASTC: false, isSetKTX2SRGBTransferFunc: kind === "color", generateMipmap: true, qualityLevel: 200, imageDecoder };
    const data = await encodeToKTX2(t.getImage(), opts);
    t.setImage(data).setMimeType("image/ktx2");
  }
  if (doc.getRoot().listTextures().length) doc.createExtension(KHRTextureBasisu).setRequired(true);
}

/** Scale to metres and stand on y = 0, centred on x/z: baked into the vertices of an unskinned model. */
function fitToGround(doc, [axis, metres]) {
  const scene = doc.getRoot().listScenes()[0];
  const b0 = getBounds(scene);
  const size = [0, 1, 2].map((i) => b0.max[i] - b0.min[i]);
  const s = metres / (axis === "y" ? size[1] : Math.max(...size));
  const cx = (b0.min[0] + b0.max[0]) / 2, cz = (b0.min[2] + b0.max[2]) / 2;
  // world matrix of every mesh node (the original keeps its own transforms), then scale + recentre in front of it
  const fit = mat4.create();
  mat4.fromScaling(fit, [s, s, s]);
  mat4.translate(fit, fit, [-cx, -b0.min[1], -cz]);
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = mat4.multiply(mat4.create(), fit, node.getWorldMatrix());
    transformMesh(mesh, m);
    node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
    if (node.getParentNode()) node.getParentNode().removeChild(node), scene.addChild(node);
  }
  return { scale: s };
}

async function build(spec, file) {
  const doc = await io.read(join(srcDir, file));
  await doc.transform(flatten());
  const info = {};
  if (!spec.skinned) Object.assign(info, fitToGround(doc, spec.fit));
  await resizeTextures(doc, spec.tex);
  await toKtx2(doc);
  const write = async (d, name) => {
    await d.transform(dedup(), prune(), weld());
    await compress(d);
    const out = join(web, "public/models", `${name}.glb`);
    await io.write(out, d);
    console.log(`${name}.glb ${(statSync(join(srcDir, file)).size / 1024).toFixed(0)} KB -> ${(statSync(out).size / 1024).toFixed(0)} KB`);
  };
  // LODs are cut from the unquantised fitted model, before any compression
  if (spec.lods) {
    let i = 1;
    for (const ratio of spec.lods) {
      const lod = await io.readBinary(await io.writeBinary(doc));
      await lod.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02, lockBorder: false }));
      await write(lod, `${spec.out}_lod${i++}`);
    }
  }
  await write(doc, spec.out);
  return info;
}

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const files = readdirSync(srcDir).filter((f) => f.endsWith(".glb"));
for (const spec of MESHY19) {
  const f = files.find((x) => x.includes(spec.match));
  if (!f) throw new Error(`no original for ${spec.match}`);
  const info = await build(spec, f);
  if (info.scale) console.log(`  scaled x${info.scale.toFixed(3)}`);
}
