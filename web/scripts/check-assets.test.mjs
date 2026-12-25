// GX-A05: the asset gate fails on a bad asset and passes on the repository as it stands.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkAssets, imageSize, readGlb } from "./check-assets.mjs";
import { bad, glb, good, ktx2, png, write } from "./fixtures/asset-gate/make.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const cli = (...args) => spawnSync(process.execPath, [join(here, "check-assets.mjs"), ...args], { encoding: "utf8" });
const at = (root) => ({ publicDir: join(root, "public"), registerPath: join(root, "ASSET_REGISTER.csv"), exceptionsPath: join(root, "ASSET_GATE_EXCEPTIONS.json"), decisionsPath: join(root, "DECISIONS.md"), repoRoot: root, voicePath: join(root, "npc-voice-receipts.json") });
const CC0 = "https://polyhaven.com/a/example,CC0-1.0,Fixture,2026-11-29,none,n,fixture";

// the good fixture plus one change; returns the gate's failures as "rule path"
function withChange(change) {
  const root = mkdtempSync(join(tmpdir(), "asset-gate-"));
  try {
    const f = { files: { ...good.files }, rows: [...good.rows], exceptions: good.exceptions.map((x) => ({ ...x })), extra: { ...good.extra } };
    change(f);
    write(root, f);
    return checkAssets(at(root)).errors.map((e) => `${e.rule} ${e.path}`);
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test("the committed bad fixture fails the gate, once for each rule it breaks", () => {
  const r = cli("--root", join(here, "fixtures", "asset-gate", "bad"));
  assert.equal(r.status, 1);
  for (const line of [
    "[register] models/shared_prop_stool_a.glb: unregistered asset",
    "[register] models/shared_prop_ghost_a.glb: registered but absent",
    "[register] models/shared_prop_cart_a.glb: row without source or licence",
    '[rights] models/shared_prop_cart_a.glb: web_delivery_ok is ""',
    '[rights] models/shared_prop_crate_a.glb: web_delivery_ok "yes" needs licence',
    '[rights] models/shared_prop_lamp_a.glb: web_delivery_ok "confirmed" needs rights_evidence',
    '[rights] models/shared_prop_sign_a.glb: web_delivery_ok is "unknown"',
    "[exception] models/shared_prop_sign_a.glb: a rights exception must cite an open owner decision",
    "[budget] models/shared_kit_wall_a.glb: 4000 triangles, over the 1500 allowed for class kit_piece",
    "[budget] models/shared_prop_shield_a.glb: embedded texture 4096x4096, over 2048 px",
    "[budget] art/huge.png: 4096x2304 px, over the 2048 px",
    "[ktx2] models/shared_prop_shield_a.glb: embedded texture is image/png, not KTX2",
    "[register] textures/shared_ground_moss_a.png: format .png is not allowed for class texture",
    "[lod] models/shared_tree_pine_a.glb: placed far but missing shared_tree_pine_a_lod1, shared_tree_pine_a_lod2, shared_tree_pine_a_impostor",
    "[naming] models/Barrel.glb: name is not region_family_name_variant",
    "[pivot] models/shared_rock_slab_a.glb: lowest point is at y = -1.000 m",
  ]) assert.ok(r.stderr.includes(line), `expected the gate to report: ${line}\n${r.stderr}`);
  assert.equal(r.stderr.trim().split("\n").length, 16, r.stderr);
});

test("the committed fixtures are what make.mjs writes", () => {
  for (const [name, f] of [["good", good], ["bad", bad]]) for (const [p, data] of Object.entries(f.files))
    assert.ok(readFileSync(join(here, "fixtures", "asset-gate", name, "public", p)).equals(data), `${name}/${p} is stale: run node scripts/fixtures/asset-gate/make.mjs`);
});

test("the good fixture passes, with its one exception reported", () => {
  const r = cli("--root", join(here, "fixtures", "asset-gate", "good"));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /1 files pass only by a listed exception/);
});

test("one bad asset is enough to fail, whichever rule it breaks", () => {
  const add = (path, data, row) => (f) => { f.files[path] = data; if (row) f.rows.push(`${path},${row}`); };
  const cases = {
    "no register row": [add("models/shared_prop_new_a.glb", glb({}), null), ["register models/shared_prop_new_a.glb"]],
    "no licence": [add("models/shared_prop_new_a.glb", glb({}), "https://example.com,,Fixture,2026-11-29,none,n,,hero_prop,yes,,near"), ["register models/shared_prop_new_a.glb", "rights models/shared_prop_new_a.glb"]],
    "no web_delivery_ok": [add("models/shared_prop_new_a.glb", glb({}), `${CC0},hero_prop,,,near`), ["rights models/shared_prop_new_a.glb"]],
    "web_delivery_ok no": [add("models/shared_prop_new_a.glb", glb({}), `${CC0},hero_prop,no,,near`), ["rights models/shared_prop_new_a.glb"]],
    "a row in the old eight-column format": [add("art/new.png", png(64, 64), "this repository,project,Fixture,2026-11-29,n/a,n,fixture"), ["register art/new.png"]],
    "over the triangle budget": [add("models/shared_boss_king_a.glb", glb({ tris: 35001, height: 4 }), `${CC0},boss,yes,,near`), ["budget models/shared_boss_king_a.glb"]],
    "texture over 2k": [add("textures/shared_ground_ash_a.ktx2", ktx2(4096, 4096), `${CC0},texture,yes,,`), ["budget textures/shared_ground_ash_a.ktx2"]],
    "LOD1 no lighter than LOD0": [(f) => { f.files["models/shared_tree_oak_a_lod1.glb"] = glb({ tris: 9000, height: 12 }); }, ["lod models/shared_tree_oak_a_lod1.glb"]],
    "impostor missing": [(f) => { delete f.files["models/shared_tree_oak_a_impostor.ktx2"]; f.rows.splice(3, 1); }, ["lod models/shared_tree_oak_a_lod0.glb"]],
    "a tree placed near": [(f) => { f.rows[0] = f.rows[0].replace(/far$/, "near"); }, ["lod models/shared_tree_oak_a_lod0.glb"]],
    "exported in centimetres": [add("models/shared_prop_new_a.glb", glb({ height: 180 }), `${CC0},hero_prop,yes,,near`), ["pivot models/shared_prop_new_a.glb"]],
    "LOD0 missing": [(f) => { delete f.files["models/shared_tree_oak_a_lod0.glb"]; f.rows.splice(0, 1); }, ["lod models/shared_tree_oak_a_lod1.glb", "lod models/shared_tree_oak_a_lod2.glb", "lod models/shared_tree_oak_a_impostor.ktx2"]],
    "a texture where LOD1 should be": [(f) => { delete f.files["models/shared_tree_oak_a_lod1.glb"]; f.files["models/shared_tree_oak_a_lod1.ktx2"] = ktx2(64, 64); f.rows[1] = `models/shared_tree_oak_a_lod1.ktx2,${CC0},texture,yes,,`; }, ["lod models/shared_tree_oak_a_lod0.glb"]],
    "one mesh drawn by many nodes": [add("models/shared_prop_new_a.glb", glb({ tris: 1000, instances: 4 }), `${CC0},hero_prop,yes,,near`), ["budget models/shared_prop_new_a.glb"]],
    "a .glb cut short": [add("models/shared_prop_new_a.glb", glb({ image: { type: "ktx2", w: 64, h: 64 } }).subarray(0, -40), `${CC0},hero_prop,yes,,near`), ["register models/shared_prop_new_a.glb"]],
    "a .glb whose data chunk is missing": [add("models/shared_prop_new_a.glb", (() => { const b = Buffer.from(glb({ image: { type: "ktx2", w: 64, h: 64 } }).subarray(0, -40)); b.writeUInt32LE(b.length, 8); return b; })(), `${CC0},hero_prop,yes,,near`), ["register models/shared_prop_new_a.glb"]],
    "a model that is not a .glb": [add("models/shared_prop_new_a.gltf", Buffer.from("{}"), `${CC0},hero_prop,yes,,near`), ["register models/shared_prop_new_a.gltf"]],
  };
  for (const [name, [change, expected]] of Object.entries(cases)) assert.deepEqual(withChange(change).sort(), expected.sort(), name);
});

test("an exception covers one file as it was, and nothing else", () => {
  assert.deepEqual(withChange(() => {}), []);
  // the excepted file is replaced: the hash no longer matches, so its unknown rights fail again
  assert.deepEqual(withChange((f) => { f.exceptions[0].sha256 = "0".repeat(64); }).sort(), ["exception art/old-painting.png", "rights art/old-painting.png"]);
  // the owner decision it cites is closed
  assert.deepEqual(withChange((f) => { f.exceptions[0].decision = "D90"; }).sort(), ["exception art/old-painting.png", "rights art/old-painting.png"]);
  assert.deepEqual(withChange((f) => { f.exceptions[0].reason = ""; }).sort(), ["exception art/old-painting.png", "rights art/old-painting.png"]);
  // an exception left behind after the asset was fixed
  assert.deepEqual(withChange((f) => { f.exceptions.push({ path: "art/title.png", rules: ["rights"], decision: "D26", reason: "left over" }); }), ["exception art/title.png"]);
  // a missing register row cannot be excepted
  assert.deepEqual(withChange((f) => { f.exceptions[0].rules = ["rights", "register"]; }), ["exception art/old-painting.png"]);
});

test("the repository passes, and only the files that predate the gate are excepted", () => {
  const r = checkAssets({ publicDir: join(repo, "web", "public"), registerPath: join(repo, "Docs", "art", "ASSET_REGISTER.csv"), exceptionsPath: join(repo, "Docs", "art", "ASSET_GATE_EXCEPTIONS.json"), decisionsPath: join(repo, "Docs", "programme", "DECISIONS.md"), repoRoot: repo, voicePath: join(repo, "Docs", "audio", "npc-voice-receipts.json") });
  assert.deepEqual(r.errors, []);
  // Frozen on purpose. A new asset with unknown rights must not be added here or to ASSET_GATE_EXCEPTIONS.json: this list only shrinks (D26).
  const unknownRights = ["art/keyart-sm.webp", "art/keyart.webp", "art/panel.webp", "art/zone-castle.webp", "art/zone-citadel.webp", "art/zone-hunt.webp", "art/zone-keep.webp",
    "art/zone-kennel.webp", "art/zone-kingdom.webp", "art/zone-mire.webp", "art/zone-over.webp", "art/zone-waste.webp", "icon-180.png", "icon-512.png", "icon.svg"];
  const excepted = [...new Set(r.excepted.filter((e) => e.rule === "rights").map((e) => e.path))];
  for (const p of excepted) assert.ok(unknownRights.includes(p), `${p} has no confirmed web-delivery right and is not one of the files that predate the gate`);
  // the 14 greybox models are the only files excepted from a format rule, and none is excepted from a budget
  const other = r.excepted.filter((e) => e.rule !== "rights");
  for (const e of other) assert.match(e.path, /^models\/(adv|animal|skeleton)_[a-z_]+\.glb$/, `${e.path} is excepted from ${e.rule}`);
  assert.ok(!other.some((e) => e.rule === "budget" || e.rule === "pivot"));
});

test("image sizes are read from every format a class allows", () => {
  const ico = Buffer.alloc(38); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(2, 4); ico[6] = 32; ico[7] = 32; ico[22] = 0; ico[23] = 0;
  assert.deepEqual(imageSize(ico), [256, 256]);
  const avif = Buffer.concat([Buffer.from([0, 0, 0, 16]), Buffer.from("ftypavif"), Buffer.alloc(4), Buffer.from([0, 0, 0, 20]), Buffer.from("ispe"), Buffer.from([0, 0, 0, 0, 0, 0, 16, 0, 0, 0, 8, 0])]);
  assert.deepEqual(imageSize(avif), [4096, 2048]);
  assert.deepEqual(imageSize(png(640, 480)), [640, 480]);
  assert.deepEqual(imageSize(ktx2(512, 256)), [512, 256]);
});

test("recorded speech is registered by its receipts, and only by them", () => {
  const clip = (name) => (f) => { f.files[`audio/voice/${name}`] = Buffer.from("sound"); };
  const receipts = (...clips) => (f) => { f.extra["npc-voice-receipts.json"] = JSON.stringify([{ id: "t", clips }]); };
  const rights = (f) => { f.extra["Docs/audio/RIGHTS_ELEVENLABS_VOICE.md"] = "rights"; };
  const all = (...changes) => withChange((f) => changes.forEach((c) => c(f)));
  assert.deepEqual(all(clip("a.opus"), clip("a.m4a"), receipts("a"), rights), []);
  assert.deepEqual(all(clip("a.opus"), clip("a.m4a"), receipts("a")), ["rights audio/voice"]);
  assert.deepEqual(all(clip("a.opus"), receipts("a"), rights), ["register audio/voice/a.m4a"], "one format is missing");
  assert.deepEqual(all(clip("a.opus"), clip("a.m4a"), clip("b.opus"), receipts("a"), rights), ["register audio/voice/b.opus"], "nobody recorded b");
  assert.deepEqual(all(clip("a.opus")), ["register audio/voice/a.opus"], "no receipts at all");
});

test("bounds are reported only when they are exact", () => {
  assert.deepEqual(readGlb(glb({})).bounds, { lo: [-0.5, 0, -0.5], hi: [0.5, 2, 0.5] });
  assert.deepEqual(readGlb(glb({ rotation: [0, 0, 1, 0] })).bounds, { lo: [-0.5, -2, -0.5], hi: [0.5, 0, 0.5] }, "a half turn keeps the box axis-aligned");
  assert.equal(readGlb(glb({ rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2] })).bounds !== null, true, "a quarter turn too");
  const s = Math.sin(Math.PI / 8), c = Math.cos(Math.PI / 8);
  assert.equal(readGlb(glb({ rotation: [0, 0, s, c] })).bounds, null, "an eighth turn: the box corners are not geometry");
  // the same eighth turn with the vertices in the file: a triangle standing on y = 0 once turned
  const pos = Buffer.from(new Float32Array([0, 0, 0, 1, 1, 0, -1, 1, 0]).buffer);
  let json = Buffer.from(JSON.stringify({
    asset: { version: "2.0" }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, rotation: [0, 0, s, c] }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [-1, 0, 0], max: [1, 1, 0] }], bufferViews: [{ buffer: 0, byteLength: 36 }], buffers: [{ byteLength: 36 }],
  }));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20), bh = Buffer.alloc(8);
  head.write("glTF", 0, "latin1"); head.writeUInt32LE(2, 4); head.writeUInt32LE(64 + json.length, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  bh.writeUInt32LE(36, 0); bh.writeUInt32LE(0x004e4942, 4);
  const g = readGlb(Buffer.concat([head, json, bh, pos]));
  assert.equal(g.tris, 1);
  assert.ok(Math.abs(g.bounds.lo[1]) < 1e-6 && Math.abs(g.bounds.hi[1] - Math.SQRT2) < 1e-6, JSON.stringify(g.bounds));
});
