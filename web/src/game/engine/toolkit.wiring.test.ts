// TOOLKIT-01 wiring tests: KTX2 routing, and the Game.ts placements that
// load the shipped models. Runner: node:test; run via `npm test` from web/.
//
// The three assets reuse existing node positions (no new spawn points):
// the namaqualand boulders at the 2nd/3rd mat_stone nodes, the deadwood
// trunk at the 4th wood node. LOD1/LOD2/impostor files are staged for the
// future G-12b runtime LOD system; the game loads LOD0 only today.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TOOLKIT_ASSETS, toolkitByKey, toolkitKtx2Urls, toolkitUrl } from "./toolkit.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const GAME_TS = readFileSync(at("../Game.ts"), "utf8");
const MODELS_TS = readFileSync(at("./models.ts"), "utf8");

test("registry holds the three shipped assets with report tri counts", () => {
  assert.equal(TOOLKIT_ASSETS.length, 3);
  assert.equal(toolkitByKey("over_rock_boulder_namaqualand")?.tris, 4898);
  assert.equal(toolkitByKey("over_rock_boulder_namaqualand3")?.tris, 4537);
  assert.equal(toolkitByKey("over_tree_deadwood_a")?.tris, 9143);
  for (const a of TOOLKIT_ASSETS) {
    assert.equal(a.licence, "CC0-1.0");
    assert.ok(a.sourceUrl.startsWith("https://polyhaven.com/a/"), a.key);
  }
});

// Placed in Game.ts init() via loadWorldProp, once each.
const PLACED: [string, string][] = [
  ["namaqualand boulder at the 2nd stone node", "over_rock_boulder_namaqualand.glb"],
  ["namaqualand boulder 3 at the 3rd stone node", "over_rock_boulder_namaqualand3.glb"],
  ["deadwood trunk at the 4th wood node", "over_tree_deadwood_a.glb"],
];

for (const [name, file] of PLACED) {
  test(name, () => {
    const n = GAME_TS.split(`toolkitUrl("${file}")`).length - 1;
    assert.equal(n, 1, `${file} appears ${n} times in Game.ts`);
  });
}

test("placements guard on the node existing (stones[1]/[2], wood[3])", () => {
  assert.ok(GAME_TS.includes("if (stones[1])"), "no stones[1] guard");
  assert.ok(GAME_TS.includes("if (stones[2])"), "no stones[2] guard");
  assert.ok(GAME_TS.includes('filter((n) => n.kind === "wood")[3]'), "no wood[3] lookup");
});

test("KTX2 routing covers all 10 shipped GLBs and no non-toolkit model", () => {
  const urls = toolkitKtx2Urls();
  assert.equal(urls.length, 10);
  for (const a of TOOLKIT_ASSETS) {
    assert.ok(urls.includes(toolkitUrl(a.file)), a.file);
    for (const lod of a.lods ?? []) assert.ok(urls.includes(toolkitUrl(lod)), lod);
  }
  assert.ok(!urls.includes("/models/animal_wolf.glb"));
  assert.ok(MODELS_TS.includes("toolkitKtx2Urls"), "models.ts does not use toolkitKtx2Urls");
});

test("shipped LOD0 files exist and parse as GLB", () => {
  for (const a of TOOLKIT_ASSETS) {
    const buf = readFileSync(at(`../../../public/models/${a.file}`));
    assert.equal(buf.toString("ascii", 0, 4), "glTF", a.file);
  }
});
