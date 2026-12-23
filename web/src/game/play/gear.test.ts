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

test("studded bracers and trail boots look unlike leather gloves and houndhide boots, here and on another player", () => {
  const look = (id: string) => armourLook([ITEMS[id]]);
  for (const [mine, theirs] of [["arm_hunter_hands", "arm_leather_hands"], ["arm_home_hound_boots", "arm_hound_feet"]]) {
    assert.notEqual(armourCode(look(mine)), armourCode(look(theirs)), mine);
    assert.deepEqual(armourFromCode(armourCode(look(mine))), look(mine), mine);
  }
});

test("every trinket is seen on the wearer and by others, and older gear codes still read", () => {
  const seen = new Set<string>();
  for (const id of ["trk_home_amethyst_ring", "trk_home_sapphire_amulet", "trk_home_ruby_amulet", "trk_hound_bell"]) {
    const look = armourLook([ITEMS[id], ITEMS.arm_iron_chest]);
    assert.ok(look.trinket, id);
    seen.add(look.trinket);
    assert.deepEqual(armourFromCode(armourCode(look)), look, id);
  }
  assert.equal(seen.size, 4, "each its own look");
  // five letters as before when no trinket is worn, so a code from an older client reads the same
  const plain = armourLook([ITEMS.arm_iron_chest]);
  assert.equal(armourCode(plain).length, 5);
  assert.deepEqual(armourFromCode(armourCode(plain)), plain);
});
