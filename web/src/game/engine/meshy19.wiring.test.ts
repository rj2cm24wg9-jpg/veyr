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
// - The warlord is wired as the rare elite mob kind "warlord" (WARLORD-01):
//   MOBS.warlord + MODELS.warlord in play/mobs.ts, spawn wl1, clip alias in
//   CLIP_ALIAS — see play/warlord.test.ts. (It was data-only in this batch
//   because no boss/elite GLB slot existed yet.)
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
import { WOLF_BODY } from "./beasts.ts";
import { MESHY19, MESHY19_HELD, MESHY19_HELD_FALLBACKS, meshy19Ktx2Urls, meshy19Url } from "./meshy19.ts";
// Game.ts imports ITEMS from content.ts, which re-exports PLAY_ITEMS
// (data ITEMS + BASE_ITEMS), so lookups here use PLAY_ITEMS too.
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
// This file sits in web/src/game/engine/.
const GAME_TS = readFileSync(at("../Game.ts"), "utf8");
const MODELS_TS = readFileSync(at("./models.ts"), "utf8");
const MOBS_TS = readFileSync(at("../play/mobs.ts"), "utf8");

// Guards "no new item ids": PLAY_ITEMS at f95c843 (J1-1) has 155 entries
// (106 data ITEMS + 49 BASE_ITEMS). SURVIVAL-HUNT-01 adds two (bone broth, bone-studded bracers);
// SURVIVAL-COOK-02 adds three campfire foods; SURVIVAL-TREES-03 adds five timber items;
// ARCHER-PATH-01 adds the five bows of the archer's path.
// NIGHT-01 adds fifteen: the night creatures' twelve materials and trophies, and silk bandage, nightwatch draught, bear stew.
// CAVES-01 adds twenty-one: its ores, picks and finds. Its silk and bat wing are NIGHT-01's.
const ITEM_COUNT_AT_F95C843 = 220; // 178 on main, plus the five ARCHER-PATH-01 bows, plus STEVIE-01's wpn_stevie_flipper, plus NIGHT-01's fifteen, plus CAVES-01's twenty-one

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

// FIGURES-01: the wolves have a grey wolf with its own bones and blows now; the Meshy wolf stays as the camp's roast (createCampMeal).
test("existing wolf spawns use the grey wolf, never the stock one or the one-clip Meshy wolf", () => {
  assert.match(MOBS_TS, /\n  wolf: \{ urls: \[WOLF_BODY\], [^\n]*beast: HOUND \},/);
  assert.match(MOBS_TS, /\n  blackwolf: \{ urls: \[WOLF_BODY\], [^\n]*beast: HOUND \},/);
  assert.equal(WOLF_BODY, "/models/shared_mob_wolf_grey_a.glb");
  assert.ok(!/animal_wolf\.glb|shared_mob_wolf_a\.glb/.test(MOBS_TS), "a row still wears an old wolf");
  assert.equal(GAME_TS.split('meshy19Url("shared_mob_wolf_a.glb")').length - 1, 1, "the Meshy wolf is placed once, on the camp spit");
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
