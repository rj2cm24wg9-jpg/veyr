import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAD_ACTIONS, padLabel } from "../input/pad.ts";
import { padGuideLine, type PadGuideButtons } from "./padGuideLine.ts";

// The play cluster is attack, block and dodge. A confirms and B leaves
// only while a menu has the controller, so this line must not say that.

const bound = (): PadGuideButtons => ({
  attack: padLabel(PAD_ACTIONS.attack[2]),
  block: padLabel(PAD_ACTIONS.block[2]),
  dodge: padLabel(PAD_ACTIONS.dodge[2]),
});

test("the play line names the buttons attack, block and dodge are on", () => {
  const buttons = bound();
  assert.equal(buttons.attack, "RT");
  assert.equal(buttons.block, "LT");
  assert.equal(buttons.dodge, "B");
  assert.equal(PAD_ACTIONS.lock[2], 0);
  assert.equal(padGuideLine(buttons, "", false), "RT attack, LT hold to block, B dodge");
  assert.equal(padGuideLine(buttons, "Talk to the warden", false), "RT attack, LT hold to block, B dodge");
});

test("a work prompt the attack button keeps going says hold, and a fight does not", () => {
  const buttons = bound();
  const play = readFileSync(new URL("../input/padPlay.ts", import.meta.url), "utf8");
  const helper = readFileSync(new URL("./padGuideLine.ts", import.meta.url), "utf8");
  const playRe = /export const isWork = \(prompt: string\) => (\/.*?\/)\.test\(prompt\)/.exec(play);
  const helpRe = /const WORK = (\/.*?\/);/.exec(helper);
  assert.ok(playRe && helpRe, "work list could not be read");
  assert.equal(helpRe[1], playRe[1], "work words drifted from the attack button");
  assert.equal(padGuideLine(buttons, "Gather berries", false), "RT hold to gather, LT hold to block, B dodge");
  assert.equal(padGuideLine(buttons, "Mine the seam", false), "RT hold to mine, LT hold to block, B dodge");
  assert.equal(padGuideLine(buttons, "Chop wood", false), "RT hold to chop, LT hold to block, B dodge");
  assert.equal(padGuideLine(buttons, "Gather berries", true), "RT attack, LT hold to block, B dodge");
});

test("the line uses the buttons it is given, not a fixed A and B", () => {
  const moved: PadGuideButtons = { attack: "Y", block: "LB", dodge: "X" };
  assert.equal(padGuideLine(moved, "", false), "Y attack, LB hold to block, X dodge");
  assert.equal(padGuideLine(moved, "Dig here", false), "Y hold to dig, LB hold to block, X dodge");
  assert.equal(padGuideLine(bound(), "", false).includes("confirm"), false);
  assert.equal(padGuideLine(bound(), "", false).includes("back"), false);
});

test("the play cluster shows the line from the bound buttons", () => {
  const src = readFileSync(new URL("./Controls.tsx", import.meta.url), "utf8");
  const helper = readFileSync(new URL("./padGuideLine.ts", import.meta.url), "utf8");
  assert.ok(helper.includes("!combat && WORK.test(prompt)"), "a fight still describes the attack button as work");
  assert.ok(src.includes('import { padGuideLine } from "./padGuideLine";'), "controls do not use the guide helper");
  assert.ok(src.includes('import { actionLabel, PadGlyph } from "./PadGlyph";'), "button names are not the bound ones");
  assert.ok(
    src.includes('const guide = hud.pad ? padGuideLine({ attack: actionLabel("attack"), block: actionLabel("block"), dodge: actionLabel("dodge") }, prompt, hud.combat) : "";'),
    "the line is not taken from the attack, block and dodge bindings",
  );
  assert.equal(src.split("padGuideLine(").length - 1, 1, "padGuideLine is called more than once");
  const cluster = src.indexOf('<div className="vm-cluster">');
  const line = src.indexOf("{guide && <p style={PAD_GUIDE_LINE}>{guide}</p>}");
  const prompt = src.indexOf('className={`vm-btn vm-prompt');
  assert.ok(cluster >= 0 && line > cluster && prompt > line, "the line is not in the play cluster");
  assert.ok(src.includes('color: "#e9dcc2"'), "the line is not the colour the other controller hints use");
});
