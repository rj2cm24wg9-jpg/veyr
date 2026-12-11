import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Game.ts resolves swings through the swept volume and leaves feedback/damage alone", () => {
  const src = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(src.includes("sweepArc("), "swept blade volume");
  assert.ok(src.includes("foeTrail"), "foe positions tracked frame to frame");
  assert.ok(src.includes("hitFeedback(ev, { crit, open })") && src.includes("hitStop = clampHitStop(fb.hitStop)") && src.includes("shake = Math.max(shake, fb.shake)"), "feedback unchanged apart from the CB-02 clamp");
  assert.ok(!/hitStop = heavy \? 0\.09/.test(src), "no inline hit-stop");
});
