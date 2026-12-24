// MESHY-18 wiring tests: held-visual lookup, KTX2 routing, and the Game.ts
// placements that load the shipped models.
// Runner: node:test (the repo has no Vitest); run via `npm test` from web/.
//
// Adaptations from the patch (all deliberate, per the implementation pack):
// - There is no model registry in models.ts — loadModel(url) takes a URL
//   directly — so the "registry" checks are static checks that Game.ts loads
//   every shipped URL through meshy18Url. models.ts is not importable under
//   node strip-types (TS parameter properties in its transitive imports), so
//   the KTX2 routing is tested through the meshy18Ktx2Urls() list it is built
//   from, and real loading is covered by the bench + visual check.
// - mining.ts carries no model key for the amethyst node, so the amethyst
//   check is the Game.ts world-prop placement at the node position.
// - There is no credits/about screen in the game, so the credit line lives in
//   CREDITS.md only (see the asset test).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MESHY18, MESHY18_HELD, meshy18Ktx2Urls, meshy18Url, resolveMeshy18Held } from "./meshy18.ts";
// Game.ts imports ITEMS from content.ts, which re-exports PLAY_ITEMS
// (data ITEMS + BASE_ITEMS), so lookups here use PLAY_ITEMS too.
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
// This file sits in web/src/game/engine/.
const GAME_TS = readFileSync(at("../Game.ts"), "utf8");

// Guards "no new item ids": PLAY_ITEMS at f95c843 (J1-1) had 155 entries
// (106 data ITEMS + 49 BASE_ITEMS); current main has 156 — the +1 is
// wpn_bram_maul, the BOSS-01 boss reward, not a MESHY-18 addition.
// Re-baselined on each rebase as main grows (166 at f2b6afa, 169 at 2e4b38d, 174 at 08124eb, 178 at a44d40d with boss drops and the
// bow/staff families): the extra ids landed through other merged PRs; this PR adds none (items.ts is untouched).
// NIGHT-01 adds fifteen: the night creatures' twelve materials and trophies, and silk bandage, nightwatch draught, bear stew.
// CAVES-01 adds twenty-one: its ores, picks and finds. Its silk and bat wing are NIGHT-01's.
const ITEM_COUNT_AT_F95C843 = 227; // 178 on main, plus the five ARCHER-PATH-01 bows, plus STEVIE-01's wpn_stevie_flipper, plus NIGHT-01's fifteen, plus CAVES-01's twenty-one, plus the seven dug earths and rocks (data/strata.ts)

for (const a of MESHY18) {
  test(`${a.key}: Game.ts loads its shipped URL`, () => {
    if (a.role.kind === "held") {
      // Held visuals load through the resolver, not a literal URL.
      assert.ok(GAME_TS.includes("resolveMeshy18Held"), "Game.ts does not use resolveMeshy18Held");
    } else {
      // Game.ts loads via meshy18Url("file.glb"); the literal /models/ URL is built by meshy18.ts.
      assert.ok(GAME_TS.includes(`meshy18Url("${a.file}")`), `${a.key} URL not loaded by Game.ts`);
    }
  });
}

test("no item ids were added", () => {
  assert.equal(Object.keys(ITEMS).length, ITEM_COUNT_AT_F95C843);
});

for (const [itemId, v] of MESHY18_HELD) {
  test(`${itemId} shows ${v.key} in ${v.slot}`, () => {
    const def = ITEMS[itemId];
    assert.ok(def, itemId);
    const got = resolveMeshy18Held({ id: itemId, family: def.family ?? "", moveset: def.moveset ?? "" });
    assert.deepEqual(got, v);
  });
}

test("non-shield weapons get no MESHY-18 held visual (axe and pick are WEAPONS-01/02)", () => {
  assert.deepEqual(resolveMeshy18Held({ id: "wpn_iron_sword", family: "sword", moveset: "sword" }), null);
  assert.deepEqual(resolveMeshy18Held({ id: "wpn_iron_axe", family: "axe", moveset: "axe" }), null);
});

test("only the wooden shields get the round wood visual, so each tier keeps its own shield", () => {
  for (const id of ["arm_stump_shield", "arm_home_bronze_shield"])
    assert.equal(resolveMeshy18Held({ id, family: "shield", moveset: "shield" })?.key, "shared_shield_round_wood", id);
  for (const id of ["arm_iron_shield", "arm_steel_kite"]) assert.equal(resolveMeshy18Held({ id, family: "shield", moveset: "shield" }), null, id);
});

test("KTX2 routing covers all 8 shipped GLBs and no WebP model", () => {
  const urls = meshy18Ktx2Urls();
  assert.equal(urls.length, 8);
  for (const a of MESHY18) {
    assert.ok(urls.includes(meshy18Url(a.file)), a.file);
    for (const lod of a.lods ?? []) assert.ok(urls.includes(meshy18Url(lod)), lod);
  }
  assert.ok(!urls.includes("/models/adv_knight.glb"));
});

const PLACEMENTS: [string, string][] = [
  ["tree scatter uses the pine", "over_tree_pine_solitary.glb"],
  ["rock scatter uses the rock cluster", "over_rock_cluster_a.glb"],
  ["chest spawns use the woodland chest", "shared_prop_chest_woodland.glb"],
  ["amethyst nodes use the amethyst crystal", "over_crystal_amethyst_a.glb"],
  ["homestead props include the lantern", "shared_prop_lantern_rustic.glb"],
];

for (const [name, file] of PLACEMENTS) {
  test(name, () => {
    assert.ok(GAME_TS.includes(`meshy18Url("${file}")`), file);
  });
}
