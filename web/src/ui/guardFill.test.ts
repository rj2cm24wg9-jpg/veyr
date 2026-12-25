import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guardFillMeter, guardFillNow } from "./guardFill.ts";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("the strike and dodge bars are the time left, as a whole percent", () => {
  assert.deepEqual(guardFillMeter("open", 1), { name: "Time left to strike", now: 100, value: "100 percent" });
  assert.deepEqual(guardFillMeter("open", 0), { name: "Time left to strike", now: 0, value: "0 percent" });
  assert.deepEqual(guardFillMeter("flee", 0.336), { name: "Time left to dodge", now: 34, value: "34 percent" });
  assert.deepEqual(guardFillMeter("flee", 0.5), { name: "Time left to dodge", now: 50, value: "50 percent" });
});

test("a mark, a riposte count, and a mistake are not a second reading of the bar", () => {
  for (const tone of ["mark", "won", "miss", "spoils", ""]) assert.equal(guardFillMeter(tone, 0.4), null);
});

test("the percent stays inside the bar", () => {
  assert.equal(guardFillNow(0), 0);
  assert.equal(guardFillNow(1), 100);
  assert.equal(guardFillNow(0.334), 33);
  assert.equal(guardFillNow(1.4), 100);
  assert.equal(guardFillNow(-0.2), 0);
  assert.equal(guardFillNow(Number.NaN), 0);
  assert.equal(guardFillNow(Number.POSITIVE_INFINITY), 0);
});

test("strike and dodge put the time left in the bar, not in the words", () => {
  const guard = read("../game/combat/hero-guard.ts");
  assert.match(guard, /tone: "open", title: "Strike now", note: "Parried: your next light blow hits harder", fill: 1 - parried \/ window/);
  assert.match(guard, /tone: "flee", title: "Dodge", note: .+?, fill: 1 - g\.call\.progress/);
  assert.match(guard, /of \$\{r\.need\} clean rolls/);
  assert.match(guard, /of \$\{m\.need\} parries/);
  assert.equal(guard.includes("Time left to strike"), false);
  assert.equal(guard.includes("Time left to dodge"), false);
});

test("the plaque names that bar and leaves the visible words as they are", () => {
  const src = read("./GuardRead.tsx");
  assert.match(src, /const meter = guardFillMeter\(line\.tone, line\.fill\)/);
  assert.match(src, /role=\{meter \? "meter" : undefined\}/);
  assert.match(src, /aria-label=\{meter\?\.name\}/);
  assert.match(src, /aria-valuemin=\{meter \? 0 : undefined\}/);
  assert.match(src, /aria-valuemax=\{meter \? 100 : undefined\}/);
  assert.match(src, /aria-valuenow=\{meter\?\.now\}/);
  assert.match(src, /aria-valuetext=\{meter\?\.value\}/);
  assert.match(src, /scaleX\(\$\{line\.fill\.toFixed\(3\)\}\)/);
  assert.match(src, /<strong>\{line\.title\}<\/strong>/);
  assert.match(src, /<strong>\{spoils\.title\}<\/strong><span>\{spoils\.note\}<\/span>/);
  assert.match(src, /\{won \|\| <span>\{line\.note\}<\/span>\}/);
  assert.equal(src.includes(">Time left to strike<"), false);
  assert.equal(src.includes(">Time left to dodge<"), false);
  const controls = read("./Controls.tsx");
  assert.equal(controls.includes("Time left to strike"), false);
  assert.equal(controls.includes("Time left to dodge"), false);
});
