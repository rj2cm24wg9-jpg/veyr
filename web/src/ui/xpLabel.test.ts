import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { xpFill, xpLabel } from "./xpLabel.ts";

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

// The fill clamps both ends for xp below xpLo (stale save
// thresholds) and past xpHi, but the label did not: the row read
// "-50/200" or "250/200" beside an empty/full bar. Label and bar
// must agree.
test("xp label clamps progress to the span like the fill", () => {
  assert.deepEqual(xpLabel(50, 100, 300), { num: "0/200", title: "0 / 200 XP" });
  assert.deepEqual(xpLabel(400, 100, 300), { num: "200/200", title: "200 / 200 XP" });
});

// The HUD XP row called xpLabel three times for one render (title,
// aria-label, num); compute it once so the three can't drift apart.
test("hud xp row computes xpLabel once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const xp = xpLabel(xpNow, xpLo, xpHi);"), "xp label not computed once");
  assert.ok(src.includes("const { title: xpTitle, num: xpNum } = xp;"), "xp fields not resolved once");
  assert.ok(src.includes('title={xpTitle} aria-label={xpTitle}'), "xp row title/label not from the single compute");
  assert.equal(src.split("xp.title").length - 1, 0, "xp.title still walked");
  assert.ok(src.includes('<span className="vm-xp-num">{xpNum}</span>'), "xp row num not from the single compute");
  assert.equal(src.split("xp.num").length - 1, 0, "xp.num still walked");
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
  assert.ok(src.includes("const xpWidth = `${xpFill(xpNow, xpLo, xpHi)}%`;"), "xp bar not using xpFill");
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
  assert.ok(src.includes("const xpWidth = `${xpFill(xpNow, xpLo, xpHi)}%`;"), "xp bar not from the destructure");
});
