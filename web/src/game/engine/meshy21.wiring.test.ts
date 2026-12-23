// MESHY-21 wiring tests: the KTX2 routing, the RealSkin placement that wears
// the hero model on the local player, and the remote.ts placement that dresses
// remote players as the hero. Runner: node:test; run via `npm test` from web/.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MESHY21, meshy21Ktx2Urls, meshy21Url } from "./meshy21.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
// This file sits in web/src/game/engine/.
const GAME_TS = readFileSync(at("../Game.ts"), "utf8");
const MODELS_TS = readFileSync(at("./models.ts"), "utf8");
const REMOTE_TS = readFileSync(at("../play/remote.ts"), "utf8");

test("KTX2 routing covers the hero GLB", () => {
  const urls = meshy21Ktx2Urls();
  assert.equal(urls.length, 1);
  for (const a of MESHY21) assert.ok(urls.includes(meshy21Url(a.file)), a.file);
  assert.ok(MODELS_TS.includes("meshy21Ktx2Urls"), "models.ts does not use meshy21Ktx2Urls");
});

test("the local skin is the Meshy hero, not a second attached actor", () => {
  // The local player is driven by the procedural rig with the hero as its
  // RealSkin (realskin.ts retargets the procedural pose onto the Mixamo rig),
  // so Game.ts must NOT attach a second hero actor over the same rig — that
  // would put two Meshy bodies on the player. The old attachMeshyPlayer
  // wiring was written before RealSkin landed (PR #40) and is superseded.
  assert.ok(!GAME_TS.includes("attachMeshyPlayer"), "Game.ts still attaches a second hero actor");
  assert.ok(!GAME_TS.includes("loadMeshyPlayer()"), "Game.ts still loads the hero as an actor");
  assert.ok(!GAME_TS.includes("poseMeshyPlayer"), "Game.ts still poses a hero actor");
  assert.ok(GAME_TS.includes("playerSkin?.sync()"), "Game.ts no longer syncs the RealSkin");
});

test("RealSkin points at the hero GLB", () => {
  const real = readFileSync(at("./realskin.ts"), "utf8");
  assert.ok(real.includes('REAL_SKIN_URL = "/models/shared_player_archer_a.glb"'), "RealSkin is not the hero");
  assert.ok(!real.includes("shared_npc_exorcist_silent.glb"), "RealSkin still points at the exorcist");
});

test("remote.ts dresses remote players as the Meshy hero, KayKit as fallback", () => {
  // the same RealSkin the local player wears, so worn armour shows on other players too
  assert.ok(REMOTE_TS.includes("loadGobkit(REAL_SKIN_URL)"), "remote.ts never loads the hero");
  assert.ok(REMOTE_TS.includes("new RealSkin(rig, model)"), "remote.ts never wears the hero skin");
  assert.ok(REMOTE_TS.includes("keepArmour: true"), "remote.ts builds rigs whose armour the skin cannot wear");
  assert.ok(REMOTE_TS.includes("}, kaykit);"), "remote.ts has no KayKit fallback for a failed hero load");
  assert.ok(REMOTE_TS.includes("this.skin?.sync()"), "remote.ts never syncs the hero skin");
});

test("every clip poseMeshyPlayer plays exists on the hero GLB", () => {
  const section = MODELS_TS.slice(MODELS_TS.indexOf("export function poseMeshyPlayer"));
  const played = [...section.matchAll(/a\.pose\("([^"]+)"/g)].map((m) => m[1]);
  assert.ok(played.length > 0, "no clips played");
  const buf = readFileSync(at("../../../public/models/shared_player_archer_a.glb"));
  const jsonLen = buf.readUInt32LE(12);
  const j = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));
  const clips = new Set((j.animations ?? []).map((a: { name?: string }) => a.name));
  for (const name of new Set(played)) assert.ok(clips.has(name), `poseMeshyPlayer plays missing clip ${name}`);
});

test("poseMeshyPlayer never plays a KayKit clip name", () => {
  const section = MODELS_TS.slice(MODELS_TS.indexOf("export function poseMeshyPlayer"));
  for (const kaykit of ["Walking_A", "Running_A", "Death_A", "Hit_A", "Blocking", "Spellcast_Shoot", "Dodge_Forward", "Sit_Floor_Idle", "Cheer", "Interact"]) {
    assert.ok(!section.includes(`"${kaykit}"`), `poseMeshyPlayer plays KayKit clip ${kaykit}`);
  }
});

test("the hero skin falls back to the procedural body when its load fails", () => {
  // buildPlayer loads the skin asynchronously and leaves playerSkin null on
  // rejection, so the procedural body stays visible (RealSkin's constructor
  // is what hides it). The skin load must go through REAL_SKIN_URL.
  assert.ok(GAME_TS.includes("falls back to the procedural body"), "Game.ts states no skin fallback");
  assert.ok(GAME_TS.includes("loadGobkit(REAL_SKIN_URL)"), "Game.ts does not load the skin from REAL_SKIN_URL");
});
