import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Hover reads title. These buttons only had an accessible name, so a
// pointer showed nothing. The title is the same expression as that name.

test("touch button titles share the aria-label expressions", () => {
  const src = readFileSync(new URL("./Controls.tsx", import.meta.url), "utf8");
  const shared = [
    'aria-label="First-person view" title="First-person view"',
    'aria-label="Attack" title="Attack"',
    'aria-label="Dodge" title="Dodge"',
    "aria-label={blockLabel(hud.shield)} title={blockLabel(hud.shield)}",
    "aria-label={emberLabel(hud.emberReady)} title={emberLabel(hud.emberReady)}",
    'aria-label="Hold a foe in view" title="Hold a foe in view"',
    'aria-label={hud.steed.riding ? "Get down from your steed" : "Whistle for your steed"} title={hud.steed.riding ? "Get down from your steed" : "Whistle for your steed"}',
    "aria-label={`Heal: ${bandages} of ${HEAL_CAP} healing items`} title={`Heal: ${bandages} of ${HEAL_CAP} healing items`}",
  ];
  for (const pair of shared) assert.ok(src.includes(pair), pair);
});
