import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAD_ACTIONS, padLabel, type PadAction } from "../input/pad.ts";
import { mealPadGuide, type MealPadButtons } from "./mealPadGuide.ts";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const bound = (action: PadAction) => padLabel(PAD_ACTIONS[action][2]);
const defaults: MealPadButtons = {
  attack: bound("attack"),
  interact: bound("interact"),
  craft: bound("craft"),
  bag: bound("bag"),
};

test("default bindings are the buttons the supper line names", () => {
  assert.deepEqual(defaults, { attack: "RT", interact: "X", craft: "D-pad down", bag: "D-pad up" });
  assert.equal(padLabel(PAD_ACTIONS.dodge[2]), "B");
});

test("each supper step names the play button that does it, and never B", () => {
  assert.equal(mealPadGuide("meat", defaults), "RT strikes · X skins");
  assert.equal(mealPadGuide("wood", defaults), "X gathers · hold RT");
  assert.equal(mealPadGuide("light", defaults), "X stirs the fire");
  assert.equal(mealPadGuide("cook", defaults), "D-pad down opens crafting");
  assert.equal(mealPadGuide("eat", defaults), "D-pad up opens the bag");
  assert.equal(mealPadGuide("done", defaults), "");
  assert.equal(mealPadGuide("", defaults), "");
  for (const stage of ["meat", "wood", "light", "cook", "eat", "done"]) {
    assert.equal(/\bB\b/.test(mealPadGuide(stage, defaults)), false, stage);
    assert.equal(mealPadGuide(stage, defaults).includes("goes back"), false, stage);
  }
});

test("a rebound button is named as given, not the default letter", () => {
  const moved: MealPadButtons = { attack: "Y", interact: "A", craft: "View", bag: "Menu" };
  assert.equal(mealPadGuide("meat", moved), "Y strikes · A skins");
  assert.equal(mealPadGuide("wood", moved), "A gathers · hold Y");
  assert.equal(mealPadGuide("light", moved), "A stirs the fire");
  assert.equal(mealPadGuide("cook", moved), "View opens crafting");
  assert.equal(mealPadGuide("eat", moved), "Menu opens the bag");
});

test("hold attack is only claimed where the prompt is work, and stirring the fire is not", () => {
  const play = read("../input/padPlay.ts");
  const line = play.match(/export const isWork = \(prompt: string\) => (\/\^[^/]+\/)/);
  assert.ok(line, "isWork is not declared as a single regex");
  const isWork = (prompt: string) => new RegExp(line[1].slice(1, -1)).test(prompt);
  assert.match(play, /if \(down && isWork\(hud\.prompt\) && !hud\.combat\)/);
  assert.equal(isWork("Gather Wood"), true);
  assert.equal(isWork("Chop tree"), true);
  assert.equal(isWork("Skin the rabbit"), true);
  assert.equal(isWork("Stir up the fire"), false);
  assert.equal(isWork("Roast the meat"), false);
  assert.match(read("../game/systems/wildlife/species.ts"), /rabbit: \{ keeps: \d+, verb: "Skin the rabbit" \}/);
  assert.match(read("../game/world/camp-meal.ts"), /stage === "light" \? "Stir up the fire"/);
  assert.match(mealPadGuide("wood", defaults), /hold RT/);
  assert.equal(mealPadGuide("light", defaults).includes("hold"), false);
});

test("the supper card shows that one line only while a controller is in use", () => {
  const src = read("./MealCard.tsx");
  assert.match(src, /const pad = usePad\(\);/);
  assert.match(src, /attack: actionLabel\("attack"\)/);
  assert.match(src, /interact: actionLabel\("interact"\)/);
  assert.match(src, /craft: actionLabel\("craft"\)/);
  assert.match(src, /bag: actionLabel\("bag"\)/);
  assert.match(src, /const guide = pad \? mealPadGuide\(meal\.stage,/);
  assert.match(src, /\{guide && <div className="vm-meal-sub">\{guide\}<\/div>\}/);
  assert.equal(src.includes("A continues"), false);
  assert.equal(src.includes("goes back"), false);
});
