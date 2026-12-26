// One picture as KTX2: ETC1S for colour and shine, UASTC for normals.
import sharp from "sharp";
import { encodeToKTX2 } from "ktx2-encoder";

/** `colour` marks it as a picture of colours; anything else is numbers, which the game must read as they are. */
export async function ktx(bytes, size, { colour = false, uastc = false }) {
  const imageDecoder = async (b) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
  const png = await sharp(bytes).resize(size, size, { kernel: "lanczos3" }).png().toBuffer();
  return encodeToKTX2(new Uint8Array(png), { isUASTC: uastc, generateMipmap: true, isSetKTX2SRGBTransferFunc: colour, isPerceptual: colour, qualityLevel: 230, compressionLevel: 2, needSupercompression: uastc, enableRDO: uastc, rdoQualityLevel: 1.4, imageDecoder });
}
