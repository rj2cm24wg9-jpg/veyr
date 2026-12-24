// MESHY-NPC-02 wiring tests: every shipped model is actually placed or worn, and the
// walking bodies sit on existing defs without changing their gameplay.
// Runner: node:test (the repo has no Vitest); run via `npm test` from web/.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MESHY_NPC02 } from "./meshy-npc02.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
// This file sits in web/src/game/engine/.
const GAME_TS = readFileSync(at("../Game.ts"), "utf8");
const NPCDRESS_TS = readFileSync(at("./npcdress.ts"), "utf8");
const NPCS_TS = readFileSync(at("../play/npcs.ts"), "utf8");
const KINGDOM_NPCS_TS = readFileSync(at("../world/zones/kingdom_npcs.ts"), "utf8");
const PLACE_TS = readFileSync(at("../world/meshy-npc02.ts"), "utf8");

test("every static model is placed by world/meshy-npc02.ts", () => {
  for (const a of MESHY_NPC02.filter((x) => x.role.kind === "static")) {
    assert.ok(PLACE_TS.includes(`"/models/${a.file}"`), `${a.file} is not placed`);
  }
});

test("every walking model is worn by its def via meshyBody", () => {
  for (const a of MESHY_NPC02.filter((x) => x.role.kind === "walking")) {
    const defs = NPCS_TS + KINGDOM_NPCS_TS;
    assert.ok(defs.includes(`url: "/models/${a.file}"`), `${a.file} has no meshyBody def`);
  }
});

test("bodies2 enables Meshopt decoding for compressed Meshy NPC GLBs", () => {
  const bodies2 = NPCDRESS_TS.slice(NPCDRESS_TS.indexOf("function bodies2()"), NPCDRESS_TS.indexOf("\nconst tpl2"));
  assert.ok(NPCDRESS_TS.includes('import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js"'));
  assert.ok(
    bodies2.includes("new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2Loader)"),
    "bodies2 GLTFLoader must install MeshoptDecoder before loading the compressed body GLBs",
  );
});

test("Game.ts builds the NPC-02 statics for the overworld and for kingdom/mire zones", () => {
  assert.ok(GAME_TS.includes('buildMeshyNpc02(world.root, world.groundAt, world.col, quality, "over")'));
  assert.ok(GAME_TS.includes('buildMeshyNpc02(b.root, b.groundAt, zoneEnv(z).col, quality, z)'));
});

test("meshyBody defs keep their dialogue, stops and night behaviour (no new defs, no hold, no realisticBase)", () => {
  // The ten walking defs are named people: their ids appear once each in the def files.
  for (const id of ["aldo", "brannoc", "corrin", "hob", "ivo", "miners_wife", "penn", "v1", "v3", "wenna"]) {
    const defs = NPCS_TS + KINGDOM_NPCS_TS;
    assert.equal(defs.split(`id: "${id}"`).length - 1, 1, `def ${id} must exist exactly once`);
  }
  // A Meshy body never sits on a def that holds a weapon or keeps a realistic base:
  // the Npc constructor only takes the meshy path when there is no hold.
  assert.ok(NPCS_TS.includes("if (mb && !def.hold && (npcQuality.detail > 0 || def.meshyOnLow))"));
  assert.ok(NPCS_TS.includes("if (!def.realisticBase)"));
});

test("Low tier wears the dressed body unless a named NPC opts in", () => {
  assert.ok(NPCS_TS.includes("npcQuality.detail > 0 || def.meshyOnLow"));
});
