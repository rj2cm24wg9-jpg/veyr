import assert from "node:assert/strict";
import { test } from "node:test";
import { craftAudioStation, herbNode } from "./lifeGameplay.ts";

test("craft sounds follow the actual station, including homestead stations", () => {
  assert.equal(craftAudioStation("bench"), "workbench");
  assert.equal(craftAudioStation("base_workbench"), "workbench");
  assert.equal(craftAudioStation("blacksmith"), "forge");
  assert.equal(craftAudioStation("base_forge"), "forge");
  assert.equal(craftAudioStation("base_anvil"), "anvil");
  assert.equal(craftAudioStation("alchemist"), "alchemy");
  assert.equal(craftAudioStation("base_alchemy"), "alchemy");
  assert.equal(craftAudioStation("base_rack"), "tanning");
  assert.equal(craftAudioStation("cook"), "cooking");
  assert.equal(craftAudioStation("base_campfire"), "cooking");
  assert.equal(craftAudioStation("hand"), undefined);
  assert.equal(craftAudioStation("enchanter"), undefined);
  assert.equal(craftAudioStation("armourer"), undefined);
  assert.equal(craftAudioStation("base_furnace"), undefined);
});

test("only authored herb nodes use the pick cue, not fibre or mining nodes", () => {
  for (const kind of ["marigold", "rotcap", "widowsveil"]) assert.ok(herbNode(kind));
  for (const kind of ["fibre", "flint", "stone", "wood"]) assert.ok(!herbNode(kind));
});
