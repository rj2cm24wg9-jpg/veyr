import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { padCode, padLabel } from "../input/pad.ts";
import { hotbarPadHint, type HotbarPadHintInput } from "./hotbarPadHint.ts";

// The selected-item line said only "X to use", and only beside food.
// LB and RB are what actually step along the bar. X uses a selected
// consumable only when no prompt has it. One selected item does not step.

const xbox = {
  previous: padLabel(padCode("hotPrevious", {})),
  next: padLabel(padCode("hotNext", {})),
  use: padLabel(padCode("interact", {})),
};

const line = (over: Partial<HotbarPadHintInput>) =>
  hotbarPadHint({
    ...xbox,
    filled: 3,
    selected: 1,
    kind: "consumable",
    prompt: false,
    menu: false,
    ...over,
  });

test("default pad names are LB, RB and X", () => {
  assert.equal(xbox.previous, "LB");
  assert.equal(xbox.next, "RB");
  assert.equal(xbox.use, "X");
  assert.equal(padCode("hotPrevious", {}), 4);
  assert.equal(padCode("hotNext", {}), 5);
  assert.equal(padCode("interact", {}), 2);
});

test("several items and a selected consumable name the switch and the use", () => {
  assert.equal(line({}), "LB and RB switch items. X uses this.");
});

test("a weapon or tool can be switched and is not claimed as used", () => {
  assert.equal(line({ kind: "weapon" }), "LB and RB switch items.");
  assert.equal(line({ kind: "tool" }), "LB and RB switch items.");
  assert.equal(line({ kind: "armour" }), "LB and RB switch items.");
  assert.equal(line({ kind: "" }), "LB and RB switch items.");
});

test("one selected item does not claim a switch, and a consumable still says how to use it", () => {
  assert.equal(line({ filled: 1, selected: 0 }), "X uses this.");
  assert.equal(line({ filled: 1, selected: 0, kind: "weapon" }), "");
  assert.equal(line({ filled: 1, selected: 0, kind: "tool" }), "");
});

test("a prompt keeps the switch and drops the use", () => {
  assert.equal(line({ prompt: true }), "LB and RB switch items.");
  assert.equal(line({ filled: 1, selected: 0, prompt: true }), "");
});

test("a menu has the controller, so the line claims nothing", () => {
  assert.equal(line({ menu: true }), "");
  assert.equal(line({ menu: true, prompt: true, kind: "weapon" }), "");
});

test("the single unselected item can still be stepped to, and is not used by that step", () => {
  assert.equal(line({ filled: 1, selected: -1, kind: "consumable" }), "LB and RB switch items.");
  assert.equal(line({ filled: 1, selected: -1, kind: "" }), "LB and RB switch items.");
});

test("an empty bar or a bad count does not claim a switch", () => {
  assert.equal(line({ filled: 0, kind: "weapon" }), "");
  assert.equal(line({ filled: -1, kind: "weapon" }), "");
  assert.equal(line({ filled: Number.NaN }), "");
  assert.equal(line({ selected: Number.NaN }), "");
  assert.equal(line({ selected: Number.POSITIVE_INFINITY, filled: 2 }), "");
  // use follows the selected consumable, not the filled count
  assert.equal(line({ filled: 0 }), "X uses this.");
});

test("rebound buttons are spoken as given, and a blank name is not invented", () => {
  assert.equal(
    line({ previous: "D-pad left", next: "D-pad right", use: "LB + X" }),
    "D-pad left and D-pad right switch items. LB + X uses this.",
  );
  assert.equal(line({ previous: "  LB  ", next: " RB " }), "LB and RB switch items. X uses this.");
  assert.equal(line({ previous: "", next: "RB", kind: "weapon" }), "RB switches to the next item.");
  assert.equal(line({ previous: "LB", next: "", kind: "weapon" }), "LB switches to the previous item.");
  assert.equal(line({ previous: "", next: "", kind: "weapon" }), "");
  assert.equal(line({ previous: "X", next: "X", kind: "weapon" }), "");
  assert.equal(line({ filled: 1, selected: 0, use: "" }), "");
  assert.equal(line({ filled: 1, selected: 0, use: "   " }), "");
});

test("the hotbar shows this one pad line and keeps the keyboard and touch lines", () => {
  const bar = readFileSync(new URL("./Hotbar.tsx", import.meta.url), "utf8");
  const play = readFileSync(new URL("../input/padPlay.ts", import.meta.url), "utf8");
  assert.ok(bar.includes('import { hotbarPadHint } from "./hotbarPadHint";'), "hotbar does not use the hint helper");
  assert.equal(bar.split("hotbarPadHint(").length - 1, 1, "hint helper is called more than once");
  assert.ok(bar.includes('previous: actionLabel("hotPrevious")'), "previous button is not the bound one");
  assert.ok(bar.includes('next: actionLabel("hotNext")'), "next button is not the bound one");
  assert.ok(bar.includes('use: actionLabel("interact")'), "use button is not the bound one");
  assert.ok(bar.includes("filled: bar.slots.filter((s) => s.id).length"), "filled count is not the slots that have an item");
  assert.ok(bar.includes("prompt: !!hud.prompt || notice"), "a world prompt still claims the use button");
  assert.ok(bar.includes('".vm-nb-cluster .vm-prompt"'), "notice prompt is not the same button pad play gives the use press");
  assert.ok(play.includes('document.querySelector<HTMLElement>(".vm-nb-cluster .vm-prompt")'), "pad play no longer sends that press to the notice");
  assert.ok(play.includes("if (filled > 1 || (filled && hud.hotbar.selected < 0)) api.hotbarCycle"), "step rule drifted from the hint");
  assert.ok(play.includes('if (hud.hotbar.slots[i]?.kind === "consumable") this.api.hotbarSelect(i)'), "use rule drifted from the hint");
  assert.ok(bar.includes("menu: !!hud.earth?.open"), "an open earthworks menu still claims the hotbar buttons");
  assert.ok(bar.includes("{padLine}"), "the pad line is not what the label shows");
  assert.ok(!bar.includes("${actionLabel(\"interact\")} to use"), "the old use-only pad hint is still there");
  assert.ok(bar.includes('touch ? "Tap again to use"'), "touch hint changed");
  assert.ok(bar.includes("`Press ${hotbarKey(selected)} again to use`"), "keyboard hint changed");
  assert.equal(bar.split("actionLabel(").length - 1, 3, "pad hint is not only the three bound actions");
});
