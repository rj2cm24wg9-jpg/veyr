import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hudIconLabel, type HudIconId } from "./hudIconLabel.ts";

// The five corner icons had an accessible name and no hover title.
// One call sets both, so the tooltip and the name stay the same words.

const ICONS: readonly HudIconId[] = ["map", "journal", "crafting", "bag", "menu"];

test("each HUD icon names itself once for the tooltip and the accessible name", () => {
  assert.deepEqual(hudIconLabel("map"), { title: "Open map", "aria-label": "Open map" });
  assert.deepEqual(hudIconLabel("journal"), { title: "Journal", "aria-label": "Journal" });
  assert.deepEqual(hudIconLabel("crafting"), { title: "Crafting", "aria-label": "Crafting" });
  assert.deepEqual(hudIconLabel("bag"), { title: "Bag", "aria-label": "Bag" });
  assert.deepEqual(hudIconLabel("menu"), { title: "Menu", "aria-label": "Menu" });
  const seen = new Set<string>();
  for (const id of ICONS) {
    const named = hudIconLabel(id);
    assert.equal(named.title, named["aria-label"], id);
    assert.equal(seen.has(named.title), false, `${id} repeats another icon's name`);
    seen.add(named.title);
  }
  assert.equal(seen.size, ICONS.length);
});

test("the five HUD icon buttons take title and aria-label from one helper call", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { hudIconLabel } from "./ui/hudIconLabel";'), "buttons do not use the label helper");
  assert.ok(
    src.includes('<button className="vm-icon vm-map-opener" onClick={() => api.map()} {...hudIconLabel("map")}>'),
    "map button lost its class, handler, or shared name",
  );
  assert.ok(
    src.includes('<button className="vm-icon" onClick={() => api.journal()} {...hudIconLabel("journal")}>'),
    "journal button lost its class, handler, or shared name",
  );
  assert.ok(
    src.includes('<button className="vm-icon vm-nav-craft" onClick={() => { bagTabHint.current = "craft"; api.press("bag"); }} {...hudIconLabel("crafting")}>'),
    "crafting button lost its class, handler, or shared name",
  );
  assert.ok(
    src.includes('<button className="vm-icon" onClick={() => api.press("bag")} {...hudIconLabel("bag")}>'),
    "bag button lost its class, handler, or shared name",
  );
  assert.ok(
    src.includes('<button className="vm-icon" onClick={() => api.press("pause")} {...hudIconLabel("menu")}>'),
    "menu button lost its class, handler, or shared name",
  );
  assert.equal(src.split("hudIconLabel(").length - 1, 5, "a HUD icon button skips the helper or calls it twice");
  assert.equal(src.includes('aria-label="Open map"'), false, "map button still has a bare name and no shared title");
  assert.equal(src.includes('onClick={() => api.journal()} aria-label="Journal"'), false, "journal button still has a bare name and no shared title");
  assert.equal(src.includes('aria-label="Crafting"'), false, "crafting button still has a bare name and no shared title");
  assert.equal(src.includes('aria-label="Bag"'), false, "bag button still has a bare name and no shared title");
  assert.equal(src.includes('aria-label="Menu"'), false, "menu button still has a bare name and no shared title");
  assert.ok(src.includes('aria-label="Journal">'), "journal panel name changed");
});
