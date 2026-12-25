import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mapLandLabel } from "./mapLandLabel.ts";

// Cave rows print "Lv 1–5". Land chips printed only the place name, or
// "Not yet reached", and left the recommended level off the chart.
// The level is text on the chip, including for a land not yet reached,
// and the hidden name stays hidden.

test("a visited land keeps its name and gains its level", () => {
  assert.equal(mapLandLabel("Hearthfen & the Giant Forest", 1, true), "Hearthfen & the Giant Forest · Lv 1");
  assert.equal(mapLandLabel("Cookie's Castle", 3, true), "Cookie's Castle · Lv 3");
  assert.equal(mapLandLabel("The Medieval Kingdom", 5, true), "The Medieval Kingdom · Lv 5");
  assert.equal(mapLandLabel("The Lanternvein Mine", 5, true), "The Lanternvein Mine · Lv 5");
  assert.equal(mapLandLabel("Burger Land", 6, true), "Burger Land · Lv 6");
  assert.equal(mapLandLabel("The Dead Citadel", 18, true), "The Dead Citadel · Lv 18");
  assert.equal(mapLandLabel("  The Dark Mire  ", 11, true), "The Dark Mire · Lv 11");
});

test("an unvisited land keeps its name hidden and still shows the level", () => {
  assert.equal(mapLandLabel("The Dead Citadel", 18, false), "Not yet reached · Lv 18");
  assert.equal(mapLandLabel("The Black Keep", 14, false), "Not yet reached · Lv 14");
  assert.equal(mapLandLabel("Hearthfen & the Giant Forest", 1, false), "Not yet reached · Lv 1");
  assert.equal(mapLandLabel("The Dead Citadel", 18, false).includes("Citadel"), false);
  assert.equal(mapLandLabel("The Black Keep", 14, false).includes("Keep"), false);
});

test("a blank visited name reads as not yet reached", () => {
  assert.equal(mapLandLabel("", 5, true), "Not yet reached · Lv 5");
  assert.equal(mapLandLabel("   ", 6, true), "Not yet reached · Lv 6");
  assert.equal(mapLandLabel("", 8, false), "Not yet reached · Lv 8");
});

test("a bad level stays off the chip and a fraction keeps its nearest whole level", () => {
  assert.equal(mapLandLabel("Burger Land", Number.NaN, true), "Burger Land");
  assert.equal(mapLandLabel("Burger Land", Number.POSITIVE_INFINITY, true), "Burger Land");
  assert.equal(mapLandLabel("Burger Land", Number.NEGATIVE_INFINITY, true), "Burger Land");
  assert.equal(mapLandLabel("The Dead Citadel", Number.NaN, false), "Not yet reached");
  assert.equal(mapLandLabel("The Dead Citadel", Number.POSITIVE_INFINITY, false), "Not yet reached");
  assert.equal(mapLandLabel("The Dead Citadel", Number.NEGATIVE_INFINITY, false), "Not yet reached");
  assert.equal(mapLandLabel("Burger Land", 5.4, true), "Burger Land · Lv 5");
  assert.equal(mapLandLabel("Burger Land", 5.5, true), "Burger Land · Lv 6");
  assert.equal(mapLandLabel("Burger Land", 5.6, true), "Burger Land · Lv 6");
  assert.equal(mapLandLabel("The Dead Citadel", 17.5, false), "Not yet reached · Lv 18");
  assert.equal(mapLandLabel("Burger Land", 0, true), "Burger Land · Lv 0");
  assert.equal(mapLandLabel("Burger Land", -0.4, true), "Burger Land · Lv 0");
  assert.equal(mapLandLabel("Burger Land", -1, true), "Burger Land · Lv 0");
  assert.equal(mapLandLabel("Burger Land", -1.6, true), "Burger Land · Lv 0");
  assert.equal(mapLandLabel("The Dead Citadel", -4, false), "Not yet reached · Lv 0");
});

test("land chips show the level as text and do not hide it on a title", () => {
  const src = readFileSync(new URL("./PaintedMap.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { mapLandLabel } from "./mapLandLabel";'), "chart does not use the land label helper");
  assert.equal(src.split("mapLandLabel(").length - 1, 1, "land label is computed more than once");
  assert.ok(
    src.includes("{mapLandLabel(l.name, l.level, l.visited)}"),
    "land chip does not show the level",
  );
  assert.equal(
    src.includes('{l.visited ? l.name : "Not yet reached"}'),
    false,
    "land chip still omits the level",
  );
  const open = src.indexOf('<ol className="vm-lands" aria-label="Lands">');
  assert.ok(open >= 0, "lands list name changed");
  const lands = src.slice(open + '<ol className="vm-lands" aria-label="Lands">'.length, src.indexOf("</ol>", open));
  assert.ok(lands.includes("mapLandLabel(l.name, l.level, l.visited)"), "level text is not inside the land list");
  assert.equal(lands.includes("title="), false, "land level was added as a tooltip");
  assert.equal(lands.includes("aria-label="), false, "land level was added only as an accessible name");
  assert.ok(src.includes('className={`${l.here ? "here" : ""} ${l.visited ? "" : "unseen"}`}'), "land visited styling changed");
  assert.ok(src.includes('aria-current={l.here ? "location" : undefined}'), "current land marker changed");
});
