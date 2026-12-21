import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The quest tracker toggle announced expanded/collapsed but pointed
// at nothing: the detail line it folds had no id, so a screen
// reader could not jump from the toggle to the details.
// HudParts.tsx is JSX, so pin the wiring in source.
test("quest tracker toggle controls the detail line it folds", () => {
  const src = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('aria-controls={showDetails ? "vm-tracker-details" : undefined}'), "toggle does not name what it controls, or names it while the detail line is not rendered");
  assert.ok(src.includes("const showDetails = open && sub;"), "detail gate not resolved once");
  assert.ok(src.includes('<span id="vm-tracker-details">{sub}</span>'), "detail line has no id to control");
});

// Play already derived hasParty for the boss/top layout classes but
// re-derived the same online-solo check for the Party readout, and
// walked hud.home?.building three times (hotbar gate, top class,
// toast class).
test("play reuses hasParty and resolves building once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("{hasParty && <Party hud={hud} />}"), "party readout re-derives hasParty");
  assert.ok(src.includes("const building = !!home?.building;"), "building not resolved once");
  // Rotate hint (App shell) only; Play reads the resolved home const.
  assert.equal(src.split("hud.home?.building").length - 1, 1, "building still walked in Play");
});

// Play walked hud.tip three times per render (gate, key, text) and
// hud.banner four times (gate, key, title, sub).
test("play resolves tip and banner once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const tip = hud.tip;"), "tip not resolved once");
  assert.ok(src.includes("const banner = hud.banner;"), "banner not resolved once");
  assert.ok(!src.includes("hud.tip."), "tip still walked in Play");
  assert.ok(!src.includes("hud.banner."), "banner still walked in Play");
});

test("quest tracker detail gate is resolved once", () => {
  // aria-controls and the detail line each re-derived open && sub;
  // one showDetails const feeds both so they cannot disagree.
  const src = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const showDetails = open && sub;"), "showDetails not resolved once");
  assert.ok(src.includes('aria-controls={showDetails ? "vm-tracker-details" : undefined}'), "aria-controls does not read showDetails");
  assert.ok(src.includes('{showDetails && <span id="vm-tracker-details">{sub}</span>}'), "detail line does not read showDetails");
  assert.equal(src.split("open && sub").length - 1, 1, "detail gate still re-derived");
});

test("quest tracker toggle resolves next state once", () => {
  // toggle negated open for setOpen and re-derived it for the
  // persisted flag; one next const feeds both.
  const src = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const next = !open;"), "next state not resolved once");
  assert.ok(src.includes("setOpen(next);"), "setOpen does not read next");
  assert.ok(src.includes('localStorage.setItem(TRACKER_KEY, next ? "1" : "0");'), "persisted flag does not read next");
  assert.ok(!src.includes("setOpen(!open)"), "toggle still negates open inline");
});
