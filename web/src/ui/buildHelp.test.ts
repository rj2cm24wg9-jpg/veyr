import test from "node:test";
import assert from "node:assert/strict";
import { undiscoveredLabel } from "./buildHelp.ts";

test("undiscovered pieces label agrees in number", () => {
  assert.equal(undiscoveredLabel(30, 29), "1 more piece to discover: carry new materials to see them.");
  assert.equal(undiscoveredLabel(30, 28), "2 more pieces to discover: carry new materials to see them.");
  assert.equal(undiscoveredLabel(30, 30), "");
});
