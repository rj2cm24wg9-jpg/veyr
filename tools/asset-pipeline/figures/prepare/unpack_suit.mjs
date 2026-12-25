// A shipped suit of armour (shared_armour_bk_a, shared_armour_steel_a) with its KTX2 coats back as PNG and no compression, for close_fists.py.
// node prepare/unpack_suit.mjs <suit.glb> <out.glb>      (from tools/asset-pipeline, after npm ci there and in web/)
import { createRequire } from "node:module"; import { readFileSync } from "node:fs";
const require = createRequire(new URL("../../package.json", import.meta.url)), dyn = async (m) => import(require.resolve(m));
const { NodeIO } = await dyn("@gltf-transform/core"), { ALL_EXTENSIONS } = await dyn("@gltf-transform/extensions"), { dequantize } = await dyn("@gltf-transform/functions"), { MeshoptDecoder } = await dyn("meshoptimizer"); const sharp = require("sharp");
const W = new URL("../../../../web/node_modules/three/examples/jsm/libs/basis", import.meta.url).pathname, m = { exports: {} }; new Function("module", "exports", "require", "__dirname", "__filename", readFileSync(W + "/basis_transcoder.js", "utf8") + "\nmodule.exports=BASIS;")(m, m.exports, createRequire(import.meta.url), W, W + "/basis_transcoder.js");
const B = await m.exports({ wasmBinary: readFileSync(W + "/basis_transcoder.wasm") }); B.initializeBasis(); await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder }), doc = await io.read(process.argv[2]);
for (const t of doc.getRoot().listTextures()) { const k = new B.KTX2File(new Uint8Array(t.getImage())); const w = k.getWidth(), h = k.getHeight(); k.startTranscoding(); const n = k.getImageTranscodedSizeInBytes(0, 0, 0, 13), d = new Uint8Array(n); console.log(t.getName(), w, h, k.transcodeImage(d, 0, 0, 0, 13, 0, -1, -1)); k.close(); k.delete();
  t.setImage(new Uint8Array(await sharp(Buffer.from(d), { raw: { width: w, height: h, channels: 4 } }).removeAlpha().png().toBuffer())).setMimeType("image/png"); }
await doc.transform(dequantize()); for (const e of doc.getRoot().listExtensionsUsed()) e.dispose(); await io.write(process.argv[3], doc);
