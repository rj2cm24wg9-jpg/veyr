// Writes the colour texture inside a shipped .glb as a PNG, for Blender, which cannot read KTX2.
//   node scripts/beasts/coat.mjs <in.glb> <out.png>
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const req = createRequire(new URL("../../../tools/asset-pipeline/package.json", import.meta.url));
const sharp = (await import(pathToFileURL(req.resolve("sharp")).href)).default;
const lib = new URL("../../node_modules/three/examples/jsm/libs/basis/", import.meta.url);
// the transcoder is a plain script: run it as a function so that this module's own scope stays clean
const BASIS = new Function("require", "__dirname", "__filename", `${readFileSync(new URL("basis_transcoder.js", lib), "utf8")}; return BASIS;`)(req, ".", "basis_transcoder.js");
const basis = await BASIS({ wasmBinary: readFileSync(new URL("basis_transcoder.wasm", lib)) });
basis.initializeBasis();

const [src, dst] = process.argv.slice(2);
const b = readFileSync(src), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n));
const tex = j.textures[j.materials[0].pbrMetallicRoughness.baseColorTexture.index].extensions.KHR_texture_basisu.source;
const view = j.bufferViews[j.images[tex].bufferView], at = 28 + n + (view.byteOffset ?? 0);
const file = new basis.KTX2File(new Uint8Array(b.subarray(at, at + view.byteLength)));
if (!file.isValid() || !file.startTranscoding()) throw new Error("not a readable KTX2");
const RGBA32 = 13, width = file.getWidth(), height = file.getHeight();
const px = new Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, RGBA32));
if (!file.transcodeImage(px, 0, 0, 0, RGBA32, 0, -1, -1)) throw new Error("transcode failed");
await sharp(px, { raw: { width, height, channels: 4 } }).removeAlpha().png().toFile(dst);
console.log(dst, width, height);
