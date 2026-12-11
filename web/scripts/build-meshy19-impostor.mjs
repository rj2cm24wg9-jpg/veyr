// MESHY-19: the far impostor of the Meshy birch: two crossed alpha-tested quads carrying the tree drawn from the front and
// from the side, baked here by rasterising the original's triangles with its own colour texture (no renderer needed).
//   node scripts/build-meshy19-impostor.mjs <the birch original .glb>
// Needs the same build tools as build-meshy19-models.mjs. Writes public/models/over_tree_birch_a_impostor.glb.
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRTextureBasisu } from "@gltf-transform/extensions";
import { getBounds, quantize, reorder } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const H = 6.2; // metres: the same fit as build-meshy19-models.mjs
const W = 256, T = 512; // each view W x T texels, side by side in a 2W x T atlas
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const src = await io.read(process.argv[2]);
const scene = src.getRoot().listScenes()[0], b = getBounds(scene);
const s = H / (b.max[1] - b.min[1]), cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
const prim = src.getRoot().listMeshes()[0].listPrimitives()[0];
const pos = prim.getAttribute("POSITION"), uv = prim.getAttribute("TEXCOORD_0"), idx = prim.getIndices();
const tex = src.getRoot().listTextures()[0];
const { data: img, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const P = (i) => { const p = pos.getElement(i, []); return [(p[0] - cx) * s, (p[1] - b.min[1]) * s, (p[2] - cz) * s]; };
const half = Math.max(...[0, 2].map((k) => Math.max(Math.abs((b.min[k] - (k ? cz : cx)) * s), Math.abs((b.max[k] - (k ? cz : cx)) * s))));
const atlas = Buffer.alloc(2 * W * T * 4);
const depth = new Float32Array(2 * W * T).fill(-1e9);
const sample = (u, v) => { const x = Math.min(info.width - 1, Math.max(0, Math.floor(u * info.width))), y = Math.min(info.height - 1, Math.max(0, Math.floor(v * info.height))); const o = (y * info.width + x) * 4; return [img[o], img[o + 1], img[o + 2]]; };
for (let t = 0; t < idx.getCount(); t += 3) {
  const ids = [0, 1, 2].map((k) => idx.getScalar(t + k));
  const v = ids.map(P), uvs = ids.map((i) => uv.getElement(i, []));
  for (const [view, ax, dz] of [[0, 0, 2], [1, 2, 0]]) {
    // view 0 looks down -z (x across, y up); view 1 looks down -x (z across, y up)
    const sx = (p) => (view * W) + ((p[ax] / half) * 0.5 + 0.5) * (W - 1), sy = (p) => (1 - p[1] / H) * (T - 1);
    const q = v.map((p) => [sx(p), sy(p), p[dz] * (view ? -1 : 1)]);
    const minX = Math.max(view * W, Math.floor(Math.min(...q.map((a) => a[0])))), maxX = Math.min(view * W + W - 1, Math.ceil(Math.max(...q.map((a) => a[0]))));
    const minY = Math.max(0, Math.floor(Math.min(...q.map((a) => a[1])))), maxY = Math.min(T - 1, Math.ceil(Math.max(...q.map((a) => a[1]))));
    const den = (q[1][1] - q[2][1]) * (q[0][0] - q[2][0]) + (q[2][0] - q[1][0]) * (q[0][1] - q[2][1]);
    if (Math.abs(den) < 1e-9) continue;
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const l0 = ((q[1][1] - q[2][1]) * (x - q[2][0]) + (q[2][0] - q[1][0]) * (y - q[2][1])) / den;
      const l1 = ((q[2][1] - q[0][1]) * (x - q[2][0]) + (q[0][0] - q[2][0]) * (y - q[2][1])) / den;
      const l2 = 1 - l0 - l1;
      if (l0 < -0.01 || l1 < -0.01 || l2 < -0.01) continue;
      const z = l0 * q[0][2] + l1 * q[1][2] + l2 * q[2][2];
      const di = y * 2 * W + x;
      if (z <= depth[di]) continue;
      depth[di] = z;
      const c = sample(l0 * uvs[0][0] + l1 * uvs[1][0] + l2 * uvs[2][0], l0 * uvs[0][1] + l1 * uvs[1][1] + l2 * uvs[2][1]);
      atlas.set([c[0], c[1], c[2], 255], di * 4);
    }
  }
}
const png = await sharp(atlas, { raw: { width: 2 * W, height: T, channels: 4 } }).png().toBuffer();
// bleed the colour a few texels out so the alpha edge does not fringe dark when mip-mapped
const doc = new Document();
const buf = doc.createBuffer();
const t = doc.createTexture("birch_impostor").setImage(new Uint8Array(png)).setMimeType("image/png");
const mat = doc.createMaterial("birch_impostor").setBaseColorTexture(t).setAlphaMode("MASK").setAlphaCutoff(0.5).setDoubleSided(true).setRoughnessFactor(1).setMetallicFactor(0);
// two quads, crossed: x-across (facing z) and z-across (facing x)
const hw = half;
const quad = (name, corners, u0, u1) => {
  const p = doc.createAccessor().setType("VEC3").setArray(new Float32Array(corners.flat())).setBuffer(buf);
  const u = doc.createAccessor().setType("VEC2").setArray(new Float32Array([u0, 1, u1, 1, u1, 0, u0, 0])).setBuffer(buf);
  const i = doc.createAccessor().setType("SCALAR").setArray(new Uint16Array([0, 1, 2, 0, 2, 3])).setBuffer(buf);
  return doc.createPrimitive().setAttribute("POSITION", p).setAttribute("TEXCOORD_0", u).setIndices(i).setMaterial(mat);
};
const mesh = doc.createMesh("over_tree_birch_a_impostor")
  .addPrimitive(quad("a", [[-hw, 0, 0], [hw, 0, 0], [hw, H, 0], [-hw, H, 0]], 0, 0.5))
  .addPrimitive(quad("b", [[0, 0, hw], [0, 0, -hw], [0, H, -hw], [0, H, hw]], 0.5, 1));
doc.createScene().addChild(doc.createNode("over_tree_birch_a_impostor").setMesh(mesh));
const { encodeToKTX2 } = await import("ktx2-encoder");
const imageDecoder = async (b) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
t.setImage(await encodeToKTX2(t.getImage(), { isUASTC: false, isSetKTX2SRGBTransferFunc: true, generateMipmap: true, qualityLevel: 220, imageDecoder })).setMimeType("image/ktx2");
doc.createExtension(KHRTextureBasisu).setRequired(true);
await MeshoptEncoder.ready;
await doc.transform(reorder({ encoder: MeshoptEncoder, target: "size" }), quantize({ pattern: /^TEXCOORD_\d$/, quantizeTexcoord: 12 })); // positions stay float32 (see build-meshy19-models.mjs)
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
const out = join(web, "public/models/over_tree_birch_a_impostor.glb");
await io.write(out, doc);
await sharp(png).toFile(join(process.argv[3] ?? ".", "birch_impostor_atlas.png")).catch(() => {});
console.log(`over_tree_birch_a_impostor.glb ${statSync(out).size} bytes`);
