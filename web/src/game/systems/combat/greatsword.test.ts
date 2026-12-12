import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ITEMS } from "../../data/items.ts";
import { CLIPS, hitWindow } from "../../engine/anim/markers.ts";
import {
  BARE_BLOCK, GREATSWORD, GREAT_BLOCK, HYPER_DAMAGE, HYPER_FROM, TEMPO, blockOf, gsAttack, gsDuration, gsHeavyDps, gsLightDps, hyperActive, swordHeavyDps, swordLightDps,
} from "./greatsword.ts";

const pairs: Array<[string, string]> = [["wpn_steel_greatsword", "wpn_steel_sword"], ["wpn_grave_blade", "wpn_graveiron_sword"], ["wpn_finlay_longsword", "wpn_blackiron_sword"]];

test("the greatsword moveset has three lights and a heavy on swing clips with real hit windows", () => {
  assert.equal(GREATSWORD.light.length, 3);
  for (const a of [...GREATSWORD.light, GREATSWORD.heavy]) {
    assert.ok(a.stamina > 0 && a.dmgMul > 0 && a.poise >= 0 && a.reach > 0 && (a.arc ?? 1) > 0);
    assert.ok(CLIPS[a.clip]?.swing && hitWindow(a.clip, true).at > 0 && hitWindow(a.clip, true).at < 1, a.clip);
  }
  assert.equal(GREATSWORD.special, "hyperArmour");
  assert.equal(GREATSWORD.heavy.hyperFrom, HYPER_FROM);
});

test("DPS within ±12% of the sword at the same tier, lights and heavy (bot on a dummy)", () => {
  for (const [g, s] of pairs) {
    const l = gsLightDps(ITEMS[g]).dps / swordLightDps(ITEMS[s]).dps;
    const h = gsHeavyDps(ITEMS[g]) / swordHeavyDps(ITEMS[s]);
    assert.ok(Math.abs(l - 1) <= 0.12, `${g} light ${l}`);
    assert.ok(Math.abs(h - 1) <= 0.12, `${g} heavy ${h}`);
  }
});

test("slow and heavy: longer swings, more poise than the sword", () => {
  assert.ok(TEMPO.light.every((t, i) => t > [0.38, 0.38, 0.5][i]) && TEMPO.heavy > 0.62);
  assert.ok(GREATSWORD.light[0].poise > 3 && GREATSWORD.heavy.poise >= 9);
  assert.equal(gsAttack("light3").dmgMul, GREATSWORD.light[2].dmgMul);
  assert.equal(gsDuration("heavy"), TEMPO.heavy);
});

test("hyper-armour covers only the heavy, from its armoured fraction on", () => {
  assert.equal(hyperActive("heavy", 0.1), false);
  assert.equal(hyperActive("heavy", HYPER_FROM), true);
  assert.equal(hyperActive("heavy", 0.9), true);
  assert.equal(hyperActive("light1", 0.5), false);
  assert.equal(hyperActive("none", 0), false);
  assert.ok(HYPER_DAMAGE < 1 && HYPER_DAMAGE > 0.5, "a cut, not immunity");
});

test("shieldless block: a greatsword with no shield guards better and cheaper than a bare block", () => {
  assert.equal(blockOf("greatsword", false, true), GREAT_BLOCK);
  assert.equal(blockOf("greatsword", true, true), null, "a shield's own block applies");
  assert.equal(blockOf("sword", false, true), null);
  assert.equal(blockOf("greatsword", false, false), null);
  assert.ok(GREAT_BLOCK.cut < BARE_BLOCK.cut && GREAT_BLOCK.cut > 0.3, "between a bare block and a shield's 0.3");
  assert.ok(GREAT_BLOCK.stam < BARE_BLOCK.stam);
});

test("Game.ts reads the greatsword behind veyrmarch.ff.cb11 only; flag registered; flag off is unchanged", () => {
  const game = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(game.includes('ff("cb11")') && game.includes("gsDuration(") && game.includes("gsAttack(") && game.includes("hyperActive("));
  assert.ok(game.includes("blockOf(mainWeapon().family, P.shield, true) : null"), "the new block is gated");
  assert.ok(game.includes("const hyper = ff(\"cb11\") &&"), "hyper-armour is gated");
  assert.ok(readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8").includes('"cb11"'));
});
