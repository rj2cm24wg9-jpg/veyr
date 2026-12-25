import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAVE_TIERS } from "../game/data/caves.ts";
import { caveTierLabel, mapCanvasLabel } from "./mapCanvasLabel.ts";

// The survey canvas and each cave's tier line named themselves for a
// screen reader and showed nothing on hover. The title is that same name.
// Survey pins are titled on their own branch and stay as they are.

test("the map canvas names the land, the arrow, and each mark", () => {
  assert.equal(
    mapCanvasLabel("Hearthfen", ["Person: Marta", "Cave: Fernhollow"]),
    "Map of Hearthfen. You are marked with an arrow. Person: Marta. Cave: Fernhollow",
  );
  assert.equal(
    mapCanvasLabel("The Medieval Kingdom", ["Objective: Find Tanic"]),
    "Map of The Medieval Kingdom. You are marked with an arrow. Objective: Find Tanic",
  );
  assert.equal(
    mapCanvasLabel("Rimefall", ["Shop: Provisioner", "Shrine found: Moss Shrine", "Way on: The north road"]),
    "Map of Rimefall. You are marked with an arrow. Shop: Provisioner. Shrine found: Moss Shrine. Way on: The north road",
  );
  // no marks still ends the way the canvas label always did
  assert.equal(mapCanvasLabel("Hearthfen", []), "Map of Hearthfen. You are marked with an arrow. ");
  assert.equal(mapCanvasLabel("", ["Place: Wayfarer's Rest"]), "Map of . You are marked with an arrow. Place: Wayfarer's Rest");
});

test("a cave tier names its danger out of 5", () => {
  for (const tier of Object.values(CAVE_TIERS)) {
    assert.equal(caveTierLabel(tier.name, tier.skulls), `${tier.name}, danger ${tier.skulls} of 5`);
  }
  assert.equal(caveTierLabel("Beginner", 1), "Beginner, danger 1 of 5");
  assert.equal(caveTierLabel("Intermediate", 2), "Intermediate, danger 2 of 5");
  assert.equal(caveTierLabel("Advanced", 3), "Advanced, danger 3 of 5");
  assert.equal(caveTierLabel("Expert", 4), "Expert, danger 4 of 5");
  assert.equal(caveTierLabel("Legendary", 5), "Legendary, danger 5 of 5");
  // the row passes the note's own skull count, not a lookup inside the helper
  assert.equal(caveTierLabel("Beginner", 5), "Beginner, danger 5 of 5");
  assert.equal(caveTierLabel("Legendary", 1), "Legendary, danger 1 of 5");
});

test("the canvas and the cave tier share one string for the tooltip and the name", () => {
  const src = readFileSync(new URL("./PaintedMap.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { mapCanvasLabel, caveTierLabel } from "./mapCanvasLabel";'), "chart does not use the label helper");
  assert.ok(src.includes("const label = mapCanvasLabel(name, notes);"), "canvas label is not computed once");
  assert.equal(src.split("mapCanvasLabel(").length - 1, 1, "canvas label is computed more than once");
  assert.ok(
    src.includes('<canvas ref={canvas} className="vm-chart-cv" role="img" aria-label={label} title={label} />'),
    "canvas class, role, or shared title changed",
  );
  assert.ok(!src.includes("aria-label={`Map of ${name}"), "canvas name is still built beside the helper");

  assert.ok(src.includes("const tierLabel = caveTierLabel(CAVE_TIERS[c.tier].name, c.skulls);"), "cave danger is not computed once");
  assert.equal(src.split("caveTierLabel(").length - 1, 1, "cave danger is computed more than once");
  assert.ok(
    src.includes("aria-label={tierLabel} title={tierLabel}>{CAVE_TIERS[c.tier].name} {\"◆\".repeat(c.skulls)}</span>"),
    "cave tier lost its shared title, or the visible marks changed",
  );
  assert.ok(!src.includes("danger ${c.skulls} of 5"), "cave danger is still built beside the helper");
});

test("survey pins keep the name they already had and gain no title here", () => {
  const src = readFileSync(new URL("./PaintedMap.tsx", import.meta.url), "utf8");
  const pins = src.slice(src.indexOf("vm-chart-pin"), src.indexOf("vm-chart-inspect"));
  assert.ok(pins.includes("aria-label={`${labels[pin.k]}: ${pin.label}`}"), "pin name changed");
  assert.equal(pins.includes("title="), false, "pin hover was added in this change");
});
