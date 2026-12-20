import test from "node:test";
import assert from "node:assert/strict";
import { pieceLabel, undiscoveredLabel } from "./buildHelp.ts";

test("undiscovered pieces label agrees in number", () => {
  assert.equal(undiscoveredLabel(30, 29), "1 more piece to discover: carry new materials to see them.");
  assert.equal(undiscoveredLabel(30, 28), "2 more pieces to discover: carry new materials to see them.");
  assert.equal(undiscoveredLabel(30, 30), "");
});

test("build picker label names the piece and its material cost", () => {
  const names: Record<string, string> = { mat_wood: "Wood", mat_stone: "Stone" };
  assert.equal(pieceLabel("Wall", [["mat_wood", 4]], (id) => names[id]), "Wall: 4 Wood");
  assert.equal(pieceLabel("Doorway", [["mat_wood", 3], ["mat_stone", 2]], (id) => names[id]), "Doorway: 3 Wood, 2 Stone");
  assert.equal(pieceLabel("Wall", [["mat_wood", 4]], () => undefined), "Wall: 4 mat_wood");
});
