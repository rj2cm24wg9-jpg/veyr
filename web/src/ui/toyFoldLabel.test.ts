import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toyFoldLabel } from "./toyFoldLabel.ts";

// The phone fold button named the card and Hide or Show, and hover said nothing.

test("an open card says hide and a folded card says show", () => {
  assert.equal(toyFoldLabel("A soldier, lost", true), "A soldier, lost. Hide the details");
  assert.equal(toyFoldLabel("A soldier, lost", false), "A soldier, lost. Show the details");
  assert.equal(toyFoldLabel("Found by the creek", true), "Found by the creek. Hide the details");
  assert.equal(toyFoldLabel("Your shelter", false), "Your shelter. Show the details");
  assert.equal(toyFoldLabel("Home, then", true), "Home, then. Hide the details");
  assert.equal(toyFoldLabel("A stone pick", false), "A stone pick. Show the details");
  assert.equal(toyFoldLabel("Pick and stone", true), "Pick and stone. Hide the details");
});

test("the card's own words stay, including punctuation and an empty title", () => {
  assert.equal(toyFoldLabel("A: B", true), "A: B. Hide the details");
  assert.equal(toyFoldLabel("Show the details", false), "Show the details. Show the details");
  assert.equal(toyFoldLabel("Hide the details", true), "Hide the details. Hide the details");
  assert.equal(toyFoldLabel("", false), ". Show the details");
  assert.equal(toyFoldLabel("", true), ". Hide the details");
});

test("the fold button shares one label for the tooltip and the accessible name", () => {
  const src = readFileSync(new URL("./ToyLead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { toyFoldLabel } from "./toyFoldLabel";'), "fold button does not use the label helper");
  assert.ok(src.includes('const foldLabel = card ? toyFoldLabel(card.title, open) : "";'), "label is not computed once from the card and whether it is open");
  assert.equal(src.split("toyFoldLabel(").length - 1, 1, "fold label computed more than once");
  assert.ok(
    src.includes('{phone && <button type="button" className="vm-fold" aria-expanded={open} aria-label={foldLabel} title={foldLabel} onClick={toggle} />}'),
    "fold button lost its class, expanded state, handler, or shared title",
  );
  assert.equal(src.includes('aria-label={`${card.title}. ${open ? "Hide" : "Show"} the details`}'), false, "fold name is still inlined");
  assert.equal(src.includes("title={foldLabel}"), true, "fold button has no tooltip");
});
