import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { SPEEDS } from "../../content.ts";

// the rules alone, out of the module that also draws them
const src = readFileSync(new URL("./bram-toll.ts", import.meta.url), "utf8");
const num = (k: string) => Number(src.match(new RegExp(`\\b${k}: ([\\d.]+)`))![1]);
const r = num("r"), safe = num("safe"), tell = num("tell"), lock = num("lock"), air = num("air");

test("from its very middle there is time to walk out of the fixed ring, onto the safe line", () => {
  assert.ok(safe > r, "a gap between them");
  const time = lock + air;
  assert.ok(safe / SPEEDS.walk + 0.4 < time, `${(safe / SPEEDS.walk).toFixed(2)} s to walk and four tenths to react, of ${time} s`);
  assert.ok(tell + air < 2, "and it is still a slam, not a wait");
});

test("out of the middle of the charge's lane there is time to walk, from as near as he charges", () => {
  const run = src.slice(src.indexOf("export const RUN")), of = (k: string) => Number(run.match(new RegExp(`\\b${k}: ([\\d.]+)`))![1]);
  assert.ok(of("safe") > of("wide"));
  const there = of("lock") + 5 / (of("long") / of("time"));
  assert.ok(of("safe") / SPEEDS.walk + 0.4 < there, `${there.toFixed(2)} s`);
});
