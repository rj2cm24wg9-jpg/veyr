import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guardReadPadGuide } from "./guardReadPadGuide.ts";

// The guard read lights the shield button while a star closes. Xbox mode
// hides that button, and the corner legend only says "Hold: block" next to
// a glyph. Block is held on button 6, whose name is LT unless the player
// moved it. This line names that button, and only for the shield.

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const HOLD = "Hold LT to block.";

test("the shield call names the bound block button", () => {
  assert.equal(guardReadPadGuide("xbox", "LT", "is-parry", ""), HOLD);
  assert.equal(guardReadPadGuide("xbox", "LT", "is-parry is-now", ""), HOLD);
  assert.equal(guardReadPadGuide("xbox", "LT", "", "Raise your shield as the star closes"), HOLD);
  assert.equal(guardReadPadGuide("xbox", "LT", "", "A star can be parried: raise as it closes"), HOLD);
});

test("a rebound block button is the one the line names", () => {
  assert.equal(guardReadPadGuide("xbox", "RB", "is-parry is-now", ""), "Hold RB to block.");
});

test("phone, computer and an unchosen platform get no controller line", () => {
  assert.equal(guardReadPadGuide("mobile", "LT", "is-parry is-now", "Raise your shield as the star closes"), "");
  assert.equal(guardReadPadGuide("desktop", "LT", "is-parry", ""), "");
  assert.equal(guardReadPadGuide(null, "LT", "is-parry is-now", "Raise your shield as the star closes"), "");
});

test("a dodge, a riposte and a quiet plaque add no block line", () => {
  assert.equal(guardReadPadGuide("xbox", "LT", "", ""), "");
  assert.equal(guardReadPadGuide("xbox", "LT", "is-dodge", ""), "");
  for (const note of [
    "This blow cannot be parried",
    "A red cross cannot be parried: roll through it",
    "It falls where the ring is: roll or step out",
    "Parried: your next light blow hits harder",
    "Still Hand · widest parry",
  ]) {
    assert.equal(guardReadPadGuide("xbox", "LT", "", note), "", note);
    assert.equal(guardReadPadGuide("xbox", "LT", "is-dodge", note), "", note);
  }
});

test("a missing button is said, not replaced", () => {
  assert.equal(guardReadPadGuide("xbox", "", "is-parry", ""), "No controller button blocks.");
  assert.equal(guardReadPadGuide("xbox", "  ", "is-parry is-now", ""), "No controller button blocks.");
  assert.equal(guardReadPadGuide("xbox", "?", "is-parry", ""), "No controller button blocks.");
});

test("the line does not repeat the legend or the plaque", () => {
  for (const said of ["Hold: block", "Strike now", "Dodge", "Too early", "Time left to strike", "Time left to dodge"]) {
    assert.equal(HOLD.includes(said), false, said);
  }
});

test("block is a held controller action on LT, and the plaque shows this line once from that binding", () => {
  const pad = read("../input/pad.ts");
  const play = read("../input/padPlay.ts");
  const guard = read("../game/combat/hero-guard.ts");
  const src = read("./GuardRead.tsx");
  assert.match(pad, /block: \["Combat", "Block, aim", 6\]/);
  assert.match(pad, /const HELD = new Set<PadAction>\(\["attack", "block", "sprint"\]\)/);
  assert.match(pad, /PAD_NAMES = \["A", "B", "X", "Y", "LB", "RB", "LT", "RT"/);
  assert.match(play, /if \(action === "block"\)/);
  assert.match(play, /down \? "blockDown" : "blockUp"/);
  assert.match(guard, /early: \["Too early", "Raise your shield as the star closes"\]/);
  assert.match(guard, /struck: \["Struck", "A star can be parried: raise as it closes"\]/);
  assert.equal(src.split("guardReadPadGuide(").length - 1, 1, "guide computed more than once");
  assert.ok(src.includes('actionLabel("block")'), "button is not the live binding");
  assert.equal(src.includes("LT"), false, "a fixed button name was written into the plaque");
  assert.equal(src.split("{hint}").length - 1, 4, "the line should sit on the spoils, the count, the shield call and the combat plaque");
  assert.match(src, /vm-cue-live \$\{lightFor\(heroGuard\)\}/);
  assert.match(src, /<strong>\{line\.title\}<\/strong>/);
  assert.match(src, /\{won \|\| <span>\{line\.note\}<\/span>\}/);
});
