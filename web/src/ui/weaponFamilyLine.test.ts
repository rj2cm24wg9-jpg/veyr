import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AXE, axeDuration } from "../game/systems/combat/axe.ts";
import { BOW } from "../game/systems/combat/bow.ts";
import { DAGGER, daggerDuration } from "../game/systems/combat/dagger.ts";
import { GREATSWORD, gsDuration } from "../game/systems/combat/greatsword.ts";
import { attackDuration, attackOf } from "../game/systems/combat/movesets.ts";
import { weaponFamilyLine, type FamilyFightFlags } from "./weaponFamilyLine.ts";

// Accepted flags: shared movesets and the dagger's own moveset are on.
// Axe and greatsword still swing the shared mace moveset.
const FRESH: FamilyFightFlags = { dagger: true, axe: false, greatsword: false, movesets: true };

const round3 = (n: number) => Math.round(n * 1000) / 1000;

test("a fresh game states each family's light reach, swing time and arc", () => {
  assert.equal(weaponFamilyLine("sword", FRESH), "Fights: reach +0.7 m, light 0.38 s, arc 1.2");
  assert.equal(weaponFamilyLine("mace", FRESH), "Fights: reach +0.6 m, light 0.45 s, arc 1.3");
  assert.equal(weaponFamilyLine("spear", FRESH), "Fights: reach +1 m, light 0.36 s, arc 0.7");
  assert.equal(weaponFamilyLine("dagger", FRESH), "Fights: reach +0.4 m, light 0.31 s, arc 1");
  assert.equal(round3(attackDuration("axe", "light1")), 0.458);
  assert.equal(weaponFamilyLine("axe", FRESH), "Fights: reach +0.6 m, light 0.458 s, arc 1.3");
  assert.equal(round3(attackDuration("greatsword", "light1")), 0.524);
  assert.equal(weaponFamilyLine("greatsword", FRESH), "Fights: reach +0.6 m, light 0.524 s, arc 1.3");
  assert.equal(attackOf("axe", "light1"), attackOf("mace", "light1"));
  assert.equal(attackOf("greatsword", "light1"), attackOf("mace", "light1"));
});

test("the line is the moveset blow, not a new number", () => {
  const sword = attackOf("sword", "light1")!;
  assert.equal(sword.reach, 0.7);
  assert.equal(sword.arc, 1.2);
  assert.equal(attackDuration("sword", "light1"), 0.38);
  assert.equal(DAGGER.light[0].reach, 0.4);
  assert.equal(DAGGER.light[0].arc, 1);
  assert.equal(daggerDuration("light1"), 0.31);
  assert.equal(BOW.light[0].arc, 0.22);
  assert.equal(BOW.heavy.reach, 3);
  assert.equal(weaponFamilyLine("bow", FRESH), "Fights: arc 0.22, full draw reach +3 m");
  assert.equal(weaponFamilyLine("bow", { dagger: false, axe: false, greatsword: false, movesets: false }), "Fights: arc 0.22, full draw reach +3 m");
});

test("a family's own moveset replaces the shared one only while its flag is on", () => {
  assert.equal(weaponFamilyLine("dagger", { ...FRESH, dagger: false }), "Fights: reach +0.7 m, light 0.312 s, arc 1.2");
  assert.equal(round3(attackDuration("dagger", "light1")), 0.312);
  assert.equal(
    weaponFamilyLine("axe", { ...FRESH, axe: true }),
    `Fights: reach +${AXE.light[0].reach} m, light ${axeDuration("light1")} s, arc ${AXE.light[0].arc}`,
  );
  assert.equal(
    weaponFamilyLine("greatsword", { ...FRESH, greatsword: true }),
    `Fights: reach +${GREATSWORD.light[0].reach} m, light ${gsDuration("light1")} s, arc ${GREATSWORD.light[0].arc}`,
  );
  assert.equal(weaponFamilyLine("sword", { ...FRESH, movesets: false }), null);
  assert.equal(weaponFamilyLine("axe", { dagger: false, axe: false, greatsword: false, movesets: false }), null);
  assert.equal(weaponFamilyLine("dagger", { dagger: true, axe: false, greatsword: false, movesets: false }), "Fights: reach +0.4 m, light 0.31 s, arc 1");
});

test("fists, tools, staves and shields have no family swing to state", () => {
  for (const family of ["fists", "pick", "staff", "shield", "", "nope"]) {
    assert.equal(weaponFamilyLine(family, FRESH), null, family);
  }
});

test("fresh-game flags match the accepted set", () => {
  const src = readFileSync(new URL("./flags.ts", import.meta.url), "utf8");
  const accepted = src.match(/export const ACCEPTED[^=]*= \[([^\]]+)\]/)![1];
  assert.ok(accepted.includes('"movesets"') && accepted.includes('"cb09"'), accepted);
  assert.equal(accepted.includes('"cb10"'), false);
  assert.equal(accepted.includes('"cb11"'), false);
});

test("the item detail shows the family line once, from the live flags", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { weaponFamilyLine } from "./ui/weaponFamilyLine"'), "detail does not use the family line");
  assert.equal(src.split("weaponFamilyLine(").length - 1, 1, "family line computed more than once");
  assert.ok(src.includes('dagger: ff("cb09")'), "dagger line ignores its flag");
  assert.ok(src.includes('axe: ff("cb10")'), "axe line ignores its flag");
  assert.ok(src.includes('greatsword: ff("cb11")'), "greatsword line ignores its flag");
  assert.ok(src.includes('movesets: ff("movesets")'), "shared moveset line ignores its flag");
  assert.ok(src.includes("{fight && <p className=\"vm-sub\">{fight}</p>}"), "detail does not show the line");
});
