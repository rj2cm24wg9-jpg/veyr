import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ITEMS } from "../../data/items.ts";
import { CLIPS, hitWindow } from "../../engine/anim/markers.ts";
import { CHARGE_FULL, RUN_MIN_SPEED, SPECIALS, chargedDps, runDps, specialFor, specialOf, swordLightDps } from "./charged-run.ts";

// same-tier weapons, each family against the sword of its tier
const pairs: Record<string, Array<[string, string]>> = {
  sword: [["wpn_iron_sword", "wpn_iron_sword"], ["wpn_graveiron_sword", "wpn_graveiron_sword"]],
  dagger: [["wpn_steel_dagger", "wpn_steel_sword"], ["wpn_graveiron_dagger", "wpn_graveiron_sword"]],
  axe: [["wpn_iron_axe", "wpn_iron_sword"], ["wpn_graveiron_axe", "wpn_graveiron_sword"]],
  mace: [["wpn_iron_mace", "wpn_iron_sword"], ["wpn_blackiron_mace", "wpn_blackiron_sword"]],
  spear: [["wpn_iron_spear", "wpn_iron_sword"], ["wpn_steel_spear", "wpn_steel_sword"]],
  greatsword: [["wpn_steel_greatsword", "wpn_steel_sword"], ["wpn_grave_blade", "wpn_graveiron_sword"]],
};

test("§13.3 table: which families run and which charge", () => {
  const has = (f: string) => ({ run: !!specialOf(f, "run"), charged: !!specialOf(f, "charged") });
  assert.deepEqual(has("sword"), { run: true, charged: true });
  assert.deepEqual(has("dagger"), { run: true, charged: false }, "a dagger quicksteps instead of charging");
  assert.deepEqual(has("axe"), { run: false, charged: true });
  assert.deepEqual(has("mace"), { run: false, charged: true });
  assert.deepEqual(has("spear"), { run: true, charged: false }, "the spear's brace is not built here");
  assert.deepEqual(has("greatsword"), { run: true, charged: true });
  assert.deepEqual(has("fists"), { run: false, charged: false });
});

test("every special is on a swing clip with a real hit window, and is a real blow", () => {
  for (const [fam, m] of Object.entries(SPECIALS)) for (const d of Object.values(m)) {
    assert.ok(d.dmgMul > 0 && d.poise >= 0 && d.reach > 0 && (d.arc ?? 1) > 0 && d.dur > 0 && d.lunge >= 0, fam + d.name);
    assert.ok(CLIPS[d.clip]?.swing && hitWindow(d.clip, true).at < 1, fam + d.name);
    assert.ok(d.lunge <= 2.4, "no more than the old heavy lunge (the 9.5 m/s server check)");
  }
  assert.ok(SPECIALS.axe.charged!.arc! >= Math.PI - 1e-9 && SPECIALS.mace.charged!.arc! >= Math.PI - 1e-9, "spin and slam hit all around");
});

test("DPS within ±12% of the sword's own running and charged blows at the same tier (bot on a dummy)", () => {
  for (const [fam, ps] of Object.entries(pairs)) for (const [a, s] of ps) {
    if (specialOf(fam, "run")) {
      const r = runDps(fam, ITEMS[a]) / swordLightDps(ITEMS[s]);
      assert.ok(Math.abs(r - 1) <= 0.12, `${a} run ${r}`);
    }
    if (specialOf(fam, "charged")) {
      const c = chargedDps(fam, ITEMS[a]) / chargedDps("sword", ITEMS[s]);
      assert.ok(Math.abs(c - 1) <= 0.12, `${a} charged ${c}`);
    }
  }
});

test("a charged blow pays for its hold: it is no better than the sword's plain heavy cycle", () => {
  const sw = ITEMS.wpn_iron_sword;
  const heavyCycle = (sw.damage * 1.6) / (0.25 + 0.62 + 0.1125);
  assert.ok(chargedDps("sword", sw) <= heavyCycle * 1.12);
});

test("selection: charged needs a full hold, running needs a real sprint", () => {
  assert.equal(specialFor("sword", true, CHARGE_FULL, false, 0), "charged");
  assert.equal(specialFor("sword", true, CHARGE_FULL - 0.01, false, 0), undefined, "a short hold is the plain heavy");
  assert.equal(specialFor("sword", false, 0, true, RUN_MIN_SPEED), "run");
  assert.equal(specialFor("sword", false, 0, true, RUN_MIN_SPEED - 0.1), undefined);
  assert.equal(specialFor("sword", false, 0, false, 6), undefined, "not sprinting");
  assert.equal(specialFor("axe", false, 0, true, 6.4), undefined, "an axe has no running attack");
  assert.equal(specialFor("dagger", true, 2, false, 0), undefined, "a dagger has no charged attack");
});

test("Game.ts reads them behind veyrmarch.ff.cb13 only; flag registered; flag off is unchanged", () => {
  const game = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(game.includes('ff("cb13") ? specialFor('));
  assert.ok(game.includes("spDef ? spDef.dur :") && game.includes("spDef ? spDef.dmgMul :") && game.includes("spL ? spL.lunge :"));
  assert.ok(game.includes('swingSpecial && ff("cb13") ? specialOf('), "resolveSwing reads it only with the flag on");
  assert.ok(readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8").includes('"cb13"'));
});
