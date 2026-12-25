import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guardFillMeter } from "./guardFill.ts";
import { guardTimeLeft } from "./guardTimeLeft.ts";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("strike and dodge say the same whole percent the meter uses", () => {
  for (const [tone, fill] of [["open", 1], ["open", 0], ["flee", 0.336], ["flee", 0.5], ["open", 1.4], ["flee", Number.NaN]] as const) {
    const meter = guardFillMeter(tone, fill);
    assert.ok(meter, tone);
    assert.equal(guardTimeLeft(tone, fill), `${meter.now}% left`);
  }
  assert.equal(guardTimeLeft("open", 1), "100% left");
  assert.equal(guardTimeLeft("flee", 0.336), "34% left");
  assert.equal(guardTimeLeft("flee", Number.NaN), "0% left");
});

test("a count the note already prints is not said again", () => {
  for (const tone of ["mark", "won", "miss", "spoils", ""]) assert.equal(guardTimeLeft(tone, 0.4), "");
});

test("the plaque prints that remainder and leaves the line's own words", () => {
  const src = read("./GuardRead.tsx");
  assert.match(src, /import \{ guardTimeLeft \} from "\.\/guardTimeLeft"/);
  assert.match(src, /const left = guardTimeLeft\(line\.tone, line\.fill\)/);
  assert.match(src, /<strong>\{line\.title\}<\/strong>/);
  assert.match(src, /\{won \|\| <span>\{line\.note\}<\/span>\}/);
  assert.match(src, /\{left && <small aria-hidden="true" style=\{GUARD_TIME_LEFT\}>\{left\}<\/small>\}/);
  assert.equal(src.includes("title={left}"), false);
  assert.equal(src.includes("aria-label={left}"), false);
  assert.equal(src.includes(">Time left to strike<"), false);
  assert.equal(src.includes(">Time left to dodge<"), false);
});
