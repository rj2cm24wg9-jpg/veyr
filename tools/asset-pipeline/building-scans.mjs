// Step 2 of building-scans.py: its pngs to web/public/textures/shared_texture_<name>_{color_512,color_1024,relief_512}.ktx2
//   node tools/asset-pipeline/building-scans.mjs OUT web/public/textures
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
const R = createRequire(import.meta.url);
const sharp = R("sharp");
const { encodeToKTX2 } = await import("ktx2-encoder");
const [src, dst] = process.argv.slice(2);
const imageDecoder = async (b) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
let sum = 0;
for (const f of readdirSync(src).filter((f) => /_(color|relief)\.png$/.test(f))) {
  const colour = f.includes("_color");
  for (const px of colour ? [512, 1024] : [512]) {
    // compressed textures cannot be flipped as they are uploaded, so they are stored bottom row first
    const png = await sharp(src + "/" + f).flip().resize(px, px).png().toBuffer();
    const o = await encodeToKTX2(new Uint8Array(png), { isUASTC: !colour, generateMipmap: true, isSetKTX2SRGBTransferFunc: colour, isPerceptual: colour, qualityLevel: 200, compressionLevel: 2, needSupercompression: true, enableRDO: !colour, rdoQualityLevel: 1.5, imageDecoder });
    const name = `shared_texture_${f.replace(".png", "")}_${px}.ktx2`;
    writeFileSync(dst + "/" + name, o); sum += o.length; console.log(name, o.length);
  }
}
console.log("total", sum);
