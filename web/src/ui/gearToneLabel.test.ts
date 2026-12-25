import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gearToneLabel } from "./gearToneLabel.ts";

// The up/down/same mark is aria-hidden. Colour and the arrow were the
// only verdict, so the line's name and tooltip say it in words.

test("gear tone label prefixes the verdict in words", () => {
  assert.equal(gearToneLabel("up", "+4 defence over your Leather Jerkin"), "Better than held: +4 defence over your Leather Jerkin");
  assert.equal(gearToneLabel("down", "-4 defence against your Iron Mail"), "Worse than held: -4 defence against your Iron Mail");
  assert.equal(gearToneLabel("same", "Same damage as your Iron Sword"), "Same as held: Same damage as your Iron Sword");
  assert.equal(gearToneLabel("up", "Your first pick"), "Better than held: Your first pick");
  assert.equal(gearToneLabel("down", "Opens less rock than your Iron Pick"), "Worse than held: Opens less rock than your Iron Pick");
  assert.equal(gearToneLabel("same", "Opens the same rock as your Stone Pick"), "Same as held: Opens the same rock as your Stone Pick");
});

test("tier is named only when the line shows it", () => {
  assert.equal(gearToneLabel("up", "Lets you mine Copper", 2), "Better than held: Tier 2 · Lets you mine Copper");
  assert.equal(gearToneLabel("down", "Opens less rock than your Iron Pick", 1), "Worse than held: Tier 1 · Opens less rock than your Iron Pick");
  assert.equal(gearToneLabel("same", "Opens the same rock as your Stone Pick", 3), "Same as held: Tier 3 · Opens the same rock as your Stone Pick");
  assert.equal(gearToneLabel("up", "Your first pick", 0), "Better than held: Tier 0 · Your first pick");
});

test("the verdict words stand in for the arrow", () => {
  for (const tone of ["up", "down", "same"] as const) {
    const label = gearToneLabel(tone, "Same defence as an empty slot", 4);
    assert.equal(label.includes("▲") || label.includes("▼") || label.includes("="), false, label);
  }
});

test("the comparison line names and titles the verdict and keeps the arrow hidden", () => {
  const src = readFileSync(new URL("./GearCompare.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { gearToneLabel } from "./gearToneLabel";'), "line does not use the tone helper");
  assert.ok(src.includes("const label = gearToneLabel(c.tone, c.text, tier ? ITEMS[id].tier : undefined);"), "verdict is not built once from tone, text and tier");
  assert.ok(
    src.includes('<span className="vm-gear-compare" style={{ display: "block", color: TONE[c.tone] }} role="img" aria-label={label} title={label}>'),
    "line has no shared name and tooltip",
  );
  assert.ok(src.includes('{tier && `Tier ${ITEMS[id].tier} · `}<span aria-hidden>{MARK[c.tone]} </span>{c.text}'), "visible tier, arrow or text changed");
});
