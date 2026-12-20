import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hotbarKey } from "./hotbarKey.ts";

test("hotbar slots are labelled by their number key, tenth slot is 0", () => {
  assert.deepEqual([0, 1, 8, 9].map(hotbarKey), [1, 2, 9, 0]);
});

test("bag picker announces the same slot key the hotbar shows", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!app.includes("slot ${i + 1}"), "picker aria-label still says slot 10 for the 0 key");
  assert.ok(!app.includes("slot ${assignedSlot + 1}"), "picker help still says slot 10 for the 0 key");
  assert.ok(!app.includes("`Slot ${i + 1}`"), "picker title still says Slot 10 for the 0 key");
});

test("hotbar slots announce equipped and consumable state, not just class", () => {
  const bar = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  assert.ok(bar.includes('s.equipped ? ", equipped"'), "equipped hotbar slot does not announce it");
  assert.ok(bar.includes('s.kind === "consumable" ? ", consumable"'), "consumable hotbar slot does not announce it");
});
