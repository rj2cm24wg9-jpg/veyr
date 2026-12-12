// MESHY-ENV-01: build tree impostor GLBs from the Cycles renders
// (hidden_files/meshy-sidechat6/lods/*-impostor.png, made by render-impostor.py).
// Replicates the MESHY-19 birch impostor exactly: one quad in the XY plane,
// (-1,-1,0)..(1,1,0), 2 triangles, material alphaMode MASK + doubleSided,
// base-colour texture = the render KTX2-encoded, node scale = half the quad's
// in-game size with its base at y=0 (birch: scale 4, translation y 4).
// Run from the worktree root: node web/scripts/build-env01-impostors.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "/home/hatch/workspace/tools/meshy-opt/node_modules/sharp/dist/index.cjs";
import { NodeIO, Document } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/core/dist/index.js";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/extensions/dist/index.js";
import { dedup, meshopt, prune, quantize } from "/home/hatch/workspace/tools/meshy-opt/node_modules/@gltf-transform/functions/dist/index.js";
import { encodeToKTX2 } from "/home/hatch/workspace/tools/meshy-opt/node_modules/ktx2-encoder/dist/node/index.js";
import { MeshoptEncoder } from "/home/hatch/workspace/tools/meshy-opt/node_modules/meshoptimizer/index.js";

const repo = join(import.meta.dirname, "..", "..");
const lodsDir = join(repo, "..", "goals/veyrmarch-game-keep-improving-it/hidden_files/meshy-sidechat6/lods");
const outDir = join(repo, "web/public/models");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await MeshoptEncoder.ready;
const imageDecoder = async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};

async function build(pngPath, name, halfSize) {
  const png = readFileSync(pngPath);
  const ktx2 = await encodeToKTX2(new Uint8Array(png), {
    isUASTC: false, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 255, imageDecoder,
  });
  const doc = new Document();
  const buffer = doc.createBuffer();
  const tex = doc.createTexture(name).setImage(ktx2).setMimeType("image/ktx2");
  const mat = doc.createMaterial(`${name}-mat`).setAlphaMode("MASK").setDoubleSided(true).setBaseColorTexture(tex);
  const pos = doc.createAccessor().setType("VEC3").setArray(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0])).setBuffer(buffer);
  const uv = doc.createAccessor().setType("VEC2").setArray(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1])).setBuffer(buffer);
  const idx = doc.createAccessor().setType("SCALAR").setArray(new Uint16Array([0, 1, 2, 0, 2, 3])).setBuffer(buffer);
  const prim = doc.createPrimitive().setAttribute("POSITION", pos).setAttribute("TEXCOORD_0", uv).setIndices(idx).setMaterial(mat);
  const mesh = doc.createMesh(name).addPrimitive(prim);
  const node = doc.createNode(name).setMesh(mesh).setScale([halfSize, halfSize, halfSize]).setTranslation([0, halfSize, 0]);
  doc.createScene().addChild(node);
  await doc.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  doc.createExtension(KHRMeshQuantization).setRequired(false);
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  const dst = join(outDir, `${name}.glb`);
  await io.write(dst, doc);
  console.log(`${name}: ${readFileSync(dst).length} bytes`);
}

// [render png, shipped name, half-size of the quad in metres]
await build(join(lodsDir, "apple-impostor.png"), "over_tree_apple_a_impostor", 4.0);
await build(join(lodsDir, "verdant-impostor.png"), "over_tree_verdant_a_impostor", 4.3);
await build(join(lodsDir, "shrine-impostor.png"), "over_tree_shrine_a_impostor", 3.2);
