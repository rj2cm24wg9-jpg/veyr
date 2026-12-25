import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { HOTBAR_SIZE, decodeHotbarAssignment, deriveHotbar } from "../game/systems/hotbar.ts";
import { clockLabel } from "./hudClock.ts";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("the world clock reads as hours and minutes, with the shared world's day when there is one", () => {
  assert.equal(clockLabel(17.7), "17:42");
  assert.equal(clockLabel(17.7, 3), "Day 3 – 17:42");
  assert.equal(clockLabel(0), "00:00");
  assert.equal(clockLabel(6.5, 0), "06:30");
  assert.equal(clockLabel(24.25), "00:15");
  assert.equal(clockLabel(Number.NaN), "00:00", "a non-finite hour never renders NaN:NaN");
  assert.equal(clockLabel(Number.POSITIVE_INFINITY, 2), "Day 2 – 00:00");
  assert.equal(clockLabel(8, 2.5), "Day 2 – 08:00", "the day is a whole number");
});

test("the hotbar has ten slots, and a bar saved with eight still loads", () => {
  assert.equal(HOTBAR_SIZE, 10);
  assert.equal(deriveHotbar([]).length, 10);
  const old = decodeHotbarAssignment(JSON.stringify(["wpn_copper_sword", "", "", "", "", "", "", "cons_bandage"]));
  assert.ok(old);
  assert.equal(old.length, 10);
  assert.equal(old[0], "wpn_copper_sword");
  assert.equal(old[7], "cons_bandage");
  assert.equal(old[9], "");
});

test("number keys 1-9 pick slots 1-9 and 0 picks the tenth", () => {
  const game = read("../game/Game.ts");
  assert.match(game, /const n = \(Number\(e\.code\.slice\(5\)\) \+ 9\) % 10;\s*if \(n < HOTBAR_SIZE\) \{ hotbarSelect\(n\); return; \}/);
  const bar = read("./Hotbar.tsx");
  assert.match(bar, /import \{ hotbarKey \} from "\.\/hotbarKey";/);
  assert.match(bar, /const k = hotbarKey\(i\);/);
  assert.match(read("./hotbarKey.ts"), /export const hotbarKey = \(i: number\) => \(i \+ 1\) % 10;/);
});

test("the reference layout query is the same in the stylesheet and the component", () => {
  const query = /REF_LAYOUT = "([^"]+)"/.exec(read("./useMedia.ts"))![1];
  assert.ok(read("../styles.css").includes(`@media ${query} {`));
});

test("the quest tracker is one component, shown under the vitals in the reference layout and in the top lane otherwise", () => {
  const app = read("../App.tsx");
  assert.match(app, /\{ref && !hud\.boss && tracker\}/);
  assert.match(app, /\{!ref && tracker\}/);
  assert.equal(app.match(/<QuestTracker /g)?.length, 1);
});

test("the action prompt keeps its gold plate: its dark words cannot be read on the other buttons' dark one", () => {
  const css = read("../styles.css"), last = (rule: RegExp) => [...css.matchAll(rule)].at(-1)?.index ?? -1;
  const plate = last(/^\.vm-prompt \{[^}]*background: var\(--gold\)/gm);
  assert.ok(plate > last(/^\.vm-btn \{[^}]*background:/gm), "a later rule of the same weight wins");
});

test("a held blow shows its ring to a mouse and keyboard, and the quest's words come back when its count moves", () => {
  assert.match(read("../styles.css"), /\.vm-attack:not\(\.is-drawn\)[^{]*\{ display: none; \}/);
  assert.match(read("./Controls.tsx"), /hud\.charge > 0\.4 \? " is-drawn"/);
  assert.match(read("./HudParts.tsx"), /\}, \[title, sub\]\);/);
});
