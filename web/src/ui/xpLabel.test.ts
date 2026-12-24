import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { xpFill, xpLabel, xpNearLevel } from "./xpLabel.ts";

test("xp readout never divides by a zero span at the level cap", () => {
  assert.deepEqual(xpLabel(150, 100, 300), { num: "50/200", title: "50 / 200 XP" });
  // At LEVEL_CAP, Game sets xpHi = xpLo (no next threshold): was "1234/0".
  assert.deepEqual(xpLabel(999999, 998765, 998765), { num: "MAX", title: "Level cap reached" });
});

test("bag stats xp line uses xpLabel, not a raw span that reads n/1 at cap", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\{hud\.xp - hud\.xpLo\}\//);
  assert.match(src, /Level \{level\} · \{xpLabel\(xp, xpLo, xpHi\)\.title\}/);
});

test("hud xp row uses xpLabel", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.match(src, /xpLabel\(xpNow, xpLo, xpHi\)/);
});

// The HUD XP row called xpLabel three times for one render (title,
// aria-label, num); compute it once so the three can't drift apart.
test("hud xp row computes xpLabel once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const xp = xpLabel(xpNow, xpLo, xpHi);"), "xp label not computed once");
  assert.ok(src.includes('title={xp.title} aria-label={xp.title}'), "xp row title/label not from the single compute");
  assert.ok(src.includes('<span className="vm-xp-num">{xp.num}</span>'), "xp row num not from the single compute");
  assert.equal(src.match(/xpLabel\(/g)?.length, 2, "xpLabel still called per-attribute (const + bag stats only)");
});

// The XP bar clamped only the top end; xp below xpLo (stale save
// thresholds) gave a negative width, which CSS drops, leaving the
// block fill at auto = full. Bar clamps both ends; XP now does too.
test("xp fill clamps both ends and fills at the cap", () => {
  assert.equal(xpFill(150, 100, 300), 25);
  assert.equal(xpFill(50, 100, 300), 0);
  assert.equal(xpFill(400, 100, 300), 100);
  assert.equal(xpFill(999999, 998765, 998765), 100);
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("width: `${xpFill(xpNow, xpLo, xpHi)}%`"), "xp bar not using xpFill");
});

// Play read hud.xp/xpLo/xpHi twice per render (xpLabel for the row,
// xpFill for the bar); now destructured once, and Bag stats likewise,
// so no hud.xp* reads remain in App.tsx.
test("play resolves xp fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const f of ["xp", "xpLo", "xpHi"]) {
    assert.equal([...src.matchAll(new RegExp(`\\bhud\\.${f}\\b`, "g"))].length, 0, `hud.${f} still walked outside destructures`);
  }
  assert.ok(src.includes("const { xp: xpNow, xpLo, xpHi } = hud;"), "xp destructure missing");
  assert.ok(src.includes("const xp = xpLabel(xpNow, xpLo, xpHi);"), "xp label not from the destructure");
  assert.ok(src.includes("width: `${xpFill(xpNow, xpLo, xpHi)}%`"), "xp bar not from the destructure");
});

// 10% and 95% of a level looked the same. Near starts at 90% and
// ends before the level itself, so a full bar and the cap stay quiet.
test("xp is near the next level only from 90% up to the level", () => {
  assert.equal(xpNearLevel(89, 0, 100), false);
  assert.equal(xpNearLevel(89.999, 0, 100), false);
  assert.equal(xpNearLevel(90, 0, 100), true);
  assert.equal(xpNearLevel(99, 0, 100), true);
  assert.equal(xpNearLevel(99.999, 0, 100), true);
  assert.equal(xpNearLevel(100, 0, 100), false);
  assert.equal(xpFill(90, 0, 100), 90);
  assert.equal(xpNearLevel(280, 100, 300), true);
  assert.equal(xpNearLevel(279, 100, 300), false);
  assert.equal(xpNearLevel(300, 100, 300), false);
});

test("xp is not near a level at the cap or below the current threshold", () => {
  assert.equal(xpNearLevel(999999, 998765, 998765), false);
  assert.equal(xpNearLevel(50, 100, 50), false);
  assert.equal(xpNearLevel(50, 100, 300), false);
  assert.equal(xpNearLevel(0, 100, 300), false);
  assert.equal(xpNearLevel(400, 100, 300), false);
});
