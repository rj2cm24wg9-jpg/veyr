import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The map, homestead, talk and death panels are named dialogs, but
// the settings and pause panels were bare divs: a screen reader
// landing in them heard no dialog and no name. App.tsx is JSX, so
// pin the wiring in source.
test("settings and pause panels are named dialogs", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('<div className="vm-panel vm-game-menu" role="dialog" aria-modal="true" aria-label="Settings">'),
    "settings panel is not a named dialog",
  );
  assert.ok(
    src.includes('<div className="vm-panel vm-game-menu" role="dialog" aria-modal="true" aria-label="Paused">'),
    "pause panel is not a named dialog",
  );
});
