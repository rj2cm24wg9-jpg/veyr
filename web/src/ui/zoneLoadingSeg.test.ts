import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("./ZoneLoading.tsx", import.meta.url), "utf8");

// The section and its progress meter each built the same
// "Loading <zone>" label; now one const feeds both.
test("loading label is built once for section and meter", () => {
  assert.equal(src.split("`Loading ${name}`").length - 1, 1, "loading label must be built once");
  assert.ok(src.includes("const label = `Loading ${name}`;"), "loading label const missing");
});
