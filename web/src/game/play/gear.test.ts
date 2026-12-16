import test from "node:test";
import assert from "node:assert/strict";
import { ITEMS } from "../content.ts";
import { armourCode, armourFromCode, armourLook } from "./gear.ts";

const BODY = ["head", "chest", "hands", "legs", "feet"];
// the hero's own tunic: wearing it adds nothing over the bare model
const PLAIN = new Set(["arm_cloth"]);

test("every body armour piece has a visible style", () => {
  const missing = Object.values(ITEMS)
    .filter((d) => d.kind === "armour" && BODY.includes(d.slot) && !PLAIN.has(d.id))
    .filter((d) => !armourLook([d])[d.slot as "head"])
    .map((d) => d.id);
  assert.deepEqual(missing, []);
});

test("homestead pieces survive the multiplayer armour code", () => {
  const worn = ["arm_home_silver_head", "arm_home_hardened_vest", "arm_home_bronze_hands", "arm_home_rivet_legs", "arm_home_hound_boots"].map((id) => ITEMS[id]);
  const look = armourLook(worn);
  assert.equal(Object.keys(look).length, 5);
  assert.deepEqual(armourFromCode(armourCode(look)), look);
});
