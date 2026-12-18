// Gobkit foes from the Drive asset library (CC0-1.0): re-encodes each body's PNG colour atlas to KTX2 (ETC1S) and
// writes web/public/models/shared_mob_<key>_a.glb. Rig, clips and geometry are left as they are, the same treatment
// as the nine bodies already shipped (play/gobkit.ts stands and scales them at load).
//   node gobkit-mobs.mjs --src <dir holding the catalogue's gobkit_*.glb>
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { KHRTextureBasisu } from "@gltf-transform/extensions";
import { encodeToKTX2 } from "ktx2-encoder";

const out = join(dirname(fileURLToPath(import.meta.url)), "../../web/public/models");
const i = process.argv.indexOf("--src");
const src = i > 0 ? process.argv[i + 1] : undefined;
if (!src) throw new Error("--src <dir> is required");
/** catalogue filename (without gobkit_ and .glb) -> shipped key */
export const BODIES = [
  "orclegionary", "orcironguard", "orcchainbrute",
  "bloodirongrunt", "bloodironhalberdier", "cleaverbutcher",
  "bloodironshieldwall", "bloodironjuggernaut",
  ["minion_b01", "minion_b"], ["minion_c01", "minion_c"], ["minion_d01", "minion_d"],
].map((b) => (typeof b === "string" ? [b, b] : b));

const imageDecoder = async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
const io = new NodeIO().registerExtensions([KHRTextureBasisu]);
for (const [file, key] of BODIES) {
  const doc = await io.read(join(src, `gobkit_${file}.glb`));
  const textures = doc.getRoot().listTextures();
  if (textures.length !== 1) throw new Error(`${file}: expected one atlas, found ${textures.length}`);
  const [tex] = textures;
  const png = await sharp(Buffer.from(tex.getImage())).png().toBuffer();
  const meta = await sharp(png).metadata();
  const ktx = await encodeToKTX2(new Uint8Array(png), { isUASTC: false, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 255, imageDecoder });
  tex.setImage(ktx).setMimeType("image/ktx2");
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  await io.write(join(out, `shared_mob_${key}_a.glb`), doc);
  console.log(`wrote shared_mob_${key}_a.glb  atlas ${meta.width}x${meta.height} -> KTX2 ${ktx.byteLength} B`);
}
