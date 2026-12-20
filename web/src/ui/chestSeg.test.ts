import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Chest withdraw buttons show "×n" stored but announced only
// "Take <name>", so the stored count was visual-only. Homestead.tsx
// is JSX, so pin the label in source.
test("chest withdraw announces the stored count", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(!src.includes("aria-label={`Take ${name}`}"), "withdraw label still hides count");
  assert.ok(src.includes("aria-label={`Take ${name}, ${n} stored`}"), "withdraw label missing stored count");
});
