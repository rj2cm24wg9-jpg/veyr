// Impostor builder (tools/asset-pipeline).
//   node impostor.mjs <blender-stage.glb> <out-impostor.glb> [--size px] [--samples n]
// Renders one Cycles-CPU front view of the BLENDER-stage file (its textures are
// still JPEG/PNG — the KTX2 final cannot be read by Blender) via
// blender_impostor.py, then builds a 2-triangle billboard GLB: plane sized to the
// model's bounds, base at y = 0, the render as a UASTC KTX2 texture, alpha MASK.
// Validates with validate.mjs and exits non-zero on failure.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { NodeIO, Document } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, quantize } from "@gltf-transform/functions";
import { encodeToKTX2 } from "ktx2-encoder";
import { MeshoptEncoder } from "meshoptimizer";

const HERE = dirname(fileURLToPath(import.meta.url));
const BLENDER = process.env.BLENDER_BIN ?? "/home/hatch/workspace/tools/blender/blender";
const arg = (k, d) => { const eq = process.argv.find((x) => x.startsWith(`--${k}=`)); if (eq) return eq.slice(k.length + 3); const i = process.argv.indexOf(`--${k}`); if (i >= 0 && process.argv[i + 1] !== undefined && !process.argv[i + 1].startsWith("--")) return process.argv[i + 1]; return d; };
const [src, dst] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!src || !dst) { console.log("usage: node impostor.mjs <blender-stage.glb> <out-impostor.glb> [--size px] [--samples n]"); process.exit(2); }
const size = Number(arg("size", "512"));
const samples = Number(arg("samples", "16"));

mkdirSync(join(HERE, ".staging"), { recursive: true });
const stage = mkdtempSync(join(HERE, ".staging", "veyr-impostor-"));
const png = join(stage, "impostor.png");
console.log(`RENDER ${src} -> ${png} (${size}px, ${samples} samples, Cycles CPU)`);
execFileSync(BLENDER, ["--background", "--python", join(HERE, "blender_impostor.py"), "--", src, png, String(size), String(samples)], { encoding: "utf8", timeout: 900000 });

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await MeshoptEncoder.ready;
// Bounds of the source model (already pivoted to y = 0 by optimize.mjs's sibling step;
// the Blender file keeps the source bounds, so recompute them here).
const srcDoc = await io.read(src);
let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (const mesh of srcDoc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
  const p = prim.getAttribute("POSITION");
  for (let i = 0; i < p.getCount(); i++) { const v = p.getElement(i, [0, 0, 0]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); } }
}
const w = Math.max(hi[0] - lo[0], 0.01), h = Math.max(hi[2] - lo[2], 0.01);
const y0 = lo[1];
console.log(`BOUNDS w=${w.toFixed(2)} h=${h.toFixed(2)} y0=${y0.toFixed(3)}`);

const imageDecoder = async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
const ktx2 = await encodeToKTX2(new Uint8Array(readFileSync(png)), {
  isUASTC: true, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 255, imageDecoder,
});

const doc = new Document();
const buffer = doc.createBuffer();
const pos = doc.createAccessor().setType("VEC3").setArray(new Float32Array([-w / 2, 0, 0, w / 2, 0, 0, w / 2, h, 0, -w / 2, h, 0])).setBuffer(buffer);
const uv = doc.createAccessor().setType("VEC2").setArray(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0])).setBuffer(buffer);
const idx = doc.createAccessor().setType("SCALAR").setArray(new Uint16Array([0, 1, 2, 0, 2, 3])).setBuffer(buffer);
const tex = doc.createTexture().setImage(ktx2).setMimeType("image/ktx2");
const mat = doc.createMaterial().setBaseColorTexture(tex).setAlphaMode("MASK").setAlphaCutoff(0.5).setDoubleSided(true);
const prim = doc.createPrimitive().setAttribute("POSITION", pos).setAttribute("TEXCOORD_0", uv).setIndices(idx).setMaterial(mat);
const mesh = doc.createMesh().addPrimitive(prim);
const node = doc.createNode().setMesh(mesh).setTranslation([0, y0, 0]);
doc.createScene().addChild(node);
await doc.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
doc.createExtension(KHRTextureBasisu).setRequired(true);
doc.createExtension(KHRMeshQuantization).setRequired(false);
doc.createExtension(EXTMeshoptCompression).setRequired(true);
await io.write(dst, doc);
console.log(`IMPOSTOR ${dst}: ${statSync(dst).size} bytes, 2 tris, ${w.toFixed(2)} x ${h.toFixed(2)} m`);
execFileSync("node", [join(HERE, "validate.mjs"), dst], { encoding: "utf8", stdio: "inherit" });
