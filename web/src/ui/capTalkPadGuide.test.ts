import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { capTalkPadGuide } from "./capTalkPadGuide.ts";

// The talk box already says "A to continue", "Choose a reply" or "B to close",
// and only after the line has finished appearing. While the letters are still
// coming that cue is blank. A confirms the box or the highlighted control;
// B leaves unless a reply is waiting. This line says those two things, and
// nothing about buttons the talk menu does not use.

const MORE = "Press A to finish this line, or to go on when it has finished. B closes unless a reply is still to come.";
const REPLIES = "Press A to finish this line, or to take the highlighted reply when it has finished. B does not close.";
const OFFER = "Press A to finish this line, or to use the highlighted button when it has finished. Press B to close.";
const END = "Press A to finish this line, or to close it when it has finished. Press B to close.";

const line = { more: true, choices: [] as unknown[], trades: [] as unknown[], shop: null as string | null };

test("an Xbox controller is told how A and B move the talk", () => {
  assert.equal(capTalkPadGuide("xbox", true, { ...line, more: true }), MORE);
  assert.equal(capTalkPadGuide("xbox", true, { ...line, more: true, shop: "sera" }), MORE, "a later shop is not a button yet");
  assert.equal(capTalkPadGuide("xbox", true, { ...line, more: true, choices: [{ i: 0 }] }), MORE, "replies stay off the box until the last line");
  assert.equal(capTalkPadGuide("xbox", true, { ...line, more: false, choices: [{ i: 0 }], shop: "sera" }), REPLIES);
  assert.equal(capTalkPadGuide("xbox", true, { ...line, more: false, trades: [{ id: "hide" }], shop: "sera" }), OFFER);
  assert.equal(capTalkPadGuide("xbox", true, { ...line, more: false, shop: "sera" }), OFFER);
  assert.equal(capTalkPadGuide("xbox", true, { ...line, more: false }), END);
});

test("phone, computer, and a keyboard on Xbox add no controller line", () => {
  assert.equal(capTalkPadGuide("mobile", true, line), "");
  assert.equal(capTalkPadGuide("desktop", true, line), "");
  assert.equal(capTalkPadGuide("xbox", false, line), "");
  assert.equal(capTalkPadGuide(null, true, line), "");
  assert.equal(capTalkPadGuide("xbox", true, null), "");
  assert.equal(capTalkPadGuide("xbox", true, undefined), "");
});

test("the line does not invent a button or repeat the short cue", () => {
  for (const said of [MORE, REPLIES, OFFER, END]) {
    assert.equal(/\b(X|Y|LB|RB|LT|RT|stick|D-pad|trigger)\b/i.test(said), false, said);
    assert.equal(said === "A to continue" || said === "B to close" || said === "Choose a reply", false);
  }
});

test("A and B in the talk menu are the buttons the line names", () => {
  const menu = readFileSync(new URL("../input/padMenu.ts", import.meta.url), "utf8");
  assert.match(menu, /if \(b === 0\) this\.confirm\(root\);/);
  assert.match(menu, /else if \(b === 1\) this\.back\(root\);/);
  assert.match(menu, /root\.matches\("\.vm-talk-wrap"\) && !at\) return root\.querySelector<HTMLElement>\("\.vm-talk"\)\?\.click\(\);/);

  const game = readFileSync(new URL("../game/Game.ts", import.meta.url), "utf8");
  assert.match(game, /case "talk":\s*return advanceTalk\(\);/);
  assert.match(game, /else if \(mode === "talk"\) \{\s*talkQueue = \[\];\s*advanceTalk\(\);/);
  assert.match(game, /if \(talkChoices\.length\) return;/);
});

test("CapTalk shows the guide once, beside the spoken line", () => {
  const src = readFileSync(new URL("./CapTalk.tsx", import.meta.url), "utf8");
  assert.match(src, /import \{ capTalkPadGuide \} from "\.\/capTalkPadGuide"/);
  assert.equal(src.split("capTalkPadGuide(").length - 1, 1);
  assert.match(src, /const guide = capTalkPadGuide\(usePlatform\(\), hud\.pad, next\.talk\);/);
  assert.match(src, /\{guide && <p className="vm-talk-pad" style=\{PAD_GUIDE_STYLE\}>\{guide\}<\/p>\}/);
  assert.match(src, /<div className="vm-prompt-announcement" aria-live="polite" aria-atomic="true">\{capTalkLabel\(next\.talk\)\}<\/div>/);
  assert.equal(src.split("aria-live").length - 1, 1, "the guide must not be a second live region");
  assert.equal(src.includes("aria-label={capTalkLabel"), false);
});
