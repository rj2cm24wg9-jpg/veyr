import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Game.ts plays a blow's feedback once, hit-stop clamped, guards through guardFeedback, existing calls kept", () => {
  const src = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(src.includes("new FeedbackGate()") && src.includes("impactGate.take("), "duplicate events gated");
  assert.ok(src.includes("hitStop = clampHitStop(fb.hitStop)"), "hit-stop clamped");
  assert.ok(src.includes('guardFeedback("parry")') && src.includes('guardFeedback("block")'), "parry and block feedback");
  assert.ok(src.includes("audio.parry()") && src.includes("audio.block()") && src.includes("audio.hit(heavy)"), "existing sfx events reused");
  assert.equal(src.match(/audio\.hit\(heavy\)/g)!.length, 1, "no duplicated hit sound");
  assert.equal(src.match(/audio\.parry\(\)/g)!.length, 1, "no duplicated parry sound");
});
