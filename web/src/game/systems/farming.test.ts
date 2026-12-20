import assert from "node:assert/strict";
import test from "node:test";
import { cropStage, farmIssue, FARM_PLOT, HARVEST_WHEAT } from "./farming.ts";
import { emptyHomestead, placementIssue, readHomestead, removalIssue, snapPiece } from "./homestead.ts";
import { BASE_RECIPES } from "../data/items.ts";

test("V10 wheat matures at 30 and 90 seconds of play time", () => {
  assert.equal(cropStage(undefined, 200), "empty");
  for (const [time, stage] of [[100, "sown"], [129, "sown"], [130, "sprout"], [189, "sprout"], [190, "ripe"]] as const)
    assert.equal(cropStage(100, time), stage);
});

test("V10 consumes one seed, refuses early or repeated actions, and supplies the existing flatbread recipe", () => {
  assert.match(farmIssue("plant", undefined, 100, 0)!, /one Wheat/);
  assert.equal(farmIssue("plant", undefined, 100, 1), null);
  assert.match(farmIssue("plant", 100, 100, 2)!, /already planted/);
  assert.match(farmIssue("harvest", 100, 189, 0)!, /not ready/);
  assert.equal(farmIssue("harvest", 100, 190, 0), null);
  assert.match(farmIssue("harvest", undefined, 190, 3)!, /not ready/);
  assert.equal(HARVEST_WHEAT, 3);
  assert.deepEqual(BASE_RECIPES.find((r) => r.id === "recipe_home_flatbread")?.inputs, [{ id: "mat_wheat", n: 2 }]);
});

test("V10 plots need bare ground and preserve crops across homestead decoding", () => {
  const crop = { ...snapPiece(FARM_PLOT, 13, -38, 0), plantedAt: 0 };
  const floor = snapPiece("floor", 13, -38, 0);
  const save = { ...emptyHomestead(), pieces: [crop] };
  assert.match(placementIssue(save, floor)!, /bare ground/);
  assert.match(placementIssue({ ...save, pieces: [floor] }, crop)!, /bare ground/);
  assert.match(removalIssue(save, crop)!, /Harvest/);
  assert.deepEqual(readHomestead(JSON.parse(JSON.stringify(save))), save);
});
