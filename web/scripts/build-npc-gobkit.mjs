// NPC bodies from the Gobkit freebies (CC0-1.0): reads the five rigged humanoid GLBs in a source dir and writes
// web/public/models/shared_npc_<key>_a.glb, each rescaled to metres (the files arrive ~0.15 m tall; the root node is
// scaled so the skinned bind pose stands `height` m high) with its PNG atlas re-encoded to KTX2 (ETC1S) and embedded.
// Output is committed; CI does not run this.
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions ktx2-encoder pngjs   (all MIT)
//   node scripts/build-npc-gobkit.mjs --src <dir holding gobkit_*_01.glb>   (Docs/art/handover/npc on muse/artwork-handover-assets)
// Needs ffmpeg on PATH only when an atlas is wider than 512 px.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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
if (!src) throw new Error("--src <dir with gobkit_*_01.glb> is required");
/** source file -> shipped name, and the height (m) the bind pose is baked to (the game refits to each person's own height) */
const BODIES = [
  ["gobkit_footman_01", "footman", 1.7],
  ["gobkit_knight_captain_01", "captain", 1.8],
  ["gobkit_market_vendor_01", "vendor", 1.65],
  ["gobkit_peasant_militia_01", "militia", 1.7],
  ["gobkit_shepherd_01", "shepherd", 1.7],
];
const tmp = mkdtempSync(join(tmpdir(), "veyr-gob-"));
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

/** height (m) of the skinned bind pose: vertices through joint world matrix x inverse bind, as the GPU does */
function skinnedHeight(doc) {
  let lo = Infinity, hi = -Infinity;
  doc.getRoot().listScenes()[0].traverse((n) => {
    const sk = n.getSkin();
    if (!n.getMesh() || !sk) return;
    const ibm = sk.getInverseBindMatrices();
    const jm = sk.listJoints().map((j, i) => mul(j.getWorldMatrix(), ibm.getElement(i, new Array(16))));
    for (const p of n.getMesh().listPrimitives()) {
      const P = p.getAttribute("POSITION"), J = p.getAttribute("JOINTS_0"), W = p.getAttribute("WEIGHTS_0");
      for (let i = 0; i < P.getCount(); i++) {
        const v = P.getElement(i, [0, 0, 0]), ji = J.getElement(i, [0, 0, 0, 0]), wi = W.getElement(i, [0, 0, 0, 0]);
        let y = 0;
        for (let k = 0; k < 4; k++) if (wi[k]) { const m = jm[ji[k]]; y += wi[k] * (m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]); }
        lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
    }
  });
  return { lo, height: hi - Math.min(0, lo) };
}

/**
 * The files carry seven face blendshapes (lid, angry, happy, smile, close, robot, small) that no clip drives, each a
 * full-size copy of the mesh. Fold the authored default weights (the vendor smiles, the shepherd's eyes are shut)
 * into the base mesh and drop the targets: about 70% of the file.
 */
function bakeMorphs(doc) {
  for (const mesh of doc.getRoot().listMeshes()) {
    const w = mesh.getWeights();
    for (const prim of mesh.listPrimitives()) {
      prim.listTargets().forEach((t, i) => {
        if (!w[i]) return;
        for (const sem of ["POSITION", "NORMAL"]) {
          const base = prim.getAttribute(sem), delta = t.getAttribute(sem);
          if (!base || !delta) continue;
          const a = [0, 0, 0], b = [0, 0, 0];
          for (let v = 0; v < base.getCount(); v++) {
            base.getElement(v, a); delta.getElement(v, b);
            base.setElement(v, [a[0] + w[i] * b[0], a[1] + w[i] * b[1], a[2] + w[i] * b[2]]);
          }
        }
      });
      for (const t of prim.listTargets()) { prim.removeTarget(t); t.dispose(); }
    }
    mesh.setWeights([]);
  }
}

async function ktx2(png, name) {
  const wide = PNG.sync.read(Buffer.from(png)).width;
  let bytes = png;
  if (wide > 512) {
    const a = join(tmp, name + "-src.png"), b = join(tmp, name + ".png");
    writeFileSync(a, png);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", a, "-vf", "scale=512:512:flags=area", "-pix_fmt", "rgba", b]);
    bytes = readFileSync(b);
  }
  return encodeToKTX2(new Uint8Array(bytes), {
    isUASTC: false, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, qualityLevel: 255,
    imageDecoder: async (d) => { const p = PNG.sync.read(Buffer.from(d)); return { width: p.width, height: p.height, data: new Uint8ClampedArray(p.data) }; },
  });
}

const io = new NodeIO().registerExtensions([KHRTextureBasisu, KHRMeshQuantization]);
for (const [file, key, height] of BODIES) {
  const doc = await io.read(join(src, file + ".glb"));
  const root = doc.getRoot();
  if (root.listTextures().length !== 1) throw new Error(`${file}: expected one atlas`);
  bakeMorphs(doc);
  const before = skinnedHeight(doc);
  const k = height / before.height;
  for (const n of root.listScenes()[0].listChildren()) n.setScale(n.getScale().map((s) => s * k));
  const after = skinnedHeight(doc);
  const [tex] = root.listTextures();
  tex.setImage(await ktx2(Buffer.from(tex.getImage()), key)).setMimeType("image/ktx2");
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  await doc.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
  await io.write(join(web, "public/models", `shared_npc_${key}_a.glb`), doc);
  console.log(`wrote shared_npc_${key}_a.glb  ${before.height.toFixed(3)} m -> x${k.toFixed(2)} -> ${after.height.toFixed(3)} m (lowest ${after.lo.toFixed(3)})`);
}
