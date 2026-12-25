import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mapPinTitle } from "./mapPinTitle.ts";

// Survey pins named themselves for assistive tech, and the inspect line
// below the chart repeats that, but a mouse hover on the pin had no tooltip.

test("a pin title is the kind, then the place", () => {
  assert.equal(mapPinTitle("You", "Your position"), "You: Your position");
  assert.equal(mapPinTitle("Objective", "Find Tanic"), "Objective: Find Tanic");
  assert.equal(mapPinTitle("Way on", "A way on"), "Way on: A way on");
  assert.equal(mapPinTitle("Person", "Marta"), "Person: Marta");
  assert.equal(mapPinTitle("Shop", "Provisioner"), "Shop: Provisioner");
  assert.equal(mapPinTitle("Shrine found", "Moss Shrine"), "Shrine found: Moss Shrine");
  assert.equal(mapPinTitle("Companion", "Bryn"), "Companion: Bryn");
  assert.equal(mapPinTitle("Place", "Wayfarer's Rest"), "Place: Wayfarer's Rest");
  assert.equal(mapPinTitle("Cave", "The Hollow · Copper · level 4"), "Cave: The Hollow · Copper · level 4");
  assert.equal(mapPinTitle("Place", "0"), "Place: 0");
});

test("space around a place name is trimmed, and space inside it stays", () => {
  assert.equal(mapPinTitle("Person", "  Marta  "), "Person: Marta");
  assert.equal(mapPinTitle("Objective", "\tFind Tanic\n"), "Objective: Find Tanic");
  assert.equal(mapPinTitle("Cave", "The Hollow  ·  Copper"), "Cave: The Hollow  ·  Copper");
});

test("an empty or whitespace place name falls back to the kind", () => {
  for (const blank of ["", " ", "   ", "\t", "\n", " \n\t ", "\u00A0"]) {
    assert.equal(mapPinTitle("You", blank), "You", JSON.stringify(blank));
    assert.equal(mapPinTitle("Cave", blank), "Cave", JSON.stringify(blank));
    assert.equal(mapPinTitle("Way on", blank), "Way on", JSON.stringify(blank));
    assert.equal(mapPinTitle("Shrine found", blank), "Shrine found", JSON.stringify(blank));
  }
});

test("every pin button shares one title with its accessible name", () => {
  const src = readFileSync(new URL("./PaintedMap.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { mapPinTitle } from "./mapPinTitle";'), "pins do not use the title helper");
  assert.ok(src.includes("const title = mapPinTitle(labels[pin.k], pin.label);"), "pin title is not built once from kind and label");
  assert.equal(src.split("mapPinTitle(").length - 1, 1, "pin title is computed more than once");
  assert.ok(src.includes("aria-label={title} title={title}"), "pin button title does not match its accessible name");
  assert.ok(!src.includes("aria-label={`${labels[pin.k]}: ${pin.label}`}"), "pin name is still built beside the helper");
});
