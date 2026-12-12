import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ITEMS } from "../../data/items.ts";
import { CLIPS, hitWindow } from "../../engine/anim/markers.ts";
import {
  BACKSTAB_MUL, DAGGER, QUICKSTEP, TEMPO, daggerAttack, daggerDuration, daggerHeavyDps, daggerLightDps, openingMul, swordHeavyDps, swordLightDps,
} from "./dagger.ts";

const pairs: Array<[string, string]> = [["wpn_stone_knife", "wpn_copper_sword"], ["wpn_steel_dagger", "wpn_steel_sword"], ["wpn_graveiron_dagger", "wpn_graveiron_sword"]];

test("the dagger moveset has three lights and a heavy, each on a swing clip with a real hit window", () => {
  assert.equal(DAGGER.light.length, 3);
  for (const a of [...DAGGER.light, DAGGER.heavy]) {
    assert.ok(a.stamina > 0 && a.dmgMul > 0 && a.poise >= 0 && a.reach > 0 && (a.arc ?? 1) > 0);
    assert.ok(CLIPS[a.clip]?.swing && hitWindow(a.clip, true).at > 0 && hitWindow(a.clip, true).at < 1, a.clip);
  }
  assert.equal(DAGGER.special, "quickstep");
});

test("DPS within ±12% of the sword at the same tier, lights and heavy (bot on a dummy)", () => {
  for (const [d, s] of pairs) {
    const dl = daggerLightDps(ITEMS[d]).dps / swordLightDps(ITEMS[s]).dps;
    const dh = daggerHeavyDps(ITEMS[d]) / swordHeavyDps(ITEMS[s]);
    assert.ok(Math.abs(dl - 1) <= 0.12, `${d} light ${dl}`);
    assert.ok(Math.abs(dh - 1) <= 0.12, `${d} heavy ${dh}`);
  }
});

test("the dagger is faster and cheaper than the sword: close and quick, not heavier", () => {
  assert.ok(TEMPO.light.every((t, i) => t < [0.38, 0.38, 0.5][i]) && TEMPO.heavy < 0.62);
  for (const [d, s] of pairs) assert.ok(daggerLightDps(ITEMS[d]).stamPerSec < swordLightDps(ITEMS[s]).stamPerSec * 1.001);
  assert.ok(DAGGER.light[0].reach < 0.7 && (DAGGER.light[0].arc ?? 9) < 1.2, "shorter and narrower than the sword's 0.7 m / 1.2 rad");
  assert.equal(daggerAttack("light3").dmgMul, DAGGER.light[2].dmgMul);
  assert.equal(daggerDuration("heavy"), TEMPO.heavy);
});

test("a dagger backstab is ×2.0; everything else keeps the ×1.25 opening", () => {
  assert.equal(BACKSTAB_MUL, 2);
  assert.equal(openingMul("dagger", "Backstab"), 2);
  assert.equal(openingMul("dagger", "Reeling"), 1.25);
  assert.equal(openingMul("sword", "Backstab"), 1.25);
});

test("quickstep is shorter, cheaper and has fewer invulnerable frames than the roll (0.46 s, 20 stamina, 0.32 s)", () => {
  assert.ok(QUICKSTEP.duration < 0.46 && QUICKSTEP.iframe < 0.32 && QUICKSTEP.iframe < QUICKSTEP.duration);
  assert.ok(QUICKSTEP.staminaMul < 1 && QUICKSTEP.staminaMul > 0);
});

test("Game.ts uses the dagger rules only for daggers behind veyrmarch.ff.cb09 and keeps the old chain otherwise", () => {
  const g = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(g.includes('ff("cb09")') && g.includes("daggerDuration(") && g.includes("openingMul(") && g.includes("QUICKSTEP"));
  assert.ok(g.includes("0.62 * swingScale(w)") && g.includes("dmg * (dgDef ? openingMul(w.family, openWord) : 1.25)"), "old chain and the ×1.25 opening kept for every other weapon");
  assert.ok(readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8").includes('"cb09"'));
});
