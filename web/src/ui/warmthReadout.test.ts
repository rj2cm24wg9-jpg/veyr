import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { warmthClock, warmthPercent, warmthReadout } from "./warmthReadout.ts";

const LAST = 120;

// The camp rest card showed a percent while warming and a clock once you
// stood. Warm through left that count blank. The helper fills it with the
// same clock, and the card prints the figure where the eye can read it.

test("warming still steps by five percent", () => {
  assert.equal(warmthPercent(0), "0%");
  assert.equal(warmthPercent(0.12), "10%");
  assert.equal(warmthPercent(0.13), "15%");
  assert.equal(warmthPercent(0.5), "50%");
  assert.equal(warmthPercent(0.99), "100%");
  assert.deepEqual(warmthReadout(0, true, LAST), { name: "Warming", figure: "0%" });
  assert.deepEqual(warmthReadout(0.47, true, LAST), { name: "Warming", figure: "45%" });
  assert.deepEqual(warmthReadout(0.99, true, LAST), { name: "Warming", figure: "100%" });
});

test("the clock is how long a full hold still has left", () => {
  assert.equal(warmthClock(1, LAST), "2:00");
  assert.equal(warmthClock(0.5, LAST), "1:00");
  assert.equal(warmthClock(0.49, LAST), "0:59");
  assert.equal(warmthClock(1 / LAST, LAST), "0:01");
  assert.deepEqual(warmthReadout(1, false, LAST), { name: "Warmed", figure: "2:00" });
  assert.deepEqual(warmthReadout(0.5, false, LAST), { name: "Warmed", figure: "1:00" });
  assert.deepEqual(warmthReadout(0.49, false, 90), { name: "Warmed", figure: "0:45" });
});

test("warm through shows the same clock the standing line uses", () => {
  const through = warmthReadout(1, true, LAST);
  const stood = warmthReadout(1, false, LAST);
  assert.ok(through);
  assert.equal(through.name, "Warm through");
  assert.equal(through.figure, "2:00");
  assert.equal(through.figure, stood?.figure);
  assert.notEqual(through.figure, "");
  assert.deepEqual(warmthReadout(1, true, 90), { name: "Warm through", figure: "1:30" });
});

test("cold and on your feet shows nothing", () => {
  assert.equal(warmthReadout(0, false, LAST), null);
  assert.equal(warmthReadout(-0.2, false, LAST), null);
});

test("the camp rest card prints the warm-through clock in the count slot", () => {
  const src = readFileSync(new URL("../game/world/bandit-rest.ts", import.meta.url), "utf8");
  assert.match(src, /import \{ warmthReadout \} from "\.\.\/\.\.\/ui\/warmthReadout\.ts"/);
  assert.match(src, /const read = warmthReadout\(warm, sitting, REST\.last\)/);
  assert.match(src, /card\.querySelector\("span"\)!\.textContent = figure/);
  assert.equal(src.includes('"Warm through|"'), false, "warm through still leaves the count blank");
  assert.equal(src.includes("Warm through|"), false);
});
