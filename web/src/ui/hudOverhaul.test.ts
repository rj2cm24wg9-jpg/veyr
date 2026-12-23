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

test("the hotbar has seven slots, and a bar saved with ten folds into them without losing a shortcut", () => {
  assert.equal(HOTBAR_SIZE, 7);
  assert.equal(deriveHotbar([]).length, 7);
  const old = decodeHotbarAssignment(JSON.stringify(["wpn_copper_sword", "", "", "", "", "", "", "cons_bandage", "", "wpn_stone_pick"]));
  assert.ok(old);
  assert.deepEqual(old, ["wpn_copper_sword", "cons_bandage", "wpn_stone_pick", "", "", "", ""]);
  const full = decodeHotbarAssignment(JSON.stringify(["wpn_copper_sword", "cons_bandage", "wpn_stone_pick", "wpn_iron_axe", "wpn_iron_pick", "cons_draught", "wpn_copper_pick", "cons_stew"]));
  assert.equal(full?.length, 7, "never an eighth slot");
  assert.equal(full?.includes("cons_stew"), false, "a full bar keeps its seven; the eighth stays in the backpack");
});

test("number keys 1-7 pick slots 1-7, and 8, 9 and 0 pick nothing", () => {
  const game = read("../game/Game.ts");
  assert.match(game, /const n = Number\(e\.code\.slice\(5\)\) - 1;\s*if \(n >= 0 && n < HOTBAR_SIZE\) \{ hotbarSelect\(n\); return; \}/);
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
