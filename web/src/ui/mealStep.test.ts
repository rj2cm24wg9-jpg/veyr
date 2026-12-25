import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mealLine } from "../game/systems/meal-loop.ts";
import { MEAL_STEPS, mealAwayText, mealPipClass, mealStepIndex, mealStepKicker, mealStepStatus } from "./mealStep.ts";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("the five pips are the supper stages, in order, and done is not a pip", () => {
  const loop = read("../game/systems/meal-loop.ts");
  const line = loop.match(/export type MealStage = ([^;]+);/);
  assert.ok(line, "MealStage is not declared");
  const stages = [...line[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(stages, [...MEAL_STEPS, "done"]);
  assert.equal(MEAL_STEPS.length, 5);
});

test("each supper step is named Step N of 5", () => {
  MEAL_STEPS.forEach((stage, i) => {
    assert.equal(mealStepIndex(stage), i);
    assert.equal(mealStepKicker(stage), `Supper · Step ${i + 1} of 5`);
  });
});

test("the distance stays on the kicker only past two metres", () => {
  for (const away of [null, 0, 1, 2] as const) {
    assert.equal(mealAwayText(away), "");
    assert.equal(mealStepKicker("light", mealAwayText(away)), "Supper · Step 3 of 5");
  }
  assert.equal(mealAwayText(2.01), "2.01 m");
  assert.equal(mealStepKicker("light", mealAwayText(2.01)), "Supper · Step 3 of 5 · 2.01 m");
  assert.equal(mealStepKicker("cook", mealAwayText(40)), "Supper · Step 4 of 5 · 40 m");
  assert.equal(mealStepKicker("eat", mealAwayText(8)), "Supper · Step 5 of 5 · 8 m");
});

test("a stage outside the five does not invent a step", () => {
  assert.equal(mealStepIndex("done"), -1);
  assert.equal(mealStepIndex(""), -1);
  assert.equal(mealStepKicker("done"), "Supper");
  assert.equal(mealStepKicker("done", "4 m"), "Supper · 4 m");
  assert.equal(mealStepStatus("done", "", "A hot meal", "Fed well."), "Supper. A hot meal. Fed well.");
});

test("the status name starts with the same kicker, then the task", () => {
  for (const stage of MEAL_STEPS) {
    const line = mealLine(stage);
    assert.equal(mealStepStatus(stage, "", line.title, line.sub), `${mealStepKicker(stage)}. ${line.title}. ${line.sub}`);
  }
  const full = mealLine("cook", true);
  const kicker = mealStepKicker("cook", "9 m");
  assert.equal(kicker, "Supper · Step 4 of 5 · 9 m");
  assert.equal(mealStepStatus("cook", "9 m", full.title, full.sub), `${kicker}. ${full.title}. ${full.sub}`);
  assert.equal(mealStepStatus("meat", "", "", ""), "Supper · Step 1 of 5");
});

test("pips mark steps before this one, this one, and the ones left", () => {
  assert.deepEqual(MEAL_STEPS.map((_, i) => mealPipClass(i, 0)), ["now", "", "", "", ""]);
  assert.deepEqual(MEAL_STEPS.map((_, i) => mealPipClass(i, 2)), ["on", "on", "now", "", ""]);
  assert.deepEqual(MEAL_STEPS.map((_, i) => mealPipClass(i, 4)), ["on", "on", "on", "on", "now"]);
  assert.deepEqual(MEAL_STEPS.map((_, i) => mealPipClass(i, -1)), ["", "", "", "", ""]);
});

test("the supper card says the step in the kicker and on the status", () => {
  const src = read("./MealCard.tsx");
  const card = src.slice(src.indexOf("<div className={`vm-meal"), src.indexOf(">", src.indexOf("<div className={`vm-meal")) + 1);
  assert.match(card, /role="status"/);
  assert.match(src, /const status = mealStepStatus\(meal\.stage, away, meal\.title, meal\.sub\);/);
  assert.equal(src.split("mealStepStatus(").length - 1, 1, "meal status is computed more than once");
  assert.match(card, /aria-label=\{status\}/);
  assert.match(card, /title=\{status\}/);
  assert.match(src, /className="vm-meal-kicker">\{mealStepKicker\(meal\.stage, away\)\}/);
  assert.match(src, /const away = mealAwayText\(meal\.away\);/);
  assert.match(src, /const at = mealStepIndex\(meal\.stage\);/);
  assert.match(src, /className="vm-meal-steps" aria-hidden="true">\{MEAL_STEPS\.map\(\(s, i\) => <i key=\{s\} className=\{mealPipClass\(i, at\)\} \/>\)\}/);
  assert.match(src, /if \(meal\.stage === "done"\) return null;/);
  assert.match(src, /\{!open && away && <div className="vm-meal-away">\{away\}<\/div>\}/);
  assert.match(src, /phone && <button type="button" className="vm-fold" aria-expanded=\{open\}/);
  assert.equal(src.includes("Supper{away"), false);
  assert.equal(src.includes('const ORDER'), false);
});
