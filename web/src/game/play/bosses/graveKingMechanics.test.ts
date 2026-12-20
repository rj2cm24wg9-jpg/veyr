import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { GRAVE_KING_ATTACKS, GRAVE_KING_BODY, GRAVE_KING_ENRAGE, GRAVE_KING_HAZARD, graveAttackClip, graveAttackFor, graveDamage, graveDefence, graveEnrages, graveParryBonus, graveParty, gravePhase, graveRecovery, graveUniqueDrops, type GraveAttack } from "./graveKingMechanics.ts";

test("phases use the actual HP pool and introduce distinct tells", () => {
  assert.deepEqual([2600, 1613, 1612, 729, 728, 1].map((hp) => gravePhase(hp, 2600)), [1, 1, 2, 2, 3, 3]);
  assert.equal(gravePhase(0, 0), 1);
  assert.deepEqual([graveAttackFor(1, 0), graveAttackFor(2, 0), graveAttackFor(3, 0), graveAttackFor(3, 1)], ["cleave", "thrust", "chop", "cleave"]);
  assert.ok(graveRecovery(1, false) > graveRecovery(3, false));
});

test("desperation starts at low HP or timeout, briefly warns, and keeps pressure below Stevie's", () => {
  assert.equal(graveEnrages(339, 2600, 149.99), false);
  assert.equal(graveEnrages(338, 2600, 0), true);
  assert.equal(graveEnrages(2600, 2600, 150), true);
  assert.equal(graveEnrages(0, 2600, 151), false);
  assert.ok(GRAVE_KING_ENRAGE.warning >= 2);
  assert.ok(graveRecovery(3, true) < graveRecovery(3, false));
  assert.ok(graveRecovery(3, true) > 1.4);
  assert.deepEqual(Object.values(GRAVE_KING_ATTACKS).map((a) => graveDamage(a.damage, true)), [7, 9, 11]);
  assert.ok(Object.values(GRAVE_KING_ATTACKS).every((a) => a.tell > 1));
  assert.ok(graveDamage(GRAVE_KING_HAZARD.damage, true) < 16);
});

test("co-op respects the authoritative legacy pool and caps summons for any party input", () => {
  assert.deepEqual([1, 2, 3, 4].map((n) => graveParty(n).legacyHp), [2600, 4290, 5980, 7670]);
  for (const n of [1, 2, 3, 4]) assert.equal(graveParty(n).legacyHp, bossHp(BOSSES.grave_king, n));
  assert.deepEqual([0, 2, 3, 10, NaN].map((n) => graveParty(n).adds), [1, 1, 2, 2, 1]);
});

test("rolls beat every blow, amber can be blocked or parried, and red must be dodged", () => {
  assert.equal(graveDefence("cleave", 0.35, false, true), "parry");
  assert.equal(graveDefence("thrust", 0.36, false, true), "block");
  assert.equal(graveDefence("chop", 0, false, true), "hit");
  assert.equal(graveDefence("chop", 0, true, true), "dodge");
  assert.equal(graveDefence("cleave", 0, false, false), "hit");
  assert.equal(0.22 + graveParryBonus("grave_king"), 0.36);
  assert.equal(graveParryBonus("stevie"), 0);
});

test("every attack resolves to a tracked skeleton-warrior clip, never to Idle", () => {
  const glb = readFileSync(new URL(`../../../../public${GRAVE_KING_BODY}`, import.meta.url));
  const json = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  const names = new Set(json.animations.filter((a: { channels: unknown[] }) => a.channels.length > 0).map((a: { name: string }) => a.name));
  for (const move of Object.keys(GRAVE_KING_ATTACKS) as GraveAttack[]) {
    assert.equal(graveAttackClip(move, names), GRAVE_KING_ATTACKS[move].clip);
    assert.equal(graveAttackClip(move, new Set(["Idle"])), null);
  }
  for (const name of ["Spellcast_Raise", "Spellcast_Shoot", "Death_A", "Walking_D_Skeletons", "Hit_A"]) assert.ok(names.has(name));
});

test("the unique drops are the existing once-only realm rewards, not new item IDs", () => {
  assert.deepEqual(graveUniqueDrops(), [["wpn_grave_blade", 1], ["wpn_soulbreaker_pick", 1]]);
  assert.equal(BOSSES.grave_king.flag, "grave_king");
});
