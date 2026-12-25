import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guardFillMeter } from "./guardFill.ts";
import { guardMeterTitle } from "./guardMeterTitle.ts";

// Strike and dodge bars name the time left for a screen reader.
// Hover still said nothing.

test("the tooltip joins the meter name and its reading", () => {
  const strike = guardFillMeter("open", 1);
  assert.deepEqual(strike, { name: "Time left to strike", now: 100, value: "100 percent" });
  assert.equal(guardMeterTitle(strike), `${strike!.name}: ${strike!.value}`);
  assert.equal(guardMeterTitle(strike), "Time left to strike: 100 percent");
  const empty = guardFillMeter("open", 0);
  assert.equal(guardMeterTitle(empty), "Time left to strike: 0 percent");
  const dodge = guardFillMeter("flee", 0.336);
  assert.deepEqual(dodge, { name: "Time left to dodge", now: 34, value: "34 percent" });
  assert.equal(guardMeterTitle(dodge), "Time left to dodge: 34 percent");
  assert.equal(guardMeterTitle(guardFillMeter("flee", 0.5)), "Time left to dodge: 50 percent");
});

test("there is no tooltip when the line is not a meter", () => {
  assert.equal(guardMeterTitle(null), undefined);
  assert.equal(guardMeterTitle(undefined), undefined);
  for (const tone of ["mark", "won", "miss", "spoils", ""]) {
    assert.equal(guardMeterTitle(guardFillMeter(tone, 0.4)), undefined);
  }
});

test("the plaque titles the bar from the helper and leaves the reading as it was", () => {
  const src = readFileSync(new URL("./GuardRead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { guardMeterTitle } from "./guardMeterTitle";'), "plaque does not use the title helper");
  assert.equal(src.split("guardMeterTitle(").length - 1, 1, "guard meter title is computed more than once");
  assert.ok(
    src.includes('role={meter ? "meter" : undefined} aria-label={meter?.name} aria-valuemin={meter ? 0 : undefined} aria-valuemax={meter ? 100 : undefined} aria-valuenow={meter?.now} aria-valuetext={meter?.value} title={guardMeterTitle(meter)}'),
    "the bar lost its meter name or has no hover title",
  );
  assert.ok(src.includes("<strong>{line.title}</strong>"), "visible title changed");
  assert.ok(src.includes("{won || <span>{line.note}</span>}"), "visible note changed");
  assert.ok(src.includes("scaleX(${line.fill.toFixed(3)})"), "bar width changed");
  assert.equal(src.includes("title={meter?.name}"), false, "title is the name alone");
  assert.equal(src.includes("title={meter?.value}"), false, "title is the reading alone");
  assert.equal(src.includes(">Time left to strike<"), false);
  assert.equal(src.includes(">Time left to dodge<"), false);
});
