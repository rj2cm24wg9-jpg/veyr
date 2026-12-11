// One-shot MESHY-19 importer. Run from the worktree root:
//   node web/scripts/optimize-meshy19.mjs [--only=<shipped-name>]
// Same pipeline as MESHY-18 (optimize-meshy18.mjs): textures downscaled and
// re-encoded KTX2 (ETC1S), Meshopt + quantisation, pivoted to y=0, scaled to
// metres. The source files are intentionally outside the repository and are
// never modified. Tool installs live at ~/workspace/tools/meshy-opt/ (durable;
// /tmp/veyr-meshy-tools was wiped by the 11 Dec VM replacement).
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "/home/hatch/workspace/tools/meshy-opt/node_modules/sharp/dist/index.cjs";
import { NodeIO } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/core/dist/index.js";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/extensions/dist/index.js";
import { dedup, meshopt, prune, quantize, simplify } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/functions/dist/index.js";
import { encodeToKTX2 } from "/home/hatch/workspace/tools/meshy-opt/node_modules/ktx2-encoder/dist/node/index.js";
import { MeshoptEncoder, MeshoptSimplifier } from "/home/hatch/workspace/tools/meshy-opt/node_modules/meshoptimizer/index.js";

const repo = join(import.meta.dirname, "..", "..");
const source = join(repo, "..", "goals/veyrmarch-game-keep-improving-it/meshy-1500");
const outDir = join(repo, "web/public/models");
const tmpDir = "/tmp/meshy19-opt";
mkdirSync(tmpDir, { recursive: true });

// [source, shipped name, scale, class, max texture px]
// Scales: source files are ~1 m, centred on the origin (except the warlord,
// already 2.38 m tall with its base at y=0, and the skinned wolf, whose size
// the game fits to cfg.height at runtime — both stay at scale 1).
// The birch matches the MESHY-18 pine at 7 m; the guardian is a ~1.75 m statue.
const assets = [
  ["12-melee-weapons/browser-download-20261208T055054.903540979Z-89-Meshy_AI_builder_hammer_prop_lowpoly_20261101_texture.glb", "shared_tool_hammer_builder", 0.7, "hero_prop", 1024],
  ["13-ranged-shields/browser-download-20261208T034148.539025432Z-28-Meshy_AI_Create_one_standalone_Crossbow_closely_20260908_texture.glb", "shared_weapon_crossbow_a", 0.5, "hero_prop", 1024],
  ["16-trees-vegetation/browser-download-20261208T221758.060647592Z-51-Meshy_AI_ps1_realistic_birch_tree_20261108_texture.glb", "over_tree_birch_a", 7, "tree", 1024],
  ["05-mammals-wildlife/browser-download-20261208T152302.212753110Z-14-Meshy_AI_Low_Poly_Wolf_Model_20261014_animate.glb", "shared_mob_wolf_a", 1, "creature", 1024],
  ["01-player-characters/browser-download-20261208T131159.733179552Z-27-Meshy_AI_Mossmound_Guardian_20261113_texture.glb", "shared_npc_guardian_mossmound", 3, "hero_character", 1024],
  ["18-rocks-cliffs-crystals/browser-download-20261208T232256.819693864Z-20-Meshy_AI_Weathered_Stone_Boulder_20261014_texture.glb", "over_rock_boulder_weathered", 1.5, "rock", 1024],
  ["07-bosses-elites/browser-download-20261208T104920.971370150Z-14-Meshy_AI_Ironclad_Orc_Warlord_20261117_animate.glb", "shared_boss_warlord_ironclad", 1, "boss", 1024],
  ["24-containers-props/browser-download-20261208T065549.674828205Z-40-Meshy_AI_Druml_20250617_texture.glb", "shared_prop_drum_a", 0.6, "hero_prop", 1024],
];
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const maxDimOverride = process.argv.find((a) => a.startsWith("--maxdim="))?.slice(9);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const imageDecoder = async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
async function packedImage(bytes, key, maxDim = 2048) {
  const png = await sharp(bytes).resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  return encodeToKTX2(new Uint8Array(png), {
    isUASTC: false, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 255,
    imageDecoder,
  });
}
function bounds(doc) {
  const lo = [Infinity, Infinity, Infinity];
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const p = prim.getAttribute("POSITION");
    for (let i = 0; i < p.getCount(); i++) { const v = p.getElement(i, [0, 0, 0]); for (let k = 0; k < 3; k++) lo[k] = Math.min(lo[k], v[k]); }
  }
  return lo;
}
async function build(src, name, scale, lodRatio = null, packTextures = true, maxDim = 2048) {
  const doc = await io.read(src);
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  // The wolf's single clip is an Unreal take named "Armature|Unreal Take|baselayer"
  // (1.00 s gait cycle). The game looks clips up by name (Walk/Run/Idle/Attack/Death),
  // so rename it to Walk: Run falls back to Walk, and a missing clip holds the
  // last pose instead of crashing (engine/models.ts pose()). Idle/Attack/Death
  // have no clip on this model — recorded as a gap, not built here.
  if (name === "shared_mob_wolf_a") {
    for (const anim of root.listAnimations()) {
      if (anim.getName() === "Armature|Unreal Take|baselayer") anim.setName("Walk");
    }
  }
  const lo = bounds(doc);
  for (const node of scene.listChildren()) {
    node.setScale(node.getScale().map((v) => v * scale));
    const t = node.getTranslation();
    node.setTranslation([t[0], t[1] - lo[1] * scale, t[2]]);
  }
  if (packTextures) for (const tex of root.listTextures()) tex.setImage(await packedImage(Buffer.from(tex.getImage()), `${name}-${tex.getName()}`, maxDim)).setMimeType("image/ktx2");
  if (lodRatio) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: lodRatio, error: 0.01 }));
  await doc.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  doc.createExtension(KHRMeshQuantization).setRequired(false);
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  const dst = join(outDir, `${name}.glb`);
  await io.write(dst, doc);
  console.log(`${name}: ${statSync(src).size} -> ${statSync(dst).size}`);
  return dst;
}

for (const [relative, name, scale, cls, maxDim] of assets.filter((a) => !only || a[1] === only)) {
  const src = join(source, relative);
  await build(src, name, scale, null, true, maxDimOverride ? Number(maxDimOverride) : maxDim);
}
