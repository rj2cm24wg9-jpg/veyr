import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ITEMS } from "../../data/items.ts";
import { MOVESETS, attackDuration, attackOf, attackStamina, movesetFamily, movesetFor, sustainedHeavy, sustainedLight } from "./movesets.ts";
import { CLIPS } from "../../engine/anim/markers.ts";
import { attackFor } from "./types.ts";

const W = (id: string) => ITEMS[id];

test("sword, mace and spear each have three lights and a heavy, with sane numbers", () => {
  for (const [name, m] of Object.entries(MOVESETS)) {
    assert.equal(m.light.length, 3, name);
    for (const a of [...m.light, m.heavy]) {
      assert.ok(a.stamina > 0 && a.dmgMul > 0 && a.poise >= 0 && a.reach > 0 && (a.arc ?? 1) > 0, name);
      assert.ok(CLIPS[a.clip]?.swing, `${name} clip ${a.clip} is a swing clip`);
    }
  }
});

test("dagger maps to sword; axe and greatsword to mace; others keep the old chain", () => {
  assert.equal(movesetFamily("dagger"), "sword");
  assert.equal(movesetFamily("axe"), "mace");
  assert.equal(movesetFamily("greatsword"), "mace");
  for (const f of ["fists", "pick", "shield", "", "bow"]) assert.equal(movesetFor(f), undefined, f);
});

test("families are distinguishable by feel: reach, poise, arc and tempo differ", () => {
  const s = MOVESETS.sword, m = MOVESETS.mace, p = MOVESETS.spear;
  assert.ok(p.light[0].reach > s.light[0].reach && s.light[0].reach > m.light[0].reach, "spear reaches furthest");
  assert.ok(m.heavy.poise > s.heavy.poise && s.heavy.poise > p.heavy.poise, "mace breaks poise most");
  assert.ok((p.light[0].arc ?? 0) < (s.light[0].arc ?? 0), "spear arc is narrow");
  assert.ok(attackDuration("mace", "light1") > attackDuration("sword", "light1"), "mace is slower");
  assert.ok(attackDuration("spear", "light1") < attackDuration("sword", "light1"), "spear jabs quicker");
  assert.equal(attackFor(m, "light3")?.clip, "light3");
});

test("DPS within ±12% and sustained stamina within ±15% of the sword (iron tier, bot on a dummy)", () => {
  const ref = sustainedLight(W("wpn_iron_sword")), refH = sustainedHeavy(W("wpn_iron_sword"));
  for (const id of ["wpn_iron_mace", "wpn_iron_spear"]) {
    const l = sustainedLight(W(id)), h = sustainedHeavy(W(id));
    assert.ok(Math.abs(l.dps / ref.dps - 1) <= 0.12, `${id} light dps ${l.dps / ref.dps}`);
    assert.ok(Math.abs(l.stamPerSec / ref.stamPerSec - 1) <= 0.15, `${id} light stamina ${l.stamPerSec / ref.stamPerSec}`);
    assert.ok(Math.abs(h.dps / refH.dps - 1) <= 0.12, `${id} heavy dps ${h.dps / refH.dps}`);
    assert.ok(Math.abs(h.stamPerSec / refH.stamPerSec - 1) <= 0.15, `${id} heavy stamina ${h.stamPerSec / refH.stamPerSec}`);
  }
});

test("a greatsword keeps its own, larger stamina cost and slower swing", () => {
  const gs = W("wpn_grave_blade"), sword = W("wpn_iron_sword");
  const def = attackOf("greatsword", "light1")!;
  assert.ok(attackStamina(def, gs.stamLight, false) > attackStamina(attackOf("sword", "light1")!, sword.stamLight, false));
  assert.ok(attackDuration("greatsword", "light1") > attackDuration("mace", "light1"));
  assert.ok(attackDuration("dagger", "light1") < attackDuration("sword", "light1"));
});

test("stamina with the flag matches the old formula for a sword (16 per swing for an iron sword)", () => {
  const w = W("wpn_iron_sword");
  assert.equal(attackStamina(attackOf("sword", "light1")!, w.stamLight, false), Math.round(w.stamLight * 1.4 + 2));
  assert.equal(attackStamina(attackOf("sword", "heavy")!, w.stamHeavy, true), Math.round(w.stamHeavy * 1.3 + 2));
});

test("Game.ts reads the moveset only behind veyrmarch.ff.movesets and leaves the old chain otherwise", () => {
  const src = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(src.includes('ff("movesets")') && src.includes("attackOf(w.family"));
  assert.ok(src.includes("0.62 * swingScale(w)") && src.includes('P.action === "light3" ? 1.2 : 1'), "old chain kept for flag off");
  const flags = readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8");
  assert.ok(flags.includes('"movesets"'));
});
