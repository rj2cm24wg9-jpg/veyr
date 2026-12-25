import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sheetEmptyGuide } from "./sheetEmptyGuide.ts";

// The design sheet draws Quests, Marks and Finds as tabs, and a journal
// with quest rows. Finds has no rows and said nothing. An empty list
// has to say where to look. A list that has rows stays quiet.

test("an empty Quests, Marks, or Finds list says where to look", () => {
  assert.equal(sheetEmptyGuide("Quests", 0), "No open quests. People in towns have work; talk to them.");
  assert.equal(sheetEmptyGuide("Marks", 0), "No marks yet. What you do, often enough, leaves one.");
  assert.equal(sheetEmptyGuide("Finds", 0), "No finds yet. Caches and stones wait off the roads.");
  assert.equal(sheetEmptyGuide("  Finds  ", 0), "No finds yet. Caches and stones wait off the roads.");
  assert.equal(sheetEmptyGuide("  Marks", 0), "No marks yet. What you do, often enough, leaves one.");
});

test("a list with rows, or a list this sheet does not draw, says nothing", () => {
  assert.equal(sheetEmptyGuide("Quests", 1), "");
  assert.equal(sheetEmptyGuide("Marks", 2), "");
  assert.equal(sheetEmptyGuide("Finds", 4), "");
  assert.equal(sheetEmptyGuide("Finds", 0.5), "");
  assert.equal(sheetEmptyGuide("Places", 0), "");
  assert.equal(sheetEmptyGuide("finds", 0), "");
  assert.equal(sheetEmptyGuide("", 0), "");
  assert.equal(sheetEmptyGuide("   ", 0), "");
});

test("a negative or non-finite count is an empty list", () => {
  for (const n of [-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.equal(sheetEmptyGuide("Finds", n), "No finds yet. Caches and stones wait off the roads.", String(n));
    assert.equal(sheetEmptyGuide("Quests", n), "No open quests. People in towns have work; talk to them.", String(n));
    assert.equal(sheetEmptyGuide("Nope", n), "");
  }
});

test("the sheet shows that guide on the empty Finds list, as text", () => {
  const src = readFileSync(new URL("./Sheet.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { sheetEmptyGuide } from "./sheetEmptyGuide";'), "sheet does not use the guide");
  assert.ok(src.includes('const findsGuide = sheetEmptyGuide("Finds", 0);'), "Finds is not asked as an empty list");
  assert.equal(src.split("sheetEmptyGuide(").length - 1, 1, "the guide is asked more than once, or not at all");
  assert.ok(src.includes("{findsGuide && ("), "an empty Finds list can render a blank heading");
  assert.ok(src.includes('<div className="vm-journal">'), "the empty list is not a journal list");
  assert.ok(src.includes("<h3>Finds</h3>"), "the empty Finds list has no heading");
  assert.ok(src.includes('<p className="vm-sub">{findsGuide}</p>'), "the guide is not visible text");
  assert.equal(src.includes("sheetEmptyGuide(\"Quests\""), false, "the quest rows are treated as an empty list");
  assert.equal(src.includes("sheetEmptyGuide(\"Marks\""), false, "Marks is given a guide the sheet does not show");
  assert.equal(src.includes("<p>Done.</p>"), true, "the finished sample lost its Done line");
  assert.equal(src.includes('className="on">Low</button>'), true, "Low sample button changed");
});
