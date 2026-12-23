// Puts the textures back on the animated boar, crocodile, hound and skeleton raider, then compresses them for the game.
//   (cd ../tools/asset-pipeline && npm ci)
//   node scripts/beasts/coat.mjs <dir>/shared_mob_caiman_a.glb <dir>/caiman_coat.png
//   blender --background --python scripts/beasts/animate.py -- <dir of the still .glb files> <stage>
//   (hound and raider: coat.mjs for amberfang_coat.png, then foes.py instead of animate.py; bandit and warlord: men.py; the three outlaws: outlaws.py)
//   node scripts/beasts/pack.mjs <dir of the still .glb files> <stage> public/models [boar,caiman,hound,raider,bandit,warlord,ragged,cutthroat,packman]
// The still files are in git history: git show 69c8a5a0:web/public/models/shared_mob_boar_a.glb
import { createRequire } from "node:module";
import { existsSync, readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";

const req = createRequire(new URL("../../../tools/asset-pipeline/package.json", import.meta.url));
const load = (name) => import(pathToFileURL(req.resolve(name)).href);
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS, KHRTextureBasisu } = await load("@gltf-transform/extensions");
const { dedup, meshopt, prune, resample, simplify, weld } = await load("@gltf-transform/functions");
const { encodeToKTX2 } = await import(new URL("../../../tools/asset-pipeline/node_modules/ktx2-encoder/dist/node/index.js", import.meta.url).href);
const sharp = (await load("sharp")).default;
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = await load("meshoptimizer");
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const [still, stage, out, only] = process.argv.slice(2);
// the shipped name, how far Low is reduced, a repainted coat if it has one, and how far the body itself is reduced
const BEASTS = {
  boar: { ratio: 0.42, error: 0.02 },
  caiman: {},
  hound: { file: "shared_mob_amberfang_a", ratio: 0.48, error: 0.03, coat: "hound_coat.png" },
  raider: {},
  bandit: { file: "shared_mob_pathfinder_a", coat: "bandit_coat.png" },
  warlord: { file: "shared_boss_warlord_ironclad" },
  ragged: { file: "shared_mob_outlaw_ragged_a", coat: "ragged_coat.png", full: 0.3 },
  cutthroat: { file: "shared_mob_outlaw_cutthroat_a", coat: "cutthroat_coat.png" },
  packman: { file: "shared_mob_outlaw_packman_a", coat: "packman_coat.png" },
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

const decoded = async (b) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };

const ktx2 = (png) => encodeToKTX2(new Uint8Array(png), { isUASTC: false, generateMipmap: true, qualityLevel: 200, compressionLevel: 2, imageDecoder: decoded });

for (const [name, { file: ship = `shared_mob_${name}_a`, ratio, error, coat: painted, full }] of Object.entries(BEASTS)) {
  if (only && !only.split(",").includes(name)) continue;
  const was = (await io.read(`${still}/${ship}.glb`)).getRoot().listMaterials()[0];
  for (const lod of ["", "_lod1"]) {
    const own = lod && existsSync(`${stage}/${name}_lod1.glb`); // all but the boar and the hound bring their own light mesh and texture
    const doc = await io.read(own ? `${stage}/${name}_lod1.glb` : `${stage}/${name}.glb`);
    doc.createExtension(KHRTextureBasisu).setRequired(true);
    const picture = (t) => t && doc.createTexture(t.getName()).setMimeType(t.getMimeType()).setImage(t.getImage());
    const coat = doc.createMaterial(name).setDoubleSided(was.getDoubleSided()).setMetallicFactor(was.getMetallicFactor()).setRoughnessFactor(was.getRoughnessFactor());
    coat.setBaseColorTexture(picture(was.getBaseColorTexture()));
    if (own) coat.getBaseColorTexture().setMimeType("image/ktx2").setImage(await ktx2(readFileSync(`${stage}/${name}_light.png`)));
    if (painted && !own) coat.getBaseColorTexture().setMimeType("image/ktx2").setImage(await ktx2(await sharp(`${stage}/${painted}`).resize(lod ? 512 : 1024).png().toBuffer()));
    // Low goes without the second texture: half the memory, and the game sets a matt finish there anyway
    if (!lod) coat.setMetallicRoughnessTexture(picture(was.getMetallicRoughnessTexture()));
    if (lod || !was.getMetallicRoughnessTexture()) coat.setMetallicFactor(0).setRoughnessFactor(0.9);
    const mesh = doc.getRoot().listMeshes();
    if (mesh.length !== 1) throw new Error(`${name}${lod}: ${mesh.length} meshes`);
    for (const p of mesh[0].listPrimitives()) p.setMaterial(coat);
    // meshoptimizer keeps texture seams whole, where Blender's decimate would crack them
    if (full && !lod) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: full, error: 0.02 }));
    if (lod && !own) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error }));
    await doc.transform(resample(), dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
    // listed as used, not required, like the other shipped creatures: three reads it either way
    doc.getRoot().listExtensionsUsed().find((e) => e.extensionName === "KHR_mesh_quantization")?.setRequired(false);
    const file = `${out}/${ship}${lod}.glb`;
    await io.write(file, doc);
    const tris = mesh[0].listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
    console.log(file, tris, "triangles", Math.round(statSync(file).size / 1024), "KB", doc.getRoot().listAnimations().map((a) => a.getName()).join(" "));
  }
}
