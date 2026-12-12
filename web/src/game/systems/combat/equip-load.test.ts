import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ITEMS } from "../../data/items.ts";
import { HEAVY_FROM, MEDIUM_FROM, ROLL, equipLoad, loadBand, rollFor, rollSpeedMul } from "./equip-load.ts";

const set = (...ids: string[]) => ids.map((i) => ITEMS[i]);
const GRAVE = ["arm_gi_head", "arm_gi_chest", "arm_gi_hands", "arm_gi_legs", "arm_gi_feet"];

test("§13.1 roll table: light unchanged, medium 0.52 s / 0.30 s, heavy 0.58 s / 0.28 s", () => {
  assert.deepEqual(ROLL.light, { dur: 0.46, iframe: 0.32 });
  assert.deepEqual(ROLL.medium, { dur: 0.52, iframe: 0.3 });
  assert.deepEqual(ROLL.heavy, { dur: 0.58, iframe: 0.28 });
  assert.ok(ROLL.light.dur < ROLL.medium.dur && ROLL.medium.dur < ROLL.heavy.dur);
  assert.ok(ROLL.light.iframe > ROLL.medium.iframe && ROLL.medium.iframe > ROLL.heavy.iframe);
});

test("bands by body-armour load; shields, trinkets and weapons do not count", () => {
  assert.equal(loadBand(0), "light");
  assert.equal(loadBand(MEDIUM_FROM - 1), "light");
  assert.equal(loadBand(MEDIUM_FROM), "medium");
  assert.equal(loadBand(HEAVY_FROM - 1), "medium");
  assert.equal(loadBand(HEAVY_FROM), "heavy");
  assert.equal(equipLoad([]), 0);
  assert.equal(equipLoad(set("arm_gi_shield", "wpn_iron_sword", "trk_hound_bell")), 0);
  assert.equal(equipLoad(set(...GRAVE)), 79);
});

test("real sets land where the design wants them: bare and light gear light, a full grave-iron set heavy", () => {
  assert.equal(rollFor(set("arm_cloth")), ROLL.light);
  assert.equal(rollFor(set(...GRAVE)), ROLL.heavy);
  assert.equal(rollFor(set("arm_gi_chest", "arm_gi_legs")), ROLL.medium, "chest + legs alone is 44");
  assert.equal(rollFor(set(...GRAVE, "arm_gi_shield")), ROLL.heavy, "a shield does not tip a band");
});

test("a longer roll covers the same ground (same distance, lower speed), never faster than today", () => {
  const dist = (dur: number) => { let d = 0; const n = 1000; for (let i = 0; i < n; i++) d += 9 * (1 - (i / n) * 0.55) * rollSpeedMul(dur) * (dur / n); return d; };
  assert.ok(Math.abs(dist(0.58) - dist(0.46)) < 1e-9 && Math.abs(dist(0.52) - dist(0.46)) < 1e-9);
  assert.equal(rollSpeedMul(0.46), 1);
  assert.ok(rollSpeedMul(0.58) < 1, "so the 9.5 m/s server check cannot be reached");
});

test("equip load never touches defence or damage; Game.ts reads it behind veyrmarch.ff.cb12 only", () => {
  const game = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(game.includes('!qstep && ff("cb12") ? rollFor(equippedDefs()) : null'));
  assert.ok(game.includes("load ? load.dur : 0.46") && game.includes("load ? load.iframe : 0.32"), "flag off keeps 0.46 / 0.32");
  assert.ok(game.includes("* rollMul"));
  const gd = game.slice(game.indexOf("function gearDefence()"), game.indexOf("function setWorn"));
  assert.ok(!gd.includes("cb12") && !gd.includes("equipLoad"), "defence is not an input");
  assert.ok(readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8").includes('"cb12"'));
});
