// WEAPONS-01: the three held Meshy weapons — files, budgets, resolver, KTX2 routing and the syncGear wiring.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { WEAPONS01, resolveWeapons01Held, weapons01Ktx2Urls, weapons01Url } from "./weapons01.ts";
import { ITEMS } from "../data/items.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const GAME_TS = readFileSync(at("../Game.ts"), "utf8");
const MODELS_TS = readFileSync(at("./models.ts"), "utf8");
const WEAPONS_TS = readFileSync(at("../play/weapons.ts"), "utf8");

function gltf(file: string) {
  const buf = readFileSync(at("../../../public/models/" + file));
  return JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
}

test("each weapon file is within budget, KTX2-textured and stands upright on its pivot", () => {
  assert.equal(WEAPONS01.length, 3);
  for (const a of WEAPONS01) {
    const j = gltf(a.file);
    const prims = j.meshes.flatMap((m: { primitives: { indices: number; attributes: { POSITION: number } }[] }) => m.primitives);
    const tris = prims.reduce((n: number, p: { indices: number }) => n + j.accessors[p.indices].count / 3, 0);
    assert.equal(tris, a.tris, a.file);
    assert.ok(tris <= 3000, `${a.file}: ${tris} tris`);
    assert.ok(j.extensionsRequired.includes("KHR_texture_basisu"), a.file);
    assert.equal(j.images[0].mimeType, "image/ktx2", a.file);
    assert.ok(j.materials[0].pbrMetallicRoughness.baseColorTexture, `${a.file}: no base colour map`);
    const pos = j.accessors[prims[0].attributes.POSITION];
    assert.ok(Math.abs(pos.min[1]) < 0.01, `${a.file}: foot at y = ${pos.min[1]}`);
    const size = pos.max.map((v: number, i: number) => v - pos.min[i]);
    assert.ok(size[1] > size[0] && size[1] > size[2], `${a.file}: not modelled along +Y`);
    assert.ok(a.fit.rot.every((r) => r === 0), `${a.file}: needs a rotation in code; fix the pivot in Blender instead`);
  }
});

test("each weapon dresses a real weapon item and no id is claimed twice", () => {
  const seen = new Set<string>();
  for (const a of WEAPONS01) for (const id of a.itemIds) {
    assert.ok(ITEMS[id], id);
    assert.ok(!seen.has(id), id);
    seen.add(id);
    assert.equal(resolveWeapons01Held({ id }), a);
    assert.ok(!new RegExp(`GLB_HELD[^;]*${id}`).test(WEAPONS_TS) , `${id} also goes through wearGlb`);
  }
  assert.equal(resolveWeapons01Held({ id: "wpn_fists" }), null);
});

test("KTX2 routing covers all three files", () => {
  const urls = weapons01Ktx2Urls();
  for (const a of WEAPONS01) assert.ok(urls.includes(weapons01Url(a.file)), a.file);
  assert.ok(MODELS_TS.includes("...weapons01Ktx2Urls()"), "models.ts does not route the WEAPONS-01 files to the KTX2 loader");
});

test("syncGear clones the loaded scene into the hand and guards against stale loads", () => {
  const body = GAME_TS.slice(GAME_TS.indexOf("function syncGear"));
  const block = body.slice(body.indexOf("resolveWeapons01Held(w)"), body.indexOf("resolveWeapons01Held(w)") + 1400);
  assert.ok(block.includes("loadModel(weapons01Url(held01.file))"));
  assert.ok(block.includes("tpl.scene.clone(true)"), "the held model is not a scene clone");
  assert.ok(block.includes("serial !== heldVisualSerial"), "no stale-load guard");
  assert.ok(!block.includes("wearGlb") && !block.includes("flatten("), "the held model must keep its own material");
});
