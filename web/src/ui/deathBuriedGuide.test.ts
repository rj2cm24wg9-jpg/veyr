import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deathBuriedGuide } from "./deathBuriedGuide.ts";

const NEXT = "Blows that land hurt 3% less.";
const BOON = "Blows that land hurt 3% less.";

test("an unmarked Much-Buried count names the next grant", () => {
  assert.equal(deathBuriedGuide("", NEXT, 0, 3), `Next: ${NEXT}`);
  assert.equal(deathBuriedGuide("   ", `  ${NEXT}  `, 0, 3), `Next: ${NEXT}`);
  assert.equal(deathBuriedGuide("", NEXT, 0, 1), `Next: ${NEXT}`);
});

test("a later rank still unnamed keeps the next grant, and an earned boon stays the status", () => {
  assert.equal(deathBuriedGuide("", "Blows that land hurt 6% less.", 1, 3), "Next: Blows that land hurt 6% less.");
  assert.equal(deathBuriedGuide(BOON, "Blows that land hurt 6% less.", 1, 3), "");
  assert.equal(deathBuriedGuide(`  ${BOON}  `, NEXT, 2, 3), "");
});

test("the last rank and a blank next add no line", () => {
  assert.equal(deathBuriedGuide("", "", 3, 3), "");
  assert.equal(deathBuriedGuide(BOON, "", 3, 3), "");
  assert.equal(deathBuriedGuide("", NEXT, 3, 3), "");
  assert.equal(deathBuriedGuide("", NEXT, 4, 3), "");
  assert.equal(deathBuriedGuide("", "   ", 0, 3), "");
  assert.equal(deathBuriedGuide("", "", 0, 3), "");
});

test("a non-finite rank or max adds no line", () => {
  assert.equal(deathBuriedGuide("", NEXT, Number.NaN, 3), "");
  assert.equal(deathBuriedGuide("", NEXT, 0, Number.NaN), "");
  assert.equal(deathBuriedGuide("", NEXT, Number.POSITIVE_INFINITY, 3), "");
  assert.equal(deathBuriedGuide("", NEXT, 0, Number.POSITIVE_INFINITY), "");
  assert.equal(deathBuriedGuide("", NEXT, Number.NEGATIVE_INFINITY, 3), "");
  assert.equal(deathBuriedGuide("", NEXT, 0, Number.NEGATIVE_INFINITY), "");
});

test("the death screen shows the guide as text under the count", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const screen = src.slice(src.indexOf("function DeathScreen"), src.indexOf("function Ending"));
  assert.ok(src.includes('import { deathBuriedGuide } from "./ui/deathBuriedGuide";'), "death screen does not use the guide");
  assert.ok(
    screen.includes("const buriedGuide = deathBuriedGuide(buried.boon, buried.next, buried.rank, MAX_RANK);"),
    "guide is not computed once from the buried mark",
  );
  assert.equal(screen.split("deathBuriedGuide(").length - 1, 1, "guide is computed more than once");
  assert.ok(
    screen.includes('{buriedGuide && <small className="vm-dead-boon">{buriedGuide}</small>}'),
    "guide is not visible text in the boon slot",
  );
  assert.ok(!screen.includes("title={buriedGuide}"), "guide is only a title");
  assert.ok(!screen.includes("aria-label={buriedGuide}"), "guide is only an accessible name");
  assert.ok(screen.includes("buried.rank >= MAX_RANK"), "fall count no longer uses MAX_RANK");
  assert.ok(screen.includes("{buried.boon && <small className=\"vm-dead-boon\">{buried.boon}</small>}"), "earned boon line was removed");
});
