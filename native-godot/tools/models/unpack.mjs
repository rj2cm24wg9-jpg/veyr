// Unpacks the browser game's models so Blender can read them: Meshopt and quantisation out, KTX2 pictures into PNG.
//   node unpack.mjs OUTDIR file.glb ...
// Needs, in the folder it is run from: `npm install @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
// meshoptimizer pngjs`, and three's basis_transcoder.js and .wasm beside this file, the first renamed to .cjs.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dequantize, dedup, prune } from "@gltf-transform/functions";
import { MeshoptDecoder } from "meshoptimizer";
import { PNG } from "pngjs";

const here = dirname(fileURLToPath(import.meta.url));
const BASIS = createRequire(import.meta.url)("./basis_transcoder.cjs");
const basis = await new Promise((done) => {
  BASIS({ wasmBinary: readFileSync(join(here, "basis_transcoder.wasm")) }).then((m) => { m.initializeBasis(); done({ m }); });
});

function png(data) {
  const file = new basis.m.KTX2File(data);
  if (!file.isValid() || !file.startTranscoding()) throw new Error("bad KTX2");
  const w = file.getWidth(), h = file.getHeight(), RGBA32 = 13;
  const pixels = new Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, RGBA32));
  if (!file.transcodeImage(pixels, 0, 0, 0, RGBA32, 0, -1, -1)) throw new Error("transcode failed");
  file.close();
  file.delete();
  const out = new PNG({ width: w, height: h });
  out.data = Buffer.from(pixels);
  return PNG.sync.write(out);
}

const [out, ...files] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
for (const file of files) {
  const doc = await io.read(file);
  for (const t of doc.getRoot().listTextures()) if (t.getMimeType() === "image/ktx2") t.setImage(png(t.getImage())).setMimeType("image/png").setURI("");
  for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|basisu/i.test(e.extensionName)) e.dispose();
  await doc.transform(dequantize(), dedup(), prune({ keepAttributes: true }));
  await io.write(join(out, basename(file)), doc);
  const r = doc.getRoot();
  console.log(basename(file), "| clips:", r.listAnimations().map((a) => a.getName()).join(" ") || "none", "| pictures:", r.listTextures().map((t) => `${t.getMimeType()} ${t.getSize()?.join("x")}`).join(", "));
}
