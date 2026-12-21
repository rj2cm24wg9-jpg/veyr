import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Craft rows were bare "Craft" / "Upgrade to Tier 2", so tabbing the
// list never said which recipe or station, or what it costs.
// App.tsx is JSX, so pin the labels in source.
test("craft and station-upgrade buttons name recipe, station and cost", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const craftLabel = `Craft ${name}: ${have}"), "craft label does not name recipe and cost");
  assert.ok(src.includes("aria-label={craftLabel}"), "craft button does not read craftLabel");
  // A station-locked recipe's button is disabled, but the lock reason
  // sat only in row text, so the label still promised "Craft X".
  assert.ok(src.includes("${lockNote ? `. ${lockNote}` :"), "craft label does not announce station lock");
  assert.ok(src.includes("const upgradeLabel = `Upgrade ${stationName} to Tier 2: ${cost}"), "upgrade label does not name station and cost");
  assert.ok(src.includes("aria-label={upgradeLabel}"), "upgrade button does not read upgradeLabel");
  // Disabled for any other reason (wrong station, materials short) the
  // label still promised "Craft X" with no reason.
  assert.ok(src.includes("!can ? `. Needs ${station}`"), "craft label does not announce station need");
  assert.ok(src.includes("\". Not enough materials\""), "craft label does not announce materials short");
  // Upgrade ok is !homeBusy && affordable; hud.home.busy tells the two
  // apart, so a disabled upgrade can say which.
  assert.ok(src.includes("ok ? \"\" : hud.home?.busy ? \", busy\" : \", not enough materials\""), "upgrade label does not announce disabled reason");
});

test("station names stay keyed by the Station union, not widened", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // STATION_NAMES is Record<Station, string>; aliasing it to
  // Record<string, string> lets a typo'd station id render undefined
  // instead of failing typecheck.
  assert.ok(!src.includes("STATION_NAME: Record<string, string>"), "station name map widened to Record<string, string>");
  assert.ok(src.includes("STATION_NAMES[station]"), "craft tab does not read station name from the typed map");
});

// Each craft row resolved its station name twice per render: once for
// the visible station line and once inside the Craft button's label.
test("craft row station name is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const expr = "stationNeed ?? STATION_NAMES[stationId as Station] ?? stationId";
  assert.ok(src.includes(`const station = ${expr};`), "craft station name not resolved once");
  assert.equal(src.split(expr).length - 1, 1, "craft station expression still computed more than once");
});

// Bag read hud.station three times per render: the opening-tab
// choice and twice in the Craft tab label.
test("bag resolves the station once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const station = hud.station;"), "bag station not resolved once");
  assert.equal((src.match(/hud\.station(?![A-Za-z])/g) ?? []).length, 1, "hud.station still read more than once");
});

// Bag read hud.waystoneNote twice per render (gate + text),
// hud.crafts twice (rows + empty check) and hud.craftsHidden twice
// (gate + count).
test("bag resolves waystoneNote, crafts and craftsHidden once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const waystoneNote = hud.waystoneNote;"), "bag waystoneNote not resolved once");
  assert.ok(!src.includes("{hud.waystoneNote &&"), "bag note gate still walks hud.waystoneNote");
  assert.ok(src.includes("const crafts = hud.crafts;"), "bag crafts not resolved once");
  assert.equal((src.match(/hud\.crafts(?![A-Za-z])/g) ?? []).length, 1, "hud.crafts still read more than once");
  assert.ok(src.includes("const craftsHidden = hud.craftsHidden;"), "bag craftsHidden not resolved once");
  assert.equal((src.match(/hud\.craftsHidden(?![A-Za-z])/g) ?? []).length, 1, "hud.craftsHidden still read more than once");
});

// Each craft row walked c.name/c.have/c.ok/c.locked/c.stationLock
// repeatedly per render (class, text, label, disabled, click).
test("craft row resolves its fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { id, out, name, have, can, ok, locked, level, station: stationId, stationNeed, stationLock } = c;"), "craft row fields not resolved once");
  assert.ok(!src.includes("{c.name}"), "craft row still walks c.name");
  assert.ok(!src.includes("disabled={!c.ok}"), "craft row still walks c.ok");
});

// Each station-upgrade row walked station.name/cost/ok repeatedly
// per render (text, label, disabled, click).
test("station upgrade rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { key, name: stationName, cost, ok } = station;"), "station upgrade fields not resolved once");
  assert.ok(!src.includes("{station.name}"), "station upgrade row still walks station.name");
  assert.ok(!src.includes("disabled={!station.ok}"), "station upgrade row still walks station.ok");
});

// Bag compared station against "hand" twice: the opening-tab choice
// in the useState initializer and the Craft tab's station suffix.
test("bag resolves the at-station flag once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const atStation = station !== "hand";'), "at-station flag not resolved once");
  assert.equal(src.split('station !== "hand"').length - 1, 1, "station still compared against hand repeatedly");
  assert.ok(src.includes('return hint ?? (atStation ? "craft" : "bag");'), "opening tab does not read the at-station flag");
  assert.ok(src.includes("const stationNote = atStation ?"), "craft tab suffix does not read the at-station flag");
});

// Each craft row re-derived its lock note three times (gate, text,
// button label suffix); resolve it once.
test("craft row resolves lock note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const lockNote = stationLock ?? (locked ? `Unlocks at level ${level}` : null);"), "craft lock note not resolved once");
  assert.ok(src.includes("{lockNote && <em className=\"need\">{lockNote}</em>}"), "craft lock line does not read the shared note");
  assert.ok(src.includes("${lockNote ? `. ${lockNote}` :"), "craft label does not read the shared note");
  assert.ok(!src.includes("(stationLock || locked)"), "craft row still re-derives the lock gate");
});

// Craft rows built their locked/ok class inline in JSX while lockNote
// was resolved once; resolve the row class once.
test("craft rows resolve row class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const crafts = src.slice(src.indexOf("crafts.map"), src.indexOf("function Shop"));
  assert.ok(crafts.includes('const rowClass = ["vm-craft", locked ? "locked" : ok && "ok"].filter(Boolean).join(" ");'), "craft row class not resolved once");
  assert.ok(crafts.includes("className={rowClass}"), "craft class does not read rowClass");
  assert.equal(crafts.split('locked ? "locked"').length - 1, 1, "locked class still branched in JSX");
});

// Craft rows built the station need class inline in JSX while the
// row class was resolved once; resolve the need class once.
test("craft rows resolve station need class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const crafts = src.slice(src.indexOf("crafts.map"), src.indexOf("function Shop"));
  assert.ok(crafts.includes('const needClass = [!can && "need"].filter(Boolean).join(" ");'), "craft need class not resolved once");
  assert.ok(crafts.includes("<em className={needClass}>{station}</em>"), "station line does not read needClass");
  assert.ok(!crafts.includes('className={can ? "" : "need"}'), "need class still branched in JSX");
});

// Station upgrade rows built their accessible label inline in JSX
// beside resolved stationName/cost/ok; resolve it once.
test("station upgrade rows resolve upgrade label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const upgrades = src.slice(src.indexOf("hud.stationUpgrades.map"), src.indexOf("crafts.map"));
  assert.ok(upgrades.includes("const upgradeLabel = `Upgrade ${stationName} to Tier 2: ${cost}${ok ? \"\" : hud.home?.busy ? \", busy\" : \", not enough materials\"}`;"), "upgrade label not resolved once");
  assert.ok(upgrades.includes("aria-label={upgradeLabel}"), "upgrade button does not read upgradeLabel");
  assert.equal(upgrades.split("Upgrade ${stationName}").length - 1, 1, "upgrade label still built in JSX");
});

// Craft rows built their accessible label inline in JSX beside
// resolved name/have/lockNote/ok/can/station; resolve it once.
test("craft rows resolve craft label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const crafts = src.slice(src.indexOf("crafts.map"), src.indexOf("function Shop"));
  assert.ok(crafts.includes("const craftLabel = `Craft ${name}: ${have}${lockNote ? `. ${lockNote}` : ok ? \"\" : !can ? `. Needs ${station}` : \". Not enough materials\"}`;"), "craft label not resolved once");
  assert.ok(crafts.includes("aria-label={craftLabel}"), "craft button does not read craftLabel");
  assert.equal(crafts.split("Craft ${name}").length - 1, 1, "craft label still built in JSX");
});

// Craft tab built its station note inline in JSX beside resolved
// atStation/station; resolve the note once with them.
test("craft tab resolves station note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const stationNote = atStation ? `· ${STATION_NAMES[station]}` : "";'), "station note not resolved once");
  assert.ok(src.includes("Craft {stationNote && <em>{stationNote}</em>}"), "craft tab does not read stationNote");
  assert.equal(src.split("{atStation && <em>· {STATION_NAMES[station]}</em>}").length - 1, 0, "station note still branched in JSX");
});

// Craft tab built the undiscovered-recipes line inline in JSX beside
// resolved craftsHidden; resolve the line once.
test("craft tab resolves hidden recipes note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const hiddenNote = `${countLabel(craftsHidden, "recipe")} undiscovered. Find new materials to reveal them.`;'), "hidden note not resolved once");
  assert.ok(src.includes('{craftsHidden > 0 && <p className="vm-sub vm-craft-hidden">{hiddenNote}</p>}'), "craft tab does not read hiddenNote");
  assert.equal(src.split('undiscovered. Find new materials').length - 1, 1, "hidden note still built in JSX");
});

// Station upgrade rows built the Tier 1 title inline in JSX beside
// resolved stationName; resolve the title once.
test("station upgrade rows resolve tier title once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const upgrades = src.slice(src.indexOf("hud.stationUpgrades.map"), src.indexOf("crafts.map"));
  assert.ok(upgrades.includes("const stationTitle = `${stationName} · Tier 1`;"), "station title not resolved once");
  assert.ok(upgrades.includes("<b>{stationTitle}</b>"), "upgrade row does not read stationTitle");
  assert.equal(upgrades.split("<b>{stationName} · Tier 1</b>").length - 1, 0, "station title still built in JSX");
});
