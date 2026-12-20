import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// App.tsx is JSX, so node cannot import it; pin the segmented controls in source.
// Graphics/Sound/Developer/Build segments showed selection only by class, unlike
// the HUD-text, camera and music segments beside them, and the volume sliders
// had no accessible name (the camera sliders do).
test("settings and creator segments announce selection", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const [what, needle] of [
    ["graphics quality", "aria-pressed={hud.quality === q}"],
    ["sound on", "aria-pressed={!hud.muted}"],
    ["sound off", "aria-pressed={hud.muted}"],
    ["performance overlay", "aria-pressed={hud.perfHud}"],
    ["creator build", "aria-pressed={look.body === i}"],
  ] as const) {
    assert.ok(app.includes(needle), `${what} segment does not announce selection`);
  }
  assert.ok(app.includes('aria-label="Graphics quality"'), "graphics group unlabelled");
  assert.ok(app.includes('aria-label="Sound"'), "sound group unlabelled");
  assert.ok(app.includes('aria-label="Build"'), "build group unlabelled");
});

test("volume sliders carry their label as accessible name", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    app.includes('aria-label={{ master: "Master", music: "Music", ambience: "Ambience", sfx: "Effects" }[k] + " volume"}'),
    "volume sliders have no accessible name",
  );
});
