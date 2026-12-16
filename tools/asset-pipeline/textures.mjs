// Standalone texture step (tools/asset-pipeline): JPG/PNG -> KTX2 for textures
// that ship on their own (e.g. ambientCG PBR sets staged for G-10 terrain work).
//   node textures.mjs <in.jpg> <out.ktx2> [--colour|--data] [--maxdim px]
// --colour: ETC1S sRGB (albedo / emissive). --data: UASTC linear (normal,
// roughness, AO, metalness). Mirrors optimize.mjs's encoding choices.
import { statSync } from "node:fs";
import sharp from "sharp";
import { encodeToKTX2 } from "ktx2-encoder";

const arg = (k, d) => { const eq = process.argv.find((x) => x.startsWith(`--${k}=`)); if (eq) return eq.slice(k.length + 3); const i = process.argv.indexOf(`--${k}`); if (i >= 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--")) return process.argv[i + 1]; return d; };
const [src, dst] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!src || !dst) { console.log("usage: node textures.mjs <in.jpg> <out.ktx2> [--colour|--data] [--maxdim px]"); process.exit(2); }
const colour = process.argv.includes("--colour");
const maxDim = Number(arg("maxdim", "1024"));
const imageDecoder = async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
const { readFileSync, writeFileSync } = await import("node:fs");
const png = await sharp(readFileSync(src)).resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true }).png().toBuffer();
const ktx2 = await encodeToKTX2(new Uint8Array(png), {
  isUASTC: !colour, generateMipmap: true, isSetKTX2SRGBTransferFunc: colour, qualityLevel: 255, imageDecoder,
});
writeFileSync(dst, ktx2);
console.log(`TEXTURE ${src} -> ${dst}: ${statSync(src).size} -> ${statSync(dst).size} bytes (${colour ? "ETC1S sRGB" : "UASTC linear"}, maxDim ${maxDim})`);
