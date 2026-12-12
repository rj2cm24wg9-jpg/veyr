import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ITEMS } from "../../data/items.ts";
import { CLIPS, hitWindow } from "../../engine/anim/markers.ts";
import { AXE, CLEAVE_PIERCE, TEMPO, axeAttack, axeDuration, axeHeavyDps, axeLightDps, guardFactor, swordHeavyDps, swordLightDps } from "./axe.ts";

const pairs: Array<[string, string]> = [["wpn_iron_axe", "wpn_iron_sword"], ["wpn_graveiron_axe", "wpn_graveiron_sword"]];

test("the axe moveset has three lights and a heavy on swing clips with real hit windows", () => {
  assert.equal(AXE.light.length, 3);
  for (const a of [...AXE.light, AXE.heavy]) {
    assert.ok(a.stamina > 0 && a.dmgMul > 0 && a.poise >= 0 && a.reach > 0 && (a.arc ?? 1) > 0);
    assert.ok(CLIPS[a.clip]?.swing && hitWindow(a.clip, true).at > 0 && hitWindow(a.clip, true).at < 1, a.clip);
  }
  assert.equal(AXE.special, "cleave");
});

test("DPS within ±12% of the sword at the same tier, lights and heavy (bot on a dummy)", () => {
  for (const [a, s] of pairs) {
    const l = axeLightDps(ITEMS[a]).dps / swordLightDps(ITEMS[s]).dps;
    const h = axeHeavyDps(ITEMS[a]) / swordHeavyDps(ITEMS[s]);
    assert.ok(Math.abs(l - 1) <= 0.12, `${a} light ${l}`);
    assert.ok(Math.abs(h - 1) <= 0.12, `${a} heavy ${h}`);
  }
});

test("wide and slow: broader arc, longer recovery and more poise than the sword", () => {
  assert.ok((AXE.light[0].arc ?? 0) > 1.2 && (AXE.heavy.arc ?? 0) >= 2.3, "wider than the sword's 1.2 / 1.7 rad");
  assert.ok(TEMPO.light.every((t, i) => t > [0.38, 0.38, 0.5][i]) && TEMPO.heavy > 0.62);
  assert.ok(AXE.light[0].poise > 1 && AXE.heavy.poise > 4);
  assert.equal(axeAttack("light3").dmgMul, AXE.light[2].dmgMul);
  assert.equal(axeDuration("heavy"), TEMPO.heavy);
});

test("cleave ignores 40% of a frontal guard", () => {
  assert.equal(CLEAVE_PIERCE, 0.4);
  // a shield that cuts a blow to 50%: an axe lets 40% of the cut through (0.5 + 0.5 * 0.4)
  assert.ok(Math.abs(guardFactor(0.5, CLEAVE_PIERCE) - 0.7) < 1e-9);
  assert.ok(Math.abs(guardFactor(0.6, CLEAVE_PIERCE) - 0.76) < 1e-9);
  assert.equal(guardFactor(0.5), 0.5, "no pierce is the plain guard");
  assert.equal(guardFactor(1, CLEAVE_PIERCE), 1, "no guard stays no guard");
  assert.ok(guardFactor(0.5, 5) <= 1 && guardFactor(0.5, -1) === 0.5, "pierce is clamped");
});

test("Game.ts and Mob.takeHit use the axe rules only behind veyrmarch.ff.cb10, keeping the old rules otherwise", () => {
  const g = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  const m = readFileSync(new URL("../../play/mobs.ts", import.meta.url), "utf8");
  assert.ok(g.includes('ff("cb10")') && g.includes("axeDuration(") && g.includes("axeAttack("));
  assert.ok(m.includes('ff("cb10")') && m.includes("guardFactor(cfg.front, CLEAVE_PIERCE) : cfg.front"), "old guard kept for flag off");
  assert.ok(readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8").includes('"cb10"'));
});
