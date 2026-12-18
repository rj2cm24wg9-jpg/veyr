// Builds the "Fantasy Creatures" bodies under public/models from the downloaded originals.
//   NODE_PATH=<dir with build tools>/node_modules node scripts/build-creature-models.mjs <originals-dir>
// Source: "Fantasy Creatures" by Daniel Gruginski, CC0-1.0,
// https://algumacoisaqq.itch.io/fantasy-creatures-wolf-giant-rat-spider-wasp-centipede
// (taken from the project's master asset library). Each file is renamed to region_family_name_variant and its
// PNG textures re-encoded to KTX2 (ETC1S) and geometry Meshopt-compressed. Rig and clips are unchanged. The hydra alone is simplified
// (meshoptimizer, skin-preserving) to fit the boss triangle budget.
// Needs @gltf-transform/core, extensions, functions, ktx2-encoder, meshoptimizer and sharp (build tools, not game deps).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { meshopt, simplify, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { ktx2 } from "ktx2-encoder/gltf-transform";
import sharp from "sharp";
import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = process.argv[2];
if (!src) { console.error("usage: node scripts/build-creature-models.mjs <originals-dir>"); process.exit(2); }
// original file -> [public/models name, simplify ratio or 0]
export const CREATURE_BODIES = {
  "bear.glb": ["shared_boss_hollowbear_a", 0],
  "broodmother.glb": ["shared_boss_broodmother_a", 0],
  "mammoth.glb": ["shared_boss_tuskgrave_a", 0],
  "ooze.glb": ["shared_boss_sumpmother_a", 0],
  "dragon.glb": ["shared_boss_ashwyrm_a", 0],
  "hydra.glb": ["shared_boss_hydra_a", 0.7],
  "spider.glb": ["shared_mob_cavespider_a", 0],
  "spiderling.glb": ["shared_mob_spiderling_a", 0],
  "bat.glb": ["shared_mob_cavebat_a", 0],
  "warg.glb": ["shared_mob_warg_a", 0],
  "zombiewolf.glb": ["shared_mob_rotwolf_a", 0],
};
const imageDecoder = async (buf) => {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
const tris = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
  .reduce((n, p) => n + (p.getIndices() ?? p.getAttribute("POSITION")).getCount() / 3, 0);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
for (const [f, [name, ratio]] of Object.entries(CREATURE_BODIES)) {
  const doc = await io.read(join(src, f));
  const before = tris(doc);
  if (ratio) {
    await MeshoptSimplifier.ready;
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002 }));
  }
  await MeshoptEncoder.ready;
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await doc.transform(ktx2({ isUASTC: false, generateMipmap: true, enableDebug: false, imageDecoder }));
  const out = join(web, "public/models", `${name}.glb`);
  await io.write(out, doc);
  console.log(`${f} -> ${name}.glb tris ${before} -> ${tris(doc)}, ${statSync(join(src, f)).size} -> ${statSync(out).size} bytes`);
}
