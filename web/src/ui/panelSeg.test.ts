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

// Same class: the backpack panel (whose name follows its tab) and
// the shop panel (named for the shopkeeper, like its heading).
test("backpack and shop panels are named dialogs", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('className="vm-panel bag vm-game-menu" role="dialog" aria-modal="true" aria-label={tab === "craft" ? "Crafting" : tab === "gear" ? "Equipment" : "Backpack"}'),
    "backpack panel is not a named dialog",
  );
  assert.ok(
    src.includes('<div className="vm-panel bag" role="dialog" aria-modal="true" aria-label={sh.name}>'),
    "shop panel is not a named dialog",
  );
});

// Same class: journal and ending panels.
test("journal and ending panels are named dialogs", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('<div className="vm-panel wide vm-game-menu" role="dialog" aria-modal="true" aria-label="Journal">'),
    "journal panel is not a named dialog",
  );
  assert.ok(
    src.includes('className="vm-panel ending" role="dialog" aria-modal="true" aria-label={hud.ending === "graveking" ? "The Grave King has fallen" : "To be continued"}'),
    "ending panel is not a named dialog",
  );
});

// Same class: the creator panel, named by its heading title.
test("creator panel is a named dialog", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('<div className="vm-creator-panel vm-scroll" role="dialog" aria-modal="true" aria-label={title}>'),
    "creator panel is not a named dialog",
  );
});

// The first-play hint overlay covers the screen until tapped (or 12 s
// pass) but was a bare div, so landing in it announced no dialog and
// no name. Not aria-modal: it takes no focus and dismisses itself.
test("first-play hint overlay is a named dialog", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('<div className="vm-hint-overlay" role="dialog" aria-label="How to play" onPointerDown={closeHint}>'),
    "hint overlay is not a named dialog",
  );
});
