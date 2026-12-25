import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clockPhase, dayPart } from "./clockPhase.ts";

// The minimap clock prints "17:42" or "Day 3 – 17:42". The world list
// names night, dawn, day or dusk for the same hour. The clock left that
// word off, so dusk and night read as a bare time.

test("the part of the day follows the world list and the night hour", () => {
  assert.equal(dayPart(0), "Night");
  assert.equal(dayPart(5), "Night");
  assert.equal(dayPart(5.499), "Night");
  assert.equal(dayPart(5.5), "Dawn");
  assert.equal(dayPart(6.5), "Dawn");
  assert.equal(dayPart(7.499), "Dawn");
  assert.equal(dayPart(7.5), "Day");
  assert.equal(dayPart(12), "Day");
  assert.equal(dayPart(17.499), "Day");
  assert.equal(dayPart(17.5), "Dusk");
  assert.equal(dayPart(17.7), "Dusk");
  assert.equal(dayPart(20.499), "Dusk");
  assert.equal(dayPart(20.5), "Night");
  assert.equal(dayPart(23.999), "Night");
});

test("hours outside a single day wrap to the same part as the clock", () => {
  assert.equal(dayPart(24), "Night");
  assert.equal(dayPart(24.25), "Night");
  assert.equal(dayPart(25), "Night");
  assert.equal(dayPart(30.5), "Dawn");
  assert.equal(dayPart(48), "Night");
  assert.equal(dayPart(-0.5), "Night");
  assert.equal(dayPart(-1), "Night");
  assert.equal(dayPart(-24), "Night");
  assert.equal(dayPart(-25), "Night");
});

test("a missing hour is midnight, which is night", () => {
  assert.equal(dayPart(Number.NaN), "Night");
  assert.equal(dayPart(Number.POSITIVE_INFINITY), "Night");
  assert.equal(dayPart(Number.NEGATIVE_INFINITY), "Night");
});

test("the clock keeps its time and adds the part of the day", () => {
  assert.equal(clockPhase("17:42", 17.7), "17:42 · Dusk");
  assert.equal(clockPhase("Day 3 – 17:42", 17.7), "Day 3 – 17:42 · Dusk");
  assert.equal(clockPhase("06:30", 6.5), "06:30 · Dawn");
  assert.equal(clockPhase("00:00", 0), "00:00 · Night");
  assert.equal(clockPhase("12:00", 12), "12:00 · Day");
  assert.equal(clockPhase("  09:30  ", 9.5), "09:30 · Day");
});

test("a blank clock still names the part of the day", () => {
  assert.equal(clockPhase("", 21), "Night");
  assert.equal(clockPhase("   ", 6), "Dawn");
  assert.equal(clockPhase("", Number.NaN), "Night");
});

test("the minimap clock shows the part of the day as text", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { clockPhase } from "./ui/clockPhase";'), "minimap clock does not use the phase helper");
  assert.equal(src.split("clockPhase(").length - 1, 1, "phase is computed more than once");
  assert.ok(
    src.includes("const clock = clockPhase(clockLabel(hud.hour, hud.online && !hud.online.solo ? hud.online.day : 0), hud.hour);"),
    "clock text is not the time plus the part of the day",
  );
  const minimap = src.slice(src.indexOf("function Minimap"), src.indexOf("const HUNGER_LABEL"));
  assert.ok(minimap.includes('<span className="vm-mini-clock" aria-hidden="true">{clock}</span>'), "clock span does not show the phase");
  assert.equal(minimap.includes("title={clock}"), false, "phase was added only as a tooltip");
  assert.equal(minimap.includes("title={clockPhase"), false, "phase was added only as a tooltip");
});
