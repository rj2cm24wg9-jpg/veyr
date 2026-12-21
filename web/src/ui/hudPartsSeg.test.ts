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

test("play resolves party layout class once", () => {
  // Boss bar and top bar each derived the has-party suffix from
  // hasParty; one partyClass const feeds both layouts.
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const partyClass = hasParty ? " has-party" : "";'), "party class not resolved once");
  assert.ok(src.includes('className={`vm-boss${partyClass}`}'), "boss bar does not read partyClass");
  assert.ok(src.includes("<div className={topClass}>"), "top bar does not read topClass");
  assert.equal(src.split('" has-party"').length - 1, 1, "party suffix still derived twice");
});

test("quest tracker resolves toggle verb once", () => {
  // The toggle label derived Hide/Show from open inline; one verb
  // const feeds the label so it cannot disagree with aria-expanded.
  const src = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const verb = open ? "Hide" : "Show";'), "toggle verb not resolved once");
  assert.ok(src.includes('const label = sub ? `${title}. ${verb} the quest details` : title;'), "toggle label does not read verb");
  assert.ok(src.includes("aria-label={label}"), "toggle does not read label");
  assert.ok(!src.includes('${open ? "Hide" : "Show"}'), "toggle verb still derived inline");
});

// Play built the vignette hurt/low class inline in JSX while hurt
// and low were resolved once; resolve the vignette class once.
test("play resolves vignette class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const vignetteClass = ["vm-vignette", hurt && "hurt", low && "low"].filter(Boolean).join(" ");'), "vignette class not resolved once");
  assert.ok(src.includes("<div className={vignetteClass} />"), "vignette does not read vignetteClass");
  assert.equal(src.split('hurt ? "hurt"').length - 1, 0, "hurt still branched in vignette class");
  assert.equal(src.split('low ? "low"').length - 1, 0, "low still branched in vignette class");
});

// Compass built the objective edge class inline in JSX, re-deriving
// the off-strip gate; resolve the objective class once.
test("compass resolves objective class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const compass = src.slice(src.indexOf("function Compass"), src.indexOf("// Blip kinds"));
  assert.ok(compass.includes('const objectiveClass = ["vm-cobj", bearing !== null && Math.abs(bearing) > halfSpan && "edge"].filter(Boolean).join(" ");'), "objective class not resolved once");
  assert.ok(compass.includes("<span className={objectiveClass}"), "objective does not read objectiveClass");
  assert.equal(compass.split('vm-cobj ${Math.abs(bearing)').length - 1, 0, "bearing still branched in objective class");
});

// Play built the top-bar party/building class inline in JSX while
// hasParty and building were resolved once; resolve it once.
test("play resolves top bar class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const topClass = ["vm-top", hasParty && "has-party", building && "is-building"].filter(Boolean).join(" ");'), "top bar class not resolved once");
  assert.ok(src.includes("<div className={topClass}>"), "top bar does not read topClass");
  assert.equal(src.split('building ? " is-building"').length - 1, 0, "building still branched in top bar class");
});

// QuestTracker built the collapsed class inline in JSX while open
// was resolved once; resolve the tracker class once.
test("quest tracker resolves tracker class once", () => {
  const src = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const trackerClass = ["vm-objective", "vm-tracker", !open && "is-collapsed"].filter(Boolean).join(" ");'), "tracker class not resolved once");
  assert.ok(src.includes("<div className={trackerClass}>"), "tracker does not read trackerClass");
  assert.equal(src.split('open ? "" : " is-collapsed"').length - 1, 0, "open still branched in tracker class");
});

// Play built the toast build class inline in JSX while building was
// resolved once; resolve the toast class once beside topClass.
test("play resolves toast class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const play = src.slice(src.indexOf("export function Play"), src.indexOf("function Bag"));
  assert.ok(play.includes('const toastClass = ["vm-toast", building && "vm-build-toast"].filter(Boolean).join(" ");'), "toast class not resolved once");
  assert.ok(play.includes("<div className={toastClass} key={toastId}"), "toast does not read toastClass");
  assert.equal(play.split('building ? "vm-toast').length - 1, 0, "building still branched in toast class");
});

// With no detail text the tracker toggle still announced
// aria-expanded and "Hide the quest details" while controlling
// nothing; expanded and the label now follow the detail line.
test("quest tracker toggle does not promise details it has not got", () => {
  const src = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const expanded = !!showDetails;"), "expanded does not follow the detail line");
  assert.ok(src.includes("aria-expanded={expanded}"), "toggle does not read expanded");
  assert.ok(src.includes('const label = sub ? `${title}. ${verb} the quest details` : title;'), "label promises details without a detail line");
  assert.ok(src.includes("aria-label={label}"), "toggle does not read label");
});

// Bar built its fill width inline in JSX beside resolved shown and
// barClass; resolve the clamped width once.
test("bar resolves fill width once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bar = src.slice(src.indexOf("function Bar("), src.indexOf("function Crowns("));
  assert.ok(bar.includes("const fillWidth = `${Math.max(0, Math.min(100, (v / max) * 100))}%`;"), "fill width not resolved once");
  assert.ok(bar.includes("<i style={{ width: fillWidth }} />"), "bar fill does not read fillWidth");
  assert.equal(bar.split("style={{ width: `${").length - 1, 0, "fill width still built inline");
});
