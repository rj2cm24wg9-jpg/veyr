import { test } from "node:test";
import assert from "node:assert/strict";
import { foeContact, foeMeleeWeapon, meleeWeapon, questAudioTransition, ridingGait, shieldContact, waterContact } from "./audioGameplay.ts";

test("weapon audio keeps the equipped family and only classifies known foe contacts", () => {
  assert.equal(meleeWeapon("greatsword"), "greatsword");
  assert.equal(meleeWeapon("staff"), "staff");
  assert.equal(meleeWeapon("fists"), "fists");
  assert.equal(meleeWeapon("bow"), undefined);
  assert.equal(foeMeleeWeapon("undead_knight", false), "greatsword");
  assert.equal(foeMeleeWeapon("drowned", false), "fists");
  assert.equal(foeMeleeWeapon("standard_bearer", true), undefined);
  assert.equal(foeMeleeWeapon("skeleton", false), undefined);
  assert.equal(foeContact("skeleton"), "bone");
  assert.equal(foeContact("black_guard"), "metal");
  assert.equal(foeContact("wolf"), "flesh");
  assert.equal(shieldContact("arm_home_silver_shield"), "metal");
  assert.equal(shieldContact("arm_oak_shield"), "shield");
});

test("locomotion audio follows actual speed and water boundary crossings", () => {
  assert.equal(ridingGait(0, true), undefined);
  assert.equal(ridingGait(2, true), "walk");
  assert.equal(ridingGait(7, true), "trot");
  assert.equal(ridingGait(9, true), "gallop");
  assert.equal(ridingGait(9, false), "trot");
  assert.equal(waterContact(0.3, 0.5), "enter");
  assert.equal(waterContact(0.5, 0.3), "exit");
  assert.equal(waterContact(0.5, 0.6), undefined);
  assert.equal(waterContact(0.1, 0.3), undefined);
});

test("quest audio only responds to real quest state changes", () => {
  const start = { s: 0, b: 0, done: false };
  const next = { ...start, s: 1 };
  const done = { ...next, done: true };
  assert.deepEqual(questAudioTransition("q_bell", undefined, start), { type: "start", questId: "q_bell" });
  assert.deepEqual(questAudioTransition("q_bell", start, next), { type: "objective", questId: "q_bell", stage: "1" });
  assert.deepEqual(questAudioTransition("q_bell", next, done), { type: "complete", questId: "q_bell", stage: "1" });
  assert.deepEqual(questAudioTransition("q_keep", next, done), { type: "chapter", chapterId: "q_keep" });
  assert.equal(questAudioTransition("q_bell", start, { ...start, b: 4 }), undefined);
  assert.equal(questAudioTransition("q_bell", next, start), undefined);
  assert.equal(questAudioTransition("q_bell", done, done), undefined);
  assert.equal(questAudioTransition("q_bell", next, undefined), undefined);
});
