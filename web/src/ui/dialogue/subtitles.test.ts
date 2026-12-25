import { test } from "node:test";
import assert from "node:assert/strict";
import { subtitleMs } from "./subtitles.ts";

test("a short line keeps the 4.2 s it always had; a long one stays longer, up to 10 s", () => {
  assert.equal(subtitleMs("You're late."), 4200);
  assert.equal(subtitleMs("x".repeat(60)), 5700);
  assert.equal(subtitleMs("x".repeat(400)), 10_000);
});
