import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mealLine } from "../game/systems/meal-loop.ts";
import { MEAL_STEPS } from "./mealStep.ts";
import { mealFoldTitle } from "./mealFoldTitle.ts";

// The phone fold already said "<title>. Show/Hide the details" to
// assistive tech. A pointer hover had no tooltip, so it never said
// that a tap shows or hides the details.

test("the fold title names the meal and whether the details show or hide", () => {
  for (const stage of MEAL_STEPS) {
    const title = mealLine(stage).title;
    assert.equal(mealFoldTitle(title, true), `${title}. Hide the details`);
    assert.equal(mealFoldTitle(title, false), `${title}. Show the details`);
  }
  const full = mealLine("cook", true).title;
  assert.equal(mealFoldTitle(full, true), "Make room for the roast. Hide the details");
  assert.equal(mealFoldTitle(full, false), "Make room for the roast. Show the details");
  assert.equal(mealFoldTitle("Catch your supper", true), "Catch your supper. Hide the details");
  assert.equal(mealFoldTitle("Catch your supper", false), "Catch your supper. Show the details");
  assert.equal(mealFoldTitle("A: B", true), "A: B. Hide the details");
  assert.equal(mealFoldTitle("", false), ". Show the details");
});

test("the supper fold shares one title for the tooltip and the accessible name", () => {
  const src = readFileSync(new URL("./MealCard.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { mealFoldTitle } from "./mealFoldTitle";'), "fold does not use the title helper");
  assert.ok(src.includes("const foldTitle = mealFoldTitle(meal.title, open);"), "title is not computed once from the meal and the fold");
  assert.equal(src.split("mealFoldTitle(").length - 1, 1, "fold title is computed more than once");
  assert.ok(
    src.includes('phone && <button type="button" className="vm-fold" aria-expanded={open} title={foldTitle} aria-label={foldTitle} onClick={toggle}'),
    "toggle wiring, tooltip or name changed",
  );
  assert.equal(src.includes('aria-label={`${meal.title}. ${open ? "Hide" : "Show"} the details`}'), false, "name is still inlined and can drift from the tooltip");
  assert.ok(src.includes('<div className="vm-meal-title">{meal.title}</div>'), "visible meal title changed");
  assert.ok(src.includes('if (meal.stage === "done") return null;'), "eaten card is no longer hidden");
});
