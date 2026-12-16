// Puts the source file's material and KTX2 texture (byte-for-byte) on the Blender-straightened mesh, then
// packs it like the source (quantised, Meshopt). Usage: node reattach.mjs source.glb blender.glb out.glb
import { createRequire } from "node:module";
const require = createRequire(process.env.GLTF_TOOLS ?? import.meta.url);
const { NodeIO } = require("@gltf-transform/core");
const { ALL_EXTENSIONS, KHRTextureBasisu, EXTMeshoptCompression } = require("@gltf-transform/extensions");
const { dedup, prune, quantize, reorder, weld } = require("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptDecoder } = require("meshoptimizer");
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const [src, mid, out] = process.argv.slice(2);
const a = await io.read(src), b = await io.read(mid);
const am = a.getRoot().listMaterials()[0], at = am.getBaseColorTexture(), ai = am.getBaseColorTextureInfo();
const bm = b.getRoot().listMaterials()[0];
const tex = b.createTexture(at.getName()).setImage(at.getImage()).setMimeType("image/ktx2");
bm.setName(am.getName()).setBaseColorTexture(tex).setBaseColorFactor(am.getBaseColorFactor()).setRoughnessFactor(am.getRoughnessFactor()).setMetallicFactor(am.getMetallicFactor()).setDoubleSided(am.getDoubleSided());
bm.getBaseColorTextureInfo().setMagFilter(ai.getMagFilter()).setMinFilter(ai.getMinFilter()).setWrapS(ai.getWrapS()).setWrapT(ai.getWrapT());
await b.transform(weld(), dedup(), prune(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(NORMAL|TEXCOORD)/, quantizeNormal: 10, quantizeTexcoord: 12 }));
b.createExtension(KHRTextureBasisu).setRequired(true);
b.createExtension(EXTMeshoptCompression).setRequired(true);
await io.write(out, b);
const c = await io.read(out), p = c.getRoot().listMeshes()[0].listPrimitives()[0];
const same = Buffer.compare(Buffer.from(c.getRoot().listTextures()[0].getImage()), Buffer.from(at.getImage())) === 0;
const pos = p.getAttribute("POSITION");
console.log(JSON.stringify({ tris: p.getIndices().getCount() / 3, verts: pos.getCount(), min: pos.getMin([]), max: pos.getMax([]), textureIdentical: same, ext: c.getRoot().listExtensionsUsed().map((e) => e.extensionName) }));
