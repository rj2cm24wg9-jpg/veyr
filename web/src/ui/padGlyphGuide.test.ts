import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAD_ACTIONS, SHIFT, padActions, padLabel, type PadAction } from "../input/pad.ts";
import { padGlyphGuide, padGlyphJob } from "./padGlyphGuide.ts";

const guide = (action: PadAction) => padGlyphGuide(action, PAD_ACTIONS[action][2]);

test("a shown button says its job in plain words", () => {
  assert.equal(guide("lock"), "A = Target lock");
  assert.equal(guide("dodge"), "B = Dodge");
  assert.equal(guide("interact"), "X = Interact");
  assert.equal(guide("swap"), "Y = Switch weapon or tool");
  assert.equal(guide("block"), "LT = Block");
  assert.equal(guide("attack"), "RT = Attack");
  assert.equal(guide("hotPrevious"), "LB = Previous hotbar slot");
  assert.equal(guide("hotNext"), "RB = Next hotbar slot");
  assert.equal(guide("gear"), "View = Equipment");
  assert.equal(guide("pause"), "Menu");
  assert.equal(guide("sprint"), "L3 = Sprint");
  assert.equal(guide("perspective"), "R3 = Switch perspective");
  assert.equal(guide("bag"), "D-pad up = Backpack");
  assert.equal(guide("craft"), "D-pad down = Crafting");
  assert.equal(guide("journal"), "D-pad left = Journal");
  assert.equal(guide("map"), "D-pad right = Map");
  assert.equal(guide("heal"), "LB + B = Quick heal");
  assert.equal(guide("ember"), "LB + X = Ember");
  assert.equal(guide("steed"), "LB + A = Steed");
  assert.equal(guide("build"), "LB + Y = Build mode");
  assert.equal(guide("earth"), "LB + D-pad down = Earthworks");
});

test("the glyph keeps the first clause of the action's own words", () => {
  assert.equal(padGlyphJob("attack"), "Attack");
  assert.equal(padGlyphJob("block"), "Block");
  assert.equal(padGlyphJob("interact"), "Interact");
  assert.equal(PAD_ACTIONS.attack[1].startsWith("Attack,"), true);
  assert.equal(guide("attack").includes("mine"), false);
});

test("every action has a readable line, and a name that is already the job is not repeated", () => {
  for (const action of padActions) {
    const code = PAD_ACTIONS[action][2];
    const line = padGlyphGuide(action, code);
    const job = padGlyphJob(action);
    assert.ok(line.length > 0, action);
    assert.ok(!line.includes("undefined"), action);
    if (padLabel(code).toLowerCase() === job.toLowerCase()) assert.equal(line, padLabel(code));
    else assert.equal(line, `${padLabel(code)} = ${job}`);
  }
  assert.equal(padGlyphGuide("pause", 9), "Menu");
});

test("a rebound button keeps the job and names the new button", () => {
  assert.equal(padGlyphGuide("attack", 0), "A = Attack");
  assert.equal(padGlyphGuide("interact", SHIFT + 2), "LB + X = Interact");
  assert.equal(padGlyphGuide("lock", 7), "RT = Target lock");
});

test("an unknown code does not invent a button name", () => {
  assert.equal(padGlyphGuide("attack", 99), "? = Attack");
  assert.equal(padGlyphGuide("dodge", Number.NaN), "? = Dodge");
});

test("the glyph shows that line for reading, speech and hover", () => {
  const src = readFileSync(new URL("./PadGlyph.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { padGlyphGuide } from "./padGlyphGuide"'), "glyph does not use the guide");
  assert.equal(src.split("padGlyphGuide(").length - 1, 1, "guide is computed more than once");
  assert.ok(src.includes("const guide = padGlyphGuide(action, code);"), "guide does not follow the button the action is on");
  assert.ok(src.includes('role="img" aria-label={guide} title={guide}'), "speech and hover do not share the guide");
  assert.ok(src.includes("{guide}"), "the words are not visible on the glyph");
  assert.ok(src.includes("var(--fs-body-l)"), "the words do not use the body type token");
  assert.ok(src.includes("var(--font-body)"), "the words do not use the body font token");
  assert.ok(src.includes("decorative"), "the letter is still named on its own as well as the guide");
});
