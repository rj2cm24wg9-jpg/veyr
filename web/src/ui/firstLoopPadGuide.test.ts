import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAD_ACTIONS, padLabel, type PadAction } from "../input/pad.ts";
import { firstLoopPadGuide, type FirstLoopPadButtons, type FirstLoopPadCard } from "./firstLoopPadGuide.ts";

// The objective card is on screen in play. It never said which controller
// button does the step. A locks a foe and B dodges there, so the line
// leaves Select and Back to the menu those buttons open.

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const bound = (action: PadAction) => padLabel(PAD_ACTIONS[action][2]);
const defaults: FirstLoopPadButtons = {
  attack: bound("attack"),
  interact: bound("interact"),
  craft: bound("craft"),
  swap: bound("swap"),
  gear: bound("gear"),
};
const card = (stage: string, title: string, extra: Partial<FirstLoopPadCard> = {}): FirstLoopPadCard => ({ stage, title, ...extra });

test("default bindings are the buttons the objective line names", () => {
  assert.deepEqual(defaults, { attack: "RT", interact: "X", craft: "D-pad down", swap: "Y", gear: "View" });
  assert.equal(padLabel(PAD_ACTIONS.lock[2]), "A");
  assert.equal(padLabel(PAD_ACTIONS.dodge[2]), "B");
});

test("each step names the play button that does it", () => {
  assert.equal(firstLoopPadGuide(card("read", "Read the noticeboard"), defaults), "X reads the noticeboard");
  assert.equal(firstLoopPadGuide(card("read", "First dawn"), defaults), "X reads the noticeboard");
  assert.equal(firstLoopPadGuide(card("speak", "Speak to Tanic"), defaults), "X talks");
  assert.equal(firstLoopPadGuide(card("return", "Return to Tanic"), defaults), "X talks");
  assert.equal(firstLoopPadGuide(card("gather", "Gather flint", { mark: "mat_flint" }), defaults), "X gathers · hold RT");
  assert.equal(firstLoopPadGuide(card("gather", "Gather wood", { mark: "mat_wood" }), defaults), "X gathers · hold RT");
  assert.equal(firstLoopPadGuide(card("gather", "Gather fibre", { mark: "mat_fibre" }), defaults), "X gathers · hold RT");
  assert.equal(firstLoopPadGuide(card("gather", "Mine copper", { mark: "mat_copper" }), defaults), "X mines · hold RT");
  assert.equal(firstLoopPadGuide(card("gather", "Gather copper", { mark: "mat_copper" }), defaults), "X mines · hold RT");
  assert.equal(firstLoopPadGuide(card("gather", "Make a Stone Pick", { mark: "bench" }), defaults), "D-pad down opens crafting");
  assert.equal(firstLoopPadGuide(card("make", "Make a Stone Knife", { act: "craft" }), defaults), "D-pad down opens crafting");
  assert.equal(firstLoopPadGuide(card("equip", "Equip your weapon", { act: "equip" }), defaults), "Y switches weapon or tool");
  assert.equal(firstLoopPadGuide(card("equip", "Put on your armour", { act: "wear" }), defaults), "View opens equipment");
  assert.equal(firstLoopPadGuide(card("dress", "Skin the wolf"), defaults), "X skins · hold RT");
  assert.equal(firstLoopPadGuide(card("hunt", "Thin the dusk wolves"), defaults), "RT strikes");
  assert.equal(firstLoopPadGuide(card("horse", "Silence the horse"), defaults), "RT strikes");
  assert.equal(firstLoopPadGuide(card("fight", "Defeat Cookie"), defaults), "RT strikes");
  assert.equal(firstLoopPadGuide(card("weight", "Move the brass weight"), defaults), "X heaves the weight");
  assert.equal(firstLoopPadGuide(card("road", "Sleep till first light"), defaults), "X rests");
});

test("a step with no play button of its own says nothing", () => {
  assert.equal(firstLoopPadGuide(card("gather", "Gather leather", { mark: "corrin" }), defaults), "");
  assert.equal(firstLoopPadGuide(card("make", "Make a Stone Knife"), defaults), "");
  assert.equal(firstLoopPadGuide(card("road", "Find Cookie's Castle"), defaults), "");
  assert.equal(firstLoopPadGuide(card("bridge", "Inspect the bridge"), defaults), "");
  assert.equal(firstLoopPadGuide(card("done", "First notice done"), defaults), "");
  assert.equal(firstLoopPadGuide(card("gather", "Something else"), defaults), "");
});

test("the play line never says A confirms or B goes back", () => {
  const steps: FirstLoopPadCard[] = [
    card("read", "Read the noticeboard"),
    card("speak", "Speak to Tanic"),
    card("return", "Return to Mara"),
    card("gather", "Gather flint", { mark: "mat_flint" }),
    card("gather", "Gather copper", { mark: "mat_copper" }),
    card("gather", "Gather leather", { mark: "corrin" }),
    card("gather", "Make a Stone Pick"),
    card("make", "Make a Copper Sword", { act: "craft" }),
    card("equip", "Equip your weapon", { act: "equip" }),
    card("equip", "Put on your armour", { act: "wear" }),
    card("dress", "Skin the wolf"),
    card("hunt", "Thin the dusk wolves"),
    card("fight", "Defeat Cookie"),
    card("horse", "Silence the horse"),
    card("weight", "Move the brass weight"),
    card("road", "Sleep till first light"),
    card("road", "Find Cookie's Castle"),
    card("bridge", "Inspect the bridge"),
    card("done", "First notice done"),
  ];
  for (const step of steps) {
    const line = firstLoopPadGuide(step, defaults);
    assert.equal(/\bA\b/.test(line), false, step.title);
    assert.equal(/\bB\b/.test(line), false, step.title);
    assert.equal(line.includes("confirms"), false, step.title);
    assert.equal(line.includes("goes back"), false, step.title);
  }
});

test("a rebound button is named as given, not the default letter", () => {
  const moved: FirstLoopPadButtons = { attack: "Y", interact: "A", craft: "View", swap: "Menu", gear: "LB" };
  assert.equal(firstLoopPadGuide(card("gather", "Gather wood", { mark: "mat_wood" }), moved), "A gathers · hold Y");
  assert.equal(firstLoopPadGuide(card("make", "Make a Stone Knife", { act: "craft" }), moved), "View opens crafting");
  assert.equal(firstLoopPadGuide(card("equip", "Equip your weapon", { act: "equip" }), moved), "Menu switches weapon or tool");
  assert.equal(firstLoopPadGuide(card("equip", "Put on your armour", { act: "wear" }), moved), "LB opens equipment");
});

test("hold attack is only claimed where the prompt is work", () => {
  const play = read("../input/padPlay.ts");
  const line = play.match(/export const isWork = \(prompt: string\) => (\/\^[^/]+\/)/);
  assert.ok(line, "isWork is not declared as a single regex");
  const isWork = (prompt: string) => new RegExp(line[1].slice(1, -1)).test(prompt);
  assert.match(play, /if \(down && isWork\(hud\.prompt\) && !hud\.combat\)/);
  assert.equal(isWork("Gather Wood"), true);
  assert.equal(isWork("Mine Copper · 1/4"), true);
  assert.equal(isWork("Skin the wolf"), true);
  assert.equal(isWork("Talk · Tanic"), false);
  assert.equal(isWork("Heave the weight"), false);
  assert.equal(isWork("Rest (your bedroll)"), false);
  assert.equal(isWork("Read the noticeboard"), false);
  assert.match(play, /document\.querySelector<HTMLElement>\("\.vm-nb-cluster \.vm-prompt"\)/);
  assert.match(read("./Noticeboard.tsx"), /<span>Read the noticeboard<\/span>/);
  assert.match(read("../game/Game.ts"), /label: \(\) => \(flags\.slab \? null : "Heave the weight"\)/);
  assert.match(read("../game/Game.ts"), /label: \(\) => "Rest \(your bedroll\)"/);
  assert.match(read("../game/Game.ts"), /return `Mine \$\{label\}/);
  assert.match(read("../game/Game.ts"), /return "Gather " \+ item\(n\.item\)\.name/);
  assert.match(read("../game/systems/cap-loop.ts"), /mat_leather: "From Corrin's stall by the bell, or off a forest wolf"/);
  assert.match(read("../input/padPlay.ts"), /Y takes the next weapon or tool on the hotbar/);
  assert.match(read("../game/systems/hotbar.ts"), /Armour, materials, coins and keys stay in the bag/);
  assert.match(play, /case "bag": case "craft": case "gear": case "journal": return ui\.open\(action\)/);
  assert.match(read("../App.tsx"), /bagTabHint\.current = what/);
});

test("the objective card shows that one line only while play has the controller", () => {
  const src = read("./FirstLoop.tsx");
  assert.ok(src.includes('import { firstLoopPadGuide } from "./firstLoopPadGuide";'), "card does not use the pad guide");
  assert.equal(src.split("firstLoopPadGuide(").length - 1, 1, "pad guide computed more than once");
  assert.match(src, /const pad = usePad\(\);/);
  assert.match(src, /attack: actionLabel\("attack"\)/);
  assert.match(src, /interact: actionLabel\("interact"\)/);
  assert.match(src, /craft: actionLabel\("craft"\)/);
  assert.match(src, /swap: actionLabel\("swap"\)/);
  assert.match(src, /gear: actionLabel\("gear"\)/);
  assert.match(src, /const guide = pad && hud\.mode === "play" && !hud\.home\?\.chest && !hud\.earth\?\.open/);
  assert.match(src, /\{guide && <span>\{guide\}<\/span>\}/);
  assert.equal(src.includes("goes back"), false);
  assert.equal(src.includes("A confirms"), false);
});
