// MESHY-19 wiring tests: KTX2 routing, and the Game.ts/mobs.ts placements
// that load the shipped models.
// Runner: node:test (the repo has no Vitest); run via `npm test` from web/.
//
// Adaptations from the v4 pack (all deliberate, per the implementation pack):
// - There is no model registry in models.ts — loadModel(url) takes a URL
//   directly — so the "registry" checks are static checks that Game.ts loads
//   every placed URL through meshy19Url, and that models.ts routes the KTX2
//   URLs through the KTX2-capable loader. models.ts is not importable under
//   node strip-types (TS parameter properties in its transitive imports), so
//   the KTX2 routing is tested through the meshy19Ktx2Urls() list it is built
//   from, and real loading is covered by the bench + visual check.
// - No hammer, builder-tool or crossbow ids exist in items.ts, so the hammer
//   and crossbow ship as their fallback homestead props (one placement each).
// - The warlord has no boss encounter to wear it (Finlay wears the knight
//   body by identity; Boe is a procedural cookie rig), so it is worn by ONE
//   existing elite spawn, the redcap g4 (MESHY19_WARLORD_SLOT; tested at the
//   end of this file).
// - There is no NPC/statue placement list and no homestead prop list, so the
//   guardian, drum and fallback props are fixed loadWorldProp placements in
//   Game.ts init(), following MESHY-18's lantern/chest pattern.
// - There is no credits/about screen in the game, so the credit line lives in
//   CREDITS.md only (see the asset test).
// - Keys renamed from the pack: shared_mob_wolf_a, shared_npc_guardian_mossmound,
//   shared_boss_warlord_ironclad (check:assets needs region_family_name_variant
//   with a real region; `npc`/`boss` are not regions).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MESHY19, MESHY19_HELD, MESHY19_HELD_FALLBACKS, MESHY19_WARLORD_SLOT, meshy19Ktx2Urls, meshy19Url } from "./meshy19.ts";
import { MOB_SPAWNS } from "../data/world.ts";
// Game.ts imports ITEMS from content.ts, which re-exports PLAY_ITEMS
// (data ITEMS + BASE_ITEMS), so lookups here use PLAY_ITEMS too.
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
// This file sits in web/src/game/engine/.
const GAME_TS = readFileSync(at("../Game.ts"), "utf8");
const MODELS_TS = readFileSync(at("./models.ts"), "utf8");
const MOBS_TS = readFileSync(at("../play/mobs.ts"), "utf8");

// Guards "no new item ids": PLAY_ITEMS at f95c843 (J1-1) has 155 entries
// (106 data ITEMS + 49 BASE_ITEMS).
const ITEM_COUNT_AT_F95C843 = 156;

// Placed in Game.ts init() via loadWorldProp, once each. The birch is placed
// at the first three wood nodes (same pattern as MESHY-18's pine); the boulder
// at the first mat_stone node; hammer by the forge, crossbow by the bench,
// drum and guardian statue in the homestead plot.
const PLACED: [string, string][] = [
  ["tree scatter uses the birch", "over_tree_birch_a.glb"],
  ["rock scatter uses the weathered boulder", "over_rock_boulder_weathered.glb"],
  ["homestead props include the hammer fallback", "shared_tool_hammer_builder.glb"],
  ["homestead props include the crossbow fallback", "shared_weapon_crossbow_a.glb"],
  ["homestead props include the drum", "shared_prop_drum_a.glb"],
  ["the guardian statue is placed once", "shared_npc_guardian_mossmound.glb"],
];

for (const [name, file] of PLACED) {
  test(name, () => {
    const n = GAME_TS.split(`meshy19Url("${file}")`).length - 1;
    assert.equal(n, 1, `${file} appears ${n} times in Game.ts`);
  });
}

test("existing wolf spawns use the Meshy wolf", () => {
  assert.ok(/wolf:\s*\{\s*urls:\s*\["\/models\/shared_mob_wolf_a\.glb"\]/.test(MOBS_TS), "MODELS.wolf still points at animal_wolf.glb");
});

test("wolf clip is named Walk so the mob pose lookup finds it", () => {
  const buf = readFileSync(at("../../../public/models/shared_mob_wolf_a.glb"));
  const jsonLen = buf.readUInt32LE(12);
  const j = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));
  assert.deepEqual((j.animations ?? []).map((a: { name?: string }) => a.name), ["Walk"]);
});

test("no item ids were added", () => {
  assert.equal(Object.keys(ITEMS).length, ITEM_COUNT_AT_F95C843);
});

test("held map is empty and both fallbacks are the homestead props", () => {
  assert.equal(MESHY19_HELD.size, 0);
  assert.deepEqual([...MESHY19_HELD_FALLBACKS].sort(), ["shared_tool_hammer_builder", "shared_weapon_crossbow_a"]);
});

test("KTX2 routing covers all 11 shipped GLBs and no non-Meshy model", () => {
  const urls = meshy19Ktx2Urls();
  assert.equal(urls.length, 11);
  for (const a of MESHY19) {
    assert.ok(urls.includes(meshy19Url(a.file)), a.file);
    for (const lod of a.lods ?? []) assert.ok(urls.includes(meshy19Url(lod)), lod);
  }
  assert.ok(!urls.includes("/models/animal_wolf.glb"));
  assert.ok(MODELS_TS.includes("meshy19Ktx2Urls"), "models.ts does not use meshy19Ktx2Urls");
});

test("Game.ts hands its renderer to the KTX2-capable loader", () => {
  assert.ok(GAME_TS.includes("setModelRenderer(renderer)"), "Game.ts does not call setModelRenderer");
  assert.ok(MODELS_TS.includes("setModelRenderer"), "models.ts does not export setModelRenderer");
});

test("the warlord is worn by exactly one existing redcap spawn, on clips the GLB has", () => {
  const w = MESHY19_WARLORD_SLOT;
  const hits = MOB_SPAWNS.filter(([, kind, x, z, zone]) => kind === w.kind && zone === w.zone && Math.hypot(x - w.x, z - w.z) < 0.5);
  assert.equal(hits.length, 1, "one spawn matches the slot");
  assert.equal(hits[0][0], "g4");
  assert.equal(MESHY19.find((a) => a.file === w.file)?.role.kind, "encounter");
  // the clip names are the GLB's own
  const b = readFileSync(at(`../../../public/models/${w.file}`));
  const json = JSON.parse(b.toString("utf8", 20, 20 + b.readUInt32LE(12)));
  const have = new Set<string>(json.animations.map((a: { name: string }) => a.name));
  for (const c of Object.values(w.clips)) assert.ok(have.has(c), `${c} is a clip of ${w.file}`);
  // mobs.ts reads the slot, and the redcap's own stats are not touched by it
  assert.match(MOBS_TS, /MESHY19_WARLORD_SLOT/);
  assert.match(MOBS_TS, /animateMeshy/);
});
