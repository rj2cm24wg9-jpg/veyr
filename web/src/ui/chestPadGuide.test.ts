import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAD_NAMES } from "../input/pad.ts";
import { chestPadGuide } from "./chestPadGuide.ts";

// Opening a chest is a pad menu. The left stick and the D-pad move the
// highlight. A clicks it: a chest row takes that stack, a bag row deposits
// it. B presses Close. The panel never said which button did any of those.

const LINE = "Left stick or D-pad moves. A takes from the chest or deposits from the bag. B closes.";

test("a controller is told how to move, take, deposit, and close", () => {
  assert.equal(PAD_NAMES[0], "A");
  assert.equal(PAD_NAMES[1], "B");
  assert.equal(chestPadGuide(true), LINE);
  assert.match(LINE, /Left stick or D-pad moves/);
  assert.match(LINE, /A takes/);
  assert.match(LINE, /deposits/);
  assert.match(LINE, /B closes/);
});

test("keyboard and touch get no controller line", () => {
  assert.equal(chestPadGuide(false), "");
});

test("the words are the menu move, confirm, and close, and nothing else", () => {
  const menu = readFileSync(new URL("../input/padMenu.ts", import.meta.url), "utf8");
  assert.ok(menu.includes('d.has(12) ? "up" : d.has(13) ? "down" : d.has(14) ? "left" : d.has(15) ? "right"'), "D-pad no longer walks menus");
  assert.ok(menu.includes("Math.hypot(f.lx, f.ly)"), "left stick no longer walks menus");
  assert.ok(menu.includes("if (b === 0) this.confirm(root);"), "A is no longer menu confirm");
  assert.ok(menu.includes("else if (b === 1) this.back(root);"), "B is no longer menu back");
  assert.ok(menu.includes("at.click();"), "confirm no longer presses the highlighted control");
  assert.ok(menu.includes("/^(Back|Close\\b.*|Leave)$/"), "back no longer presses Close");
  assert.equal(LINE.includes("X"), false);
  assert.equal(LINE.includes("Y"), false);
  assert.equal(LINE.includes("LB"), false);
  assert.equal(LINE.includes("RB"), false);
});

test("the chest panel shows the line once, under the transfer note, from the helper", () => {
  const src = readFileSync(new URL("./Homestead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { chestPadGuide } from "./chestPadGuide";'), "panel does not use the pad guide");
  assert.ok(src.includes("const guide = chestPadGuide(pad);"), "guide is not taken from the pad flag");
  assert.equal(src.split("chestPadGuide(").length - 1, 1, "chestPadGuide is called more than once");
  assert.equal(src.includes(LINE), false, "the sentence is copied into the panel instead of the helper");
  const chest = src.indexOf("function ChestPanel(");
  const transfer = src.indexOf("Transfer one item at a time.");
  const line = src.indexOf("{guide && <p>{guide}</p>}");
  const columns = src.indexOf('className="vm-storage-columns"');
  assert.ok(chest >= 0 && transfer > chest && line > transfer && columns > line, "the line is not in the chest panel, under the transfer note");
  assert.ok(src.includes("aria-label={`Close ${chest.name}`}"), "close name no longer starts with Close, so B would not shut it");
  assert.ok(src.includes('disabled={busy} onClick={() => api.chest("withdraw", id)}'), "take no longer withdraws");
  assert.ok(src.includes('disabled={busy || blocked} onClick={() => api.chest("deposit", id)}'), "deposit no longer follows the per-kind block");
  assert.equal(src.split("chestFull(").length - 1, 1, "chest-full check changed");
  assert.equal(src.split("{full && <p>{CHEST_FULL_TEXT}</p>}").length - 1, 2, "Chest full is not still shown by the header and the bag");
});
