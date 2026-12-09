// Builds the Gobkit mob bodies under public/models from the handover originals in Docs/art/handover/mobs:
// renamed to region_family_name_variant, colour atlas re-encoded PNG -> KTX2 (KHR_texture_basisu), nothing else changed.
// Rig, clips and geometry are the Gobkit originals (CC0-1.0, https://gobkit.com/freebies).
//   node scripts/build-mob-models.mjs
// Needs @gltf-transform/core, @gltf-transform/extensions, ktx2-encoder and sharp resolvable from this script
// (install them in a scratch directory and set NODE_PATH; they are build tools, not game dependencies).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { ktx2 } from "ktx2-encoder/gltf-transform";
import sharp from "sharp";
import { readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(web, "..", "Docs/art/handover/mobs");
// handover file -> public/models name (region_family_name_variant)
export const MOB_BODIES = {
  "boarhelmspearman.glb": "shared_mob_boarhelmspearman_a",
  "orcshieldbearer.glb": "shared_mob_orcshieldbearer_a",
  "werewolfcaptain.glb": "shared_mob_werewolfcaptain_a",
  "wolfqueen.glb": "shared_mob_wolfqueen_a",
  "gobkit_bloodiron_knight_01.glb": "shared_mob_bloodironknight_a",
  "gobkit_sheet_ghost_01.glb": "shared_mob_sheetghost_a",
  "gobkit_stitched_brute_01.glb": "shared_mob_stitchedbrute_a",
  "gobkit_tomb_mummy_01.glb": "shared_mob_tombmummy_a",
  "gobkit_minion_a01.glb": "shared_mob_minion_a",
};
const imageDecoder = async (buf) => {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of readdirSync(src).filter((x) => x.endsWith(".glb")).sort()) {
  const out = join(web, "public/models", `${MOB_BODIES[f]}.glb`);
  const doc = await io.read(join(src, f));
  await doc.transform(ktx2({ isUASTC: false, generateMipmap: true, enableDebug: false, imageDecoder }));
  await io.write(out, doc);
  console.log(`${f} -> ${MOB_BODIES[f]}.glb ${statSync(join(src, f)).size} -> ${statSync(out).size} bytes`);
}
