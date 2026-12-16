// Writes the two fixtures of the asset gate test: good/ passes every rule, bad/ breaks each rule once.
//   node scripts/fixtures/asset-gate/make.mjs
// The files are stand-ins: a .glb holds only the JSON the gate reads, an image only its header.
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export function glb({ tris = 12, minY = 0, height = 2, image = null, instances = 1, rotation = null }) {
  const img = image ? (image.type === "ktx2" ? ktx2(image.w, image.h) : png(image.w, image.h)) : null;
  const json = {
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: Array.from({ length: instances }, (_, i) => i) }], nodes: Array.from({ length: instances }, () => ({ mesh: 0, ...(rotation ? { rotation } : {}) })),
    meshes: [{ primitives: [{ attributes: { POSITION: 0, ...(img ? { TEXCOORD_0: 2, NORMAL: 3 } : {}) }, indices: 1, ...(img ? { material: 0 } : {}) }] }],
    accessors: [{ componentType: 5126, count: tris * 3, type: "VEC3", min: [-0.5, minY, -0.5], max: [0.5, minY + height, 0.5] }, { componentType: 5125, count: tris * 3, type: "SCALAR" }, ...(img ? [{ componentType: 5126, count: tris * 3, type: "VEC2" }, { componentType: 5126, count: tris * 3, type: "VEC3" }] : [])],
    ...(img ? { materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], textures: [{ source: 0 }] } : {}),
    ...(img ? { images: [{ bufferView: 0, mimeType: image.type === "ktx2" ? "image/ktx2" : "image/png" }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: img.length }], buffers: [{ byteLength: img.length }] } : {}),
  };
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const bin = img ? Buffer.concat([img, Buffer.alloc((4 - (img.length % 4)) % 4)]) : null;
  const head = Buffer.alloc(20);
  head.write("glTF", 0, "latin1"); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + j.length + (bin ? 8 + bin.length : 0), 8);
  head.writeUInt32LE(j.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  if (!bin) return Buffer.concat([head, j]);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, j, bh, bin]);
}
export function png(w, h) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(b);
  b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b[24] = 8; b[25] = 2;
  return b;
}
export function ktx2(w, h) {
  const b = Buffer.alloc(80);
  Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  b.writeUInt32LE(w, 20); b.writeUInt32LE(h, 24);
  return b;
}

const HEAD = "path,source_url,licence,author,version_or_date,modifications,ai_assisted,notes,class,web_delivery_ok,rights_evidence,placement";
const CC0 = "https://polyhaven.com/a/example,CC0-1.0,Fixture,2026-11-29,none,n,fixture";
const DECISIONS = "| ID | Question | Options | Recommendation | Status | Owner's choice | Date | Reason |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n| D26 | Provenance of key art? | a / b | a | open | — | — | — |\n| D90 | A settled question | a / b | a | approved | a | 2026-11-29 | — |\n";

export function write(root, { files, rows, exceptions = [], extra = {} }) {
  rmSync(root, { recursive: true, force: true });
  const put = (p, data) => { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), data); };
  for (const [p, data] of Object.entries(files)) put(join("public", p), data);
  for (const [p, data] of Object.entries(extra)) put(p, data);
  put("ASSET_REGISTER.csv", [HEAD, ...rows].join("\n") + "\n");
  put("DECISIONS.md", DECISIONS);
  put("ASSET_GATE_EXCEPTIONS.json", JSON.stringify({ exceptions: exceptions.map((x) => ({ ...x, sha256: x.sha256 ?? createHash("sha256").update(files[x.path]).digest("hex") })) }, null, 1) + "\n");
}

export const good = {
  files: {
    "models/shared_tree_oak_a_lod0.glb": glb({ tris: 9000, height: 12 }),
    "models/shared_tree_oak_a_lod1.glb": glb({ tris: 3000, height: 12 }),
    "models/shared_tree_oak_a_lod2.glb": glb({ tris: 900, height: 12 }),
    "models/shared_tree_oak_a_impostor.ktx2": ktx2(512, 512),
    "models/over_village_wall_a.glb": glb({ tris: 1200, height: 3, image: { type: "ktx2", w: 2048, h: 2048 } }),
    "models/keep_prop_banner_a.glb": glb({ tris: 2000, height: 4 }),
    "textures/shared_ground_mud_a.ktx2": ktx2(2048, 2048),
    "art/title.png": png(1920, 1080),
    "art/old-painting.png": png(1260, 540),
  },
  rows: [
    `models/shared_tree_oak_a_lod0.glb,${CC0},tree,yes,,far`,
    `models/shared_tree_oak_a_lod1.glb,${CC0},tree,yes,,far`,
    `models/shared_tree_oak_a_lod2.glb,${CC0},tree,yes,,far`,
    `models/shared_tree_oak_a_impostor.ktx2,${CC0},impostor,yes,,`,
    `models/over_village_wall_a.glb,${CC0},kit_piece,yes,,near`,
    "models/keep_prop_banner_a.glb,https://example.com/pack,Example Marketplace Licence,Fixture,2026-11-29,none,n,fixture,hero_prop,confirmed,rights/banner-letter.md,near",
    `textures/shared_ground_mud_a.ktx2,${CC0},texture,yes,,`,
    "art/title.png,this repository,project,Fixture,2026-11-29,n/a,n,fixture,ui_art,yes,,",
    "art/old-painting.png,provenance: ask owner,provenance: ask owner,unknown,2026-11-29,unknown,unknown,fixture,ui_art,unknown,,",
  ],
  exceptions: [{ path: "art/old-painting.png", rules: ["rights"], decision: "D26", reason: "Shipped before the gate; waits for the owner's answer." }],
  extra: { "rights/banner-letter.md": "Fixture: the licensor's written confirmation would be filed here.\n" },
};

export const bad = {
  files: {
    "models/shared_kit_wall_a.glb": glb({ tris: 4000, height: 3 }),                                   // over the kit_piece budget
    "models/shared_prop_cart_a.glb": glb({ tris: 1000 }),                                             // no licence, no web_delivery_ok
    "models/shared_prop_crate_a.glb": glb({ tris: 1000 }),                                            // marketplace licence claimed as "yes"
    "models/shared_prop_lamp_a.glb": glb({ tris: 1000 }),                                             // "confirmed" with no evidence file
    "models/shared_prop_sign_a.glb": glb({ tris: 1000 }),                                             // web_delivery_ok unknown
    "models/shared_tree_pine_a.glb": glb({ tris: 8000, height: 10 }),                                 // far, no LODs or impostor
    "models/Barrel.glb": glb({ tris: 500, height: 1 }),                                               // name
    "models/shared_rock_slab_a.glb": glb({ tris: 2000, minY: -1 }),                                   // pivot below the base
    "models/shared_prop_shield_a.glb": glb({ tris: 1000, image: { type: "png", w: 4096, h: 4096 } }), // embedded PNG, 4k
    "models/shared_prop_stool_a.glb": glb({ tris: 100, height: 1 }),                                  // no register row
    "textures/shared_ground_moss_a.png": png(1024, 1024),                                             // texture not KTX2
    "art/huge.png": png(4096, 2304),                                                                  // over 2k
  },
  rows: [
    `models/shared_kit_wall_a.glb,${CC0},kit_piece,yes,,near`,
    "models/shared_prop_cart_a.glb,https://example.com/cart,,Fixture,2026-11-29,none,n,fixture,hero_prop,,,near",
    "models/shared_prop_crate_a.glb,https://example.com/pack,Example Marketplace Licence,Fixture,2026-11-29,none,n,fixture,hero_prop,yes,,near",
    "models/shared_prop_lamp_a.glb,https://example.com/pack,Example Marketplace Licence,Fixture,2026-11-29,none,n,fixture,hero_prop,confirmed,rights/missing.md,near",
    "models/shared_prop_sign_a.glb,provenance: ask owner,provenance: ask owner,unknown,2026-11-29,unknown,unknown,fixture,hero_prop,unknown,,near",
    `models/shared_tree_pine_a.glb,${CC0},tree,yes,,far`,
    `models/Barrel.glb,${CC0},hero_prop,yes,,near`,
    `models/shared_rock_slab_a.glb,${CC0},rock,yes,,near`,
    `models/shared_prop_shield_a.glb,${CC0},hero_prop,yes,,near`,
    `textures/shared_ground_moss_a.png,${CC0},texture,yes,,`,
    "art/huge.png,this repository,project,Fixture,2026-11-29,n/a,n,fixture,ui_art,yes,,",
    `models/shared_prop_ghost_a.glb,${CC0},hero_prop,yes,,near`,
  ],
  // an exception cannot rescue a new file whose rights are unknown unless an owner decision is open for it
  exceptions: [{ path: "models/shared_prop_sign_a.glb", rules: ["rights"], decision: "D90", reason: "Trying to wave it through." }],
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  write(join(here, "good"), good);
  write(join(here, "bad"), bad);
  console.log("wrote good/ and bad/");
}
