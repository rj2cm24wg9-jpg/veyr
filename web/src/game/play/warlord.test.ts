// WARLORD-01: the Ironclad Orc Warlord wired as a rare elite mob kind.
// Runner: node:test (the repo has no Vitest); run via `npm test` from web/.
//
// mobs.ts is not imported: it pulls in three + the rig/model modules, which
// node strip-types cannot load here — so the MOBS/MODELS/CLIP_ALIAS checks are
// static (the same pattern meshy19.wiring.test.ts uses for MODELS.wolf).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MOB_LOOT, MOB_SPAWNS } from "../data/world.ts";
import { MOB_XP } from "../data/progression.ts";
import { BEASTS } from "../data/codex.ts";
import { MEN_KINDS } from "../data/marks.ts";
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
// This file sits in web/src/game/play/.
const MOBS_TS = readFileSync(at("./mobs.ts"), "utf8");

test("warlord is a mob kind with elite stats, weaker than the Kennelmaster", () => {
  assert.ok(MOBS_TS.includes('"kennelmaster" | "warlord"'), "warlord is not in the MobKind union");
  assert.ok(
    MOBS_TS.includes('hp: 300, speed: 1.7, run: 3.2, aggro: 14, leash: 30, radius: 0.75, height: 1.85'),
    "warlord cfg stats changed",
  );
  assert.ok(MOBS_TS.includes('loot: MOB_LOOT.warlord,'), "warlord has no loot table");
  assert.ok(MOBS_TS.includes('xp: "warlord"'), "warlord has no xp key");
  assert.ok(MOBS_TS.includes('A({ name: "chop"'), "warlord has no chop attack");
  assert.ok(MOBS_TS.includes('A({ name: "slam"'), "warlord has no slam attack");
});

test("MODELS.warlord points at the Warlord GLB and keeps its own colours and head", () => {
  assert.ok(
    /warlord:\s*\{\s*urls:\s*\["\/models\/shared_boss_warlord_ironclad\.glb"\]/.test(MOBS_TS),
    "MODELS.warlord does not point at the Warlord GLB",
  );
  assert.ok(MOBS_TS.includes('warlord: { urls: ["/models/shared_boss_warlord_ironclad.glb"], tint: 0xffffff, head: 1 }'));
});

test("CLIP_ALIAS maps the shared pose names to the Warlord's Meshy clips", () => {
  for (const [from, to] of [
    ["Walking_A", "Walking"],
    ["Running_A", "Running"],
    ["1H_Melee_Attack_Chop", "Attack"],
    ["1H_Melee_Attack_Slice_Diagonal", "Attack"],
    ["1H_Melee_Attack_Stab", "Attack"],
    ["2H_Melee_Attack_Chop", "Axe_Spin_Attack"],
  ]) {
    // Keys with a digit first are quoted in the source; plain identifiers are not.
    assert.ok(
      MOBS_TS.includes(`${from}: "${to}"`) || MOBS_TS.includes(`"${from}": "${to}"`),
      `CLIP_ALIAS is missing ${from} -> ${to}`,
    );
  }
  // The humanoid branch resolves poses through cn(); a plain a.pose("Walking_A")
  // would freeze the Warlord, whose GLB has no such clip.
  assert.ok(MOBS_TS.includes('a.pose(cn("Death_A")'), "death pose does not go through cn()");
  assert.ok(MOBS_TS.includes('a.pose(cn(this.swing)'), "attack pose does not go through cn()");
  assert.ok(MOBS_TS.includes('a.pose(cn("Running_A")'), "run pose does not go through cn()");
});

test("the Warlord GLB carries the four clips the alias maps to, and the shared idle, stagger and death", () => {
  const buf = readFileSync(at("../../../public/models/shared_boss_warlord_ironclad.glb"));
  const jsonLen = buf.readUInt32LE(12);
  const j = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));
  assert.deepEqual((j.animations ?? []).map((a: { name?: string }) => a.name).sort(), ["Attack", "Axe_Spin_Attack", "Death_A", "Hit_A", "Idle", "Idle_Combat", "Running", "Walking"]);
});

test("spawn wl1 is the Warlord, standing with the redcaps in the Giant Forest", () => {
  assert.deepEqual(
    MOB_SPAWNS.find((s) => s[0] === "wl1"),
    ["wl1", "warlord", -52, 102, "over"],
  );
  const keys = MOB_SPAWNS.map((s) => s[0]);
  assert.equal(new Set(keys).size, keys.length, "spawn keys are not unique");
  // The camp it stands with is still there.
  assert.deepEqual(
    MOB_SPAWNS.find((s) => s[0] === "g4"),
    ["g4", "redcap", -43, 96, "over"],
  );
});

test("warlord loot and XP are wired, and every loot item exists", () => {
  assert.deepEqual(MOB_LOOT.warlord, [["coin_crown", 60, 1], ["mat_iron", 2, 1], ["mat_steel", 1, 0.5], ["cons_draught", 1, 0.5]]);
  for (const [id] of MOB_LOOT.warlord) assert.ok(ITEMS[id], `loot item ${id} does not exist`);
  assert.equal(MOB_XP.warlord, 120);
});

test("warlord has a bestiary page and counts toward the Manhunter mark", () => {
  assert.equal(BEASTS.warlord?.name, "Ironclad Warlord");
  assert.equal(BEASTS.warlord?.where, "The Giant Forest");
  assert.ok(MEN_KINDS.includes("warlord"), "warlord is not in MEN_KINDS");
});

test("existing mobs are untouched", () => {
  assert.ok(MOBS_TS.includes("hp: 420, speed: 1.6, run: 3.0"), "kennelmaster stats changed");
  assert.equal(MOB_XP.kennelmaster, 220);
  assert.equal(MOB_XP.redcap, 45);
  assert.ok(BEASTS.redcap, "redcap bestiary page is gone");
});
