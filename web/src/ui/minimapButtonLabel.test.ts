import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { minimapButtonLabel } from "./minimapButtonLabel.ts";

// The minimap and the top-right icon buttons had accessible names and
// no tooltip, so hover said nothing. The title matches the name. The
// minimap name is built once and shared.

test("minimap button names the place and the clock, and leaves an empty place out", () => {
  assert.equal(minimapButtonLabel("Hearthfen", "17:42"), "Minimap, Hearthfen, 17:42. Open the map");
  assert.equal(minimapButtonLabel("Rimefall", "Day 3 \u2013 17:42"), "Minimap, Rimefall, Day 3 \u2013 17:42. Open the map");
  assert.equal(minimapButtonLabel("", "06:30"), "Minimap, 06:30. Open the map");
});

test("minimap button shares one label for the tooltip and the accessible name", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { minimapButtonLabel } from "./ui/minimapButtonLabel";'), "minimap does not use the label helper");
  const minimap = src.slice(src.indexOf("function Minimap"), src.indexOf("function Bar("));
  assert.ok(minimap.includes("const label = minimapButtonLabel(place, clock);"), "minimap label is not computed once");
  assert.equal(minimap.split("minimapButtonLabel(").length - 1, 1, "minimap label is computed more than once");
  assert.ok(
    minimap.includes('className={`vm-minimap-button${hud.prompt ? " is-prompt" : ""}`} aria-label={label} title={label} onClick={onOpen}'),
    "minimap class, handler, or shared title changed",
  );
  assert.ok(minimap.includes('<span className="vm-mini-place" aria-hidden="true">{place}</span>'), "place is no longer aria-hidden");
  assert.ok(minimap.includes('<span className="vm-mini-clock" aria-hidden="true">{clock}</span>'), "clock is no longer aria-hidden");
});

test("top-right icon buttons title the same words they announce", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const buttons = [
    '<button className="vm-icon vm-map-opener" onClick={() => api.map()} aria-label="Open map" title="Open map">',
    '<button className="vm-icon" onClick={() => api.journal()} aria-label="Journal" title="Journal">',
    '<button className="vm-icon vm-nav-craft" onClick={() => { bagTabHint.current = "craft"; api.press("bag"); }} aria-label="Crafting" title="Crafting">',
    '<button className="vm-icon" onClick={() => api.press("bag")} aria-label="Bag" title="Bag">',
    '<button className="vm-icon" onClick={() => api.press("pause")} aria-label="Menu" title="Menu">',
  ];
  for (const button of buttons) {
    assert.ok(src.includes(button), `missing shared title: ${button}`);
  }
});
