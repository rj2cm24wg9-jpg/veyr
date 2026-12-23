import test from "node:test";
import assert from "node:assert/strict";
import { ITEMS } from "../content.ts";
import { armourCode, armourFromCode, armourLook, wearsWool, wornGearCode } from "./gear.ts";

const BODY = ["head", "chest", "hands", "legs", "feet"];

// cloth, drawn by recolouring the body's own clothes (cloth.ts) and covered by the test below
const CLOTH = new Set(["arm_cloth"]);

test("every body armour piece has a visible style", () => {
  const missing = Object.values(ITEMS)
    .filter((d) => d.kind === "armour" && BODY.includes(d.slot) && !CLOTH.has(d.id))
    .filter((d) => !armourLook([d])[d.slot as "head"])
    .map((d) => d.id);
  assert.deepEqual(missing, []);
});

test("the wool every new character wakes in is drawn, and other players receive it", () => {
  assert.equal(wornGearCode([ITEMS.arm_cloth]), "-c---");
  assert.ok(wearsWool("-c---"));
  assert.deepEqual(armourFromCode("-c---"), {}, "wool adds no armour plates, on this client or an older one");
  assert.equal(wornGearCode([]), "-----");
  assert.ok(!wearsWool("-----") && !wearsWool("") && !wearsWool(undefined));
  const leather = ITEMS.arm_leather_chest;
  assert.equal(wornGearCode([leather]), armourCode(armourLook([leather])));
  assert.equal(wornGearCode([ITEMS.arm_cloth, ITEMS.arm_leather_head]), "lc---");
});

test("homestead pieces survive the multiplayer armour code", () => {
  const worn = ["arm_home_silver_head", "arm_home_hardened_vest", "arm_home_bronze_hands", "arm_home_rivet_legs", "arm_home_hound_boots"].map((id) => ITEMS[id]);
  const look = armourLook(worn);
  assert.equal(Object.keys(look).length, 5);
  assert.deepEqual(armourFromCode(armourCode(look)), look);
});

test("everything a character can equip reaches other players: as body armour, as a shield, in the hand, or as a trinket nobody draws", () => {
  for (const d of Object.values(ITEMS)) {
    if (d.slot === "none" || d.slot === "trinket") continue;
    if (d.slot === "main") assert.equal(d.kind, "weapon", d.id); // sent by id
    else if (d.slot === "off") assert.equal(d.moveset, "shield", `${d.id}: only the shield moveset sets the shield flag`);
    else assert.notEqual(wornGearCode([d]), "-----", `${d.id} would be invisible on another player`);
  }
});
