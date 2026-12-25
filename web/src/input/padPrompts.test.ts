import assert from "node:assert/strict";
import { test } from "node:test";
import { padPrompts, type PromptHud } from "./padPrompts.ts";

const hud = (over: Partial<PromptHud> = {}): PromptHud => ({ mode: "play", prompt: "", combat: false, locked: false, ...over });
const said = (h: PromptHud, leaves = false, over = {}) => padPrompts(h, leaves, over).prompts.map((p) => `${p.codes.join("/")} ${p.text}`);

test("in the open: attack, block, dodge, switch and the LB layer", () =>
  assert.deepEqual(said(hud()), ["7 Attack", "6 Hold: block", "1 Dodge", "3 Switch", "4 More"]));

test("something to talk to or open gets X; work is offered on the attack trigger", () => {
  assert.equal(said(hud({ prompt: "Talk to Bram" }))[0], "2 Interact");
  assert.equal(said(hud({ prompt: "Mine iron" }))[0], "7 Hold: mine");
});

test("prompts follow the player's own bindings", () => assert.equal(said(hud(), false, { dodge: 0, lock: 1 })[2], "0 Dodge"));

test("build mode, earthworks, a chest and the bag each say their own", () => {
  assert.equal(said(hud({ home: { building: "wall", removing: false } as never }))[0], "0 Place");
  assert.equal(padPrompts(hud({ earth: { open: true } as never }), true, {}).menu, true);
  assert.equal(padPrompts(hud({ home: { chest: {} } as never }), true, {}).menu, true);
  assert.deepEqual(said(hud({ mode: "bag" }), true), ["0 Select", "1 Back", "2 Use, equip or craft", "4/5 Section", "6/7 Category"]);
});
