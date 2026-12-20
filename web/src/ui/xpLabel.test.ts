import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { xpLabel } from "./xpLabel.ts";

test("xp readout never divides by a zero span at the level cap", () => {
  assert.deepEqual(xpLabel(150, 100, 300), { num: "50/200", title: "50 / 200 XP" });
  // At LEVEL_CAP, Game sets xpHi = xpLo (no next threshold): was "1234/0".
  assert.deepEqual(xpLabel(999999, 998765, 998765), { num: "MAX", title: "Level cap reached" });
});

test("hud xp row uses xpLabel", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.match(src, /xpLabel\(hud\.xp, hud\.xpLo, hud\.xpHi\)/);
});
