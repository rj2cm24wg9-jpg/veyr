import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { padLabel } from "../input/pad.ts";
import { journalPadGuide } from "./journalPadGuide.ts";

// The journal is a pad menu. It never said which buttons move between
// its sections, move the highlight, select the highlighted control, or
// close it. Phone and computer already have a pointer.

const LINE = "LB and RB move between sections. Left stick or D-pad moves. A selects. B closes.";

test("an Xbox controller is told how the journal moves, selects, and closes", () => {
  assert.equal(padLabel(4), "LB");
  assert.equal(padLabel(5), "RB");
  assert.equal(padLabel(0), "A");
  assert.equal(padLabel(1), "B");
  assert.equal(journalPadGuide("xbox", true), LINE);
});

test("phone, computer, and a quiet controller get no journal line", () => {
  assert.equal(journalPadGuide("mobile", true), "");
  assert.equal(journalPadGuide("desktop", true), "");
  assert.equal(journalPadGuide(null, true), "");
  assert.equal(journalPadGuide("xbox", false), "");
});

test("the line names the menu controls the journal actually has", () => {
  const menu = readFileSync(new URL("../input/padMenu.ts", import.meta.url), "utf8");
  assert.ok(menu.includes('".vm-panel-screen"'), "the journal is not a controller menu");
  assert.ok(menu.includes('this.cycle(root, ".vm-tabs button", b === 5 ? 1 : -1)'), "LB and RB do not move between sections");
  assert.ok(menu.includes("d.has(12)") && menu.includes("d.has(13)") && menu.includes("d.has(14)") && menu.includes("d.has(15)"), "the D-pad does not move the highlight");
  assert.ok(menu.includes("Math.hypot(f.lx, f.ly)"), "the left stick does not move the highlight");
  assert.ok(menu.includes("if (b === 0) this.confirm(root)"), "A does not select the highlight");
  assert.ok(menu.includes("else if (b === 1) this.back(root)"), "B does not close");
  assert.ok(menu.includes("Close\\b"), "B no longer looks for a Close button");
  assert.equal(LINE.includes("zoom"), false);
  assert.equal(/\bX\b/.test(LINE), false);
  assert.equal(/\bY\b/.test(LINE), false);
});

test("the journal shows the helper once, as readable text, under the title", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  assert.ok(src.includes('import { journalPadGuide } from "./ui/journalPadGuide";'), "journal does not use the pad guide");
  assert.equal(src.split("journalPadGuide(").length - 1, 1, "pad guide computed more than once");
  assert.ok(journal.includes("const padGuide = journalPadGuide(usePlatform(), hud.pad);"), "guide is not taken from Xbox and the controller");
  const line = '{padGuide && <p className="vm-sub">{padGuide}</p>}';
  assert.ok(journal.includes(line), "pad guide is not a visible line");
  assert.equal(line.includes("aria-hidden"), false, "the controller line is hidden from reading");
  assert.equal(journal.includes(LINE), false, "wording is copied into the journal");
  const head = journal.indexOf('aria-label="Journal"');
  const shown = journal.indexOf(line);
  const tabs = journal.indexOf('aria-label="Journal sections"');
  assert.ok(head >= 0 && shown > head && tabs > shown, "the line is not under the title and above the sections");
  assert.ok(journal.includes('aria-label="Close"'), "B cannot find Close");
  assert.ok(journal.includes('className="vm-tabs"'), "LB and RB have no sections to move between");
  assert.ok(journal.includes("No open quests. People in towns have work; talk to them."), "the empty quest list changed");
});
