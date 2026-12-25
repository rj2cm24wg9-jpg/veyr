// WEAPONS-01/02: the six held Meshy weapons — files, budgets, resolver, KTX2 routing and the held wiring.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { WEAPONS01, WEAPONS02, resolveWeapons01Held, weapons01Ktx2Urls, weapons01Steel, weapons01Url } from "./weapons01.ts";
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
  assert.equal(WEAPONS02.length, 3);
  for (const a of [...WEAPONS01, ...WEAPONS02]) {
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
    assert.ok(size[1] >= size[0] * 0.98 && size[1] > size[2], `${a.file}: not modelled along +Y`);
    assert.ok(a.fit.rot.every((r) => r === 0), `${a.file}: needs a rotation in code; fix the pivot in Blender instead`);
  }
});

test("each weapon dresses a real weapon item and no id is claimed twice", () => {
  const seen = new Set<string>();
  for (const a of [...WEAPONS01, ...WEAPONS02]) for (const id of a.itemIds) {
    assert.ok(ITEMS[id], id);
    assert.ok(!seen.has(id), id);
    seen.add(id);
    assert.equal(resolveWeapons01Held({ id }), a);
    assert.ok(!new RegExp(`GLB_HELD[^;]*${id}`).test(WEAPONS_TS) , `${id} also goes through wearGlb`);
  }
  assert.equal(resolveWeapons01Held({ id: "wpn_fists" }), null);
});

test("KTX2 routing covers all six files", () => {
  const urls = weapons01Ktx2Urls();
  for (const a of [...WEAPONS01, ...WEAPONS02]) assert.ok(urls.includes(weapons01Url(a.file)), a.file);
  assert.ok(MODELS_TS.includes("...weapons01Ktx2Urls()"), "models.ts does not route the held weapon files to the KTX2 loader");
});

test("only the two swords painted in one matt picture have their blades drawn as steel", () => {
  const steel = [...WEAPONS01, ...WEAPONS02].filter((a) => weapons01Steel(weapons01Url(a.file)));
  assert.deepEqual(steel.flatMap((a) => a.itemIds).sort(), ["wpn_iron_sword", "wpn_steel_sword"]);
  assert.equal(weapons01Steel("/models/anything_else.glb"), undefined);
});

test("dressWeapon clones the loaded scene, preserves the held stale guard, and avoids flattening", () => {
  const helper = GAME_TS.slice(GAME_TS.indexOf("function dressWeapon"), GAME_TS.indexOf("function stowSocket"));
  const held = GAME_TS.slice(GAME_TS.indexOf("function syncGear"), GAME_TS.indexOf("function buildPlayer"));
  assert.ok(helper.includes("loadModel(weapons01Url(held01.file))"));
  assert.ok(helper.includes("tpl.scene.clone(true)"), "the held model is not a scene clone");
  assert.ok(helper.includes("if (!isCurrent()) return"), "the async swap has no stale-load guard");
  assert.ok(held.includes("serial !== heldVisualSerial") && held.includes("heldMain !== held"), "held visual serial guard missing");
  assert.ok(!helper.includes("wearGlb") && !helper.includes("flatten("), "the held model must keep its own material");
});
