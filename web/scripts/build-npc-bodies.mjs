// NPC bodies from KayKit Adventurers 2.0 (CC0): writes web/public/models/shared_npc_<body>_a.glb (texture embedded as KTX2),
// the alternate colourways as web/public/textures/shared_atlas_<body>_<a-d>.ktx2, and the Rig_Medium clips as two mesh-free
// GLBs (shared_npc_anim_general.glb, shared_npc_anim_move.glb). Output is committed; CI does not run this.
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions ktx2-encoder pngjs   (all MIT)
//   node scripts/build-npc-bodies.mjs --src <dir holding Characters/ Textures/ Animations/ from adventurers-2.0>
// Needs ffmpeg on PATH (area-resize the atlas to 512 px; the swatches are flat gradients).
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { KHRTextureBasisu, KHRMeshQuantization } from "@gltf-transform/extensions";
import { prune, dedup, quantize } from "@gltf-transform/functions";
import { encodeToKTX2 } from "ktx2-encoder";
import { PNG } from "pngjs";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : undefined; };
const src = arg("src");
if (!src) throw new Error("--src <adventurers-2.0 dir> is required");
const BODIES = ["druid", "ranger", "engineer"];
const tmp = mkdtempSync(join(tmpdir(), "veyr-npc-"));
mkdirSync(join(web, "public/models"), { recursive: true });
mkdirSync(join(web, "public/textures"), { recursive: true });

async function ktx2(png, name) {
  const small = join(tmp, name + ".png");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-vf", "scale=512:512:flags=area", "-pix_fmt", "rgba", small]);
  return encodeToKTX2(new Uint8Array(readFileSync(small)), {
    isUASTC: false, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 255,
    imageDecoder: async (b) => { const p = PNG.sync.read(Buffer.from(b)); return { width: p.width, height: p.height, data: new Uint8ClampedArray(p.data) }; },
  });
}

const io = new NodeIO().registerExtensions([KHRTextureBasisu, KHRMeshQuantization]);
for (const body of BODIES) {
  const Name = body[0].toUpperCase() + body.slice(1);
  const doc = await io.read(join(src, "Characters", `${Name}.glb`));
  const [tex] = doc.getRoot().listTextures();
  if (doc.getRoot().listTextures().length !== 1) throw new Error(`${body}: expected one atlas`);
  tex.setImage(await ktx2(join(src, "Textures", `${body}_texture.png`), body)).setMimeType("image/ktx2");
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  await doc.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
  await io.write(join(web, "public/models", `shared_npc_${body}_a.glb`), doc);
  const ways = ["", "_alt_A", "_alt_B", "_alt_C"];
  for (let i = 0; i < ways.length; i++) writeFileSync(join(web, "public/textures", `shared_atlas_${body}_${"abcd"[i]}.ktx2`), await ktx2(join(src, "Textures", `${body}_texture${ways[i]}.png`), `${body}${i}`));
  console.log("wrote", body);
}
// clips only: the mannequin the clips were authored on is dropped, the bones they animate are found by name in each body
for (const [file, out] of [["Rig_Medium_General", "general"], ["Rig_Medium_MovementBasic", "move"]]) {
  const doc = await io.read(join(src, "Animations", `${file}.glb`));
  const root = doc.getRoot();
  for (const n of root.listNodes()) if (n.getMesh()) n.setMesh(null);
  for (const n of root.listNodes()) n.setSkin(null);
  for (const m of root.listMeshes()) m.dispose();
  for (const s of root.listSkins()) s.dispose();
  await doc.transform(prune());
  await io.write(join(web, "public/models", `shared_npc_anim_${out}.glb`), doc);
  console.log("wrote anim", out);
}
