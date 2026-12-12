import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SWAP_CANCEL_AT, SWAP_TIME, altAfterEquip, altValid, rollAllowed, swapPlan, swapping } from "./weapon-swap.ts";

const bag = (alt = false) => [
  { uid: "a", def: "wpn_iron_sword", equipped: true },
  { uid: "b", def: "wpn_iron_axe", equipped: false },
  { uid: "c", def: "wpn_steel_greatsword", equipped: false },
  { uid: "h", def: "arm_cloth", equipped: true },
  { uid: "s", def: "arm_iron_shield", equipped: false },
  { uid: "x", def: "mat_leather", equipped: false },
];

test("§13.3 timing: a 0.3 s swap, cancellable into a roll from 0.15 s", () => {
  assert.equal(SWAP_TIME, 0.3);
  assert.equal(SWAP_CANCEL_AT, 0.15);
  assert.equal(swapping(0), true);
  assert.equal(swapping(0.29), true);
  assert.equal(swapping(0.3), false);
  assert.equal(swapping(-1), false, "no swap under way");
  assert.equal(rollAllowed(0.14), false);
  assert.equal(rollAllowed(0.15), true);
  assert.equal(rollAllowed(Infinity), true);
});

test("the alternate must be a main-hand weapon in the bag and not the one in hand", () => {
  assert.equal(altValid(bag(), "b"), true);
  assert.equal(altValid(bag(), "a"), false, "already in hand");
  assert.equal(altValid(bag(), "s"), false, "a shield is not a weapon");
  assert.equal(altValid(bag(), "x"), false);
  assert.equal(altValid(bag(), "gone"), false);
  assert.equal(altValid(bag(), null), false);
});

test("a swap exchanges the two weapons; with no alternate there is nothing to do", () => {
  assert.deepEqual(swapPlan(bag(), "b"), { equipUid: "b", newAlt: "a" });
  assert.equal(swapPlan(bag(), null), null);
  assert.equal(swapPlan(bag(), "a"), null);
  // swap twice: back to where we started
  const items = bag().map((s) => ({ ...s, equipped: s.uid === "b" || s.uid === "h" }));
  assert.deepEqual(swapPlan(items, "a"), { equipUid: "a", newAlt: "b" });
});

test("equipping a new main weapon makes the replaced one the alternate; armour and bad targets leave it", () => {
  assert.equal(altAfterEquip(bag(), "c", null), "a");
  assert.equal(altAfterEquip(bag(), "c", "b"), "a", "the replaced weapon wins over the old alternate");
  assert.equal(altAfterEquip(bag(), "s", "b"), "b", "a shield is not a main weapon");
  assert.equal(altAfterEquip(bag(), "a", "b"), "b", "already equipped");
  assert.equal(altAfterEquip(bag(), "c", "gone"), "a");
  assert.equal(altAfterEquip(bag(), "nope", "gone"), null);
});

test("alt_uid is an additive column in schema.sql and a standalone migration, with no function touching it", () => {
  const schema = readFileSync(new URL("../../../../server/schema.sql", import.meta.url), "utf8");
  assert.equal(schema.match(/alter table vm_characters add column if not exists alt_uid text;/g)?.length, 1);
  assert.ok(!/alt_uid text\s+not null/i.test(schema), "nullable: every existing row loads");
  const mig = readFileSync(new URL("../../../../server/migrations/CB-16_alt_uid.sql", import.meta.url), "utf8");
  assert.ok(mig.includes("add column if not exists alt_uid text;"));
  assert.ok(!/create or replace function/i.test(mig), "no function changes");
});

test("Game.ts reads it behind veyrmarch.ff.cb16 only; flag registered; no stat is an input", () => {
  const game = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(game.includes('if (!ff("cb16") || mode !== "play" || P.dead || riding) return;'));
  assert.ok(game.includes('if (ff("cb16") && swapping(playTime - swapAt)) return;'), "attack and block wait out the swap");
  assert.ok(game.includes('if (ff("cb16") && d.slot === "main") setAlt('));
  assert.ok(game.includes('if (e.code === "KeyR" && ff("cb16")) press("swap");'), "flag off: R still locks");
  assert.ok(readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8").includes('"cb16"'));
});
