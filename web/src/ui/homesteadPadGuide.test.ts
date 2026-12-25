import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAD_NAMES } from "../input/pad.ts";
import { HOMESTEAD_PAD_GUIDE, homesteadPadGuide } from "./homesteadPadGuide.ts";

// Storage (chest, barrel, strongbox) is a pad menu. Button 0 confirms
// the highlighted choice and button 1 goes back, which clicks Close.
// The panel never said which button did either.

test("a controller is told that A confirms and B closes", () => {
  assert.equal(PAD_NAMES[0], "A");
  assert.equal(PAD_NAMES[1], "B");
  assert.equal(HOMESTEAD_PAD_GUIDE, "A to confirm a choice. B to close.");
  assert.equal(homesteadPadGuide(true), "A to confirm a choice. B to close.");
  assert.equal(homesteadPadGuide(true), `${PAD_NAMES[0]} to confirm a choice. ${PAD_NAMES[1]} to close.`);
});

test("keyboard and touch get no controller line", () => {
  assert.equal(homesteadPadGuide(false), "");
});

test("the words use only the menu confirm and back buttons", () => {
  const menu = readFileSync(new URL("../input/padMenu.ts", import.meta.url), "utf8");
  assert.ok(menu.includes("if (b === 0) this.confirm(root);"), "A is no longer menu confirm");
  assert.ok(menu.includes("else if (b === 1) this.back(root);"), "B is no longer menu back");
  assert.equal(homesteadPadGuide(true).includes("X"), false);
  assert.equal(homesteadPadGuide(true).includes("Y"), false);
  assert.equal(homesteadPadGuide(true).includes("LB"), false);
});

test("the storage panel shows the line only from the helper", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { homesteadPadGuide } from "./homesteadPadGuide";'), "panel does not use the pad guide");
  assert.ok(src.includes("const guide = homesteadPadGuide(pad);"), "guide is not taken from the pad flag");
  assert.equal(src.split("homesteadPadGuide(").length - 1, 1, "homesteadPadGuide is called more than once");
  const chest = src.indexOf("function ChestPanel(");
  const transfer = src.indexOf("Transfer one item at a time.");
  const line = src.indexOf("{guide && <p>{guide}</p>}");
  assert.ok(chest >= 0 && transfer > chest && line > transfer, "the line is not in the storage panel, under the transfer note");
  assert.ok(src.includes("aria-label={`Close ${chest.name}`}"), "close name no longer starts with Close, so B would not shut it");
  assert.equal(src.includes("A to confirm a choice"), false, "the sentence is copied into the panel instead of the helper");
});
