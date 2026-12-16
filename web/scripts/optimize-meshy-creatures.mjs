// One-shot MESHY creatures Batch A importer. Run from the worktree root:
//   node web/scripts/optimize-meshy-creatures.mjs [--only=<shipped-name>]
// Same pipeline as MESHY-19 (optimize-meshy19.mjs): textures downscaled and
// re-encoded KTX2 (ETC1S), Meshopt + quantisation, pivoted to y=0, scaled to
// metres. The source files are outside the repository and are never modified.
// Decimated inputs (raider/rat/caiman) are Blender outputs in
// hidden_files/sidechat-3-creatures/ — decimation-proof ratios were verified
// 12 Dec 2026 (raider 0.38 -> 11,950 tris, guardian 0.27 -> 34,952 tris,
// both under gate; textures byte-identical through the round-trip).
// Clip handling: the game looks clips up by name (Walk/Run/Gallop/Idle/Attack/
// Death), so Meshy clip names are renamed here and unused clips dropped.
// The rat's single clip is the same Unreal take the MESHY-19 wolf renamed Walk.
// yOffset (8th asset field, GLB metres) is a post-pivot lift applied after the
// POSITION-Y pivot: the rat's armature rotates -90 deg X, so its feet sit at
// local Z min, not POSITION Y min — the pivot leaves its evaluated bind-pose
// base 1 mm below the origin, which fit() would magnify to a 10 cm sink at
// 0.4 m. yOffset +0.001 puts the base at y=0 (verified in Blender, 12 Dec).
// The fox's bind pose floats 10 cm (leap pose) but its Walk/Gallop paws plant
// within ~2 cm of the ground, so it needs no offset; the raider's Walking
// base is +6 mm, also fine.
// The raider keeps its Meshy names; mobs.ts maps them via CLIP_ALIAS instead.
// Tool installs live at ~/workspace/tools/meshy-opt/ (durable).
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
const proofDir = join(repo, "..", "goals/veyrmarch-game-keep-improving-it/hidden_files/sidechat-3-creatures");
const outDir = join(repo, "web/public/models");
const tmpDir = "/tmp/meshy-creatures-opt";
mkdirSync(tmpDir, { recursive: true });

// [src, shipped name, scale, class, max texture px, clip renames, clips to keep]
// Scales: skinned models are fitted to cfg.height at runtime (engine/models.ts
// fit()), so they stay at scale 1 — except the pathfinder, whose gob path
// (groundActor) does not rescale: its evaluated (bind-pose) height is 1.571 m,
// bandit is 1.8 m, so scale 1.15. The boar is static (fit() is a no-op for
// unrigged models), so it is shipped already at the boar kind's 1.0 m:
// 0.58 m as authored -> scale 1.72.
// Absolute src paths (starting with /) are Blender-decimated scratch files.
const assets = [
  ["05-mammals-wildlife/browser-download-20261208T151851.560200980Z-12-Meshy_AI_Boar_in_Profile_20261205_texture.glb", "shared_mob_boar_a", 1.72, "creature", 1024, null, null],
  ["/decimation-proof/skeleton-raider-decimated.glb", "shared_mob_raider_a", 1, "creature", 1024, null, null],
  ["/batch-a/rat-decimated.glb", "shared_mob_rat_a", 1, "creature", 1024, { "Armature|Unreal Take|baselayer": "Walk" }, ["Walk"], 0.001],
  ["/batch-a/caiman-decimated.glb", "shared_mob_caiman_a", 1, "creature", 1024, null, null],
  ["00-unsorted/browser-download-20261208T152135.203423395Z-13-Meshy_AI_Amber_Fang_20261202_animate.glb", "shared_mob_amberfang_a", 1, "creature", 1024, { dog_walk: "Walk", dog_run: "Gallop", wolf_dead: "Death", leopard_skill_shuaiwei1: "Attack" }, ["Walk", "Gallop", "Death", "Attack"]],
  ["05-mammals-wildlife/browser-download-20261208T134612.325234608Z-32-Meshy_AI_Arctic_Pathfinder_20260925_animate.glb", "shared_mob_pathfinder_a", 1.15, "creature", 1024, { Walking: "Walk", Running: "Run", Dead: "Death" }, ["Walk", "Run", "Death"]],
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
async function build(src, name, scale, lodRatio = null, packTextures = true, maxDim = 2048, renames = null, keepClips = null, yOffset = 0) {
  const doc = await io.read(src);
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  if (renames) {
    for (const anim of root.listAnimations()) {
      const next = renames[anim.getName()];
      if (next) anim.setName(next);
    }
  }
  if (keepClips) {
    for (const anim of [...root.listAnimations()]) {
      if (!keepClips.includes(anim.getName())) anim.dispose();
    }
  }
  const lo = bounds(doc);
  for (const node of scene.listChildren()) {
    node.setScale(node.getScale().map((v) => v * scale));
    const t = node.getTranslation();
    node.setTranslation([t[0], t[1] - lo[1] * scale + yOffset, t[2]]);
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

for (const [relative, name, scale, cls, maxDim, renames, keepClips, yOffset = 0] of assets.filter((a) => !only || a[1] === only)) {
  const src = relative.startsWith("/") ? join(proofDir, relative.slice(1)) : join(source, relative);
  await build(src, name, scale, null, true, maxDimOverride ? Number(maxDimOverride) : maxDim, renames, keepClips, yOffset);
}
