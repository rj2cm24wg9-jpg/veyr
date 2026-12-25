import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Craft rows were bare "Craft" / "Upgrade to Tier 2", so tabbing the
// list never said which recipe or station, or what it costs.
// The bag and its recipe panel are JSX, so pin labels across both modules.
const src = ["../App.tsx", "./Crafting.tsx"].map(path =>
  readFileSync(new URL(path, import.meta.url), "utf8")).join("\n");
test("craft and station-upgrade buttons name recipe, station and cost", () => {
  assert.ok(src.includes("const craftLabel = `Craft ${c.name}: ${c.have}"), "craft label does not name recipe and cost");
  assert.ok(src.includes("aria-label={craftLabel}"), "craft label is not the button name");
  // A station-locked recipe's button is disabled, but the lock reason
  // sat only in row text, so the label still promised "Craft X".
  assert.ok(src.includes("${c.stationLock ? `. ${c.stationLock}` :"), "craft label does not announce station lock");
  assert.ok(src.includes("const upgradeLabel = `Upgrade ${station.name} to Tier 2: ${station.cost}"), "upgrade label does not name station and cost");
  assert.ok(src.includes("aria-label={upgradeLabel}"), "upgrade label is not the button name");
  // Disabled for any other reason (wrong station, materials short) the
  // label still promised "Craft X" with no reason.
  assert.ok(src.includes("!c.can ? `. Needs ${station}`"), "craft label does not announce station need");
  assert.ok(src.includes("\". Not enough materials\""), "craft label does not announce materials short");
  // Upgrade ok is !homeBusy && affordable; hud.home.busy tells the two
  // apart, so a disabled upgrade can say which.
  assert.ok(src.includes("station.ok ? \"\" : hud.home?.busy ? \", busy\" : \", not enough materials\""), "upgrade label does not announce disabled reason");
});

test("station names stay keyed by the Station union, not widened", () => {
  // STATION_NAMES is Record<Station, string>; aliasing it to
  // Record<string, string> lets a typo'd station id render undefined
  // instead of failing typecheck.
  assert.ok(!src.includes("STATION_NAME: Record<string, string>"), "station name map widened to Record<string, string>");
  assert.ok(src.includes("STATION_NAMES[station]"), "craft tab does not read station name from the typed map");
});

test("station-upgrade tier labels use the station's current tier", () => {
  const game = readFileSync(new URL("../game/Game.ts", import.meta.url), "utf8");
  assert.ok(game.includes("name: station.name, tier: pieceTier(piece)"), "HUD upgrade entry does not include the station's tier");
  assert.ok(src.includes("{r.u.name} · Tier {r.u.tier}"), "upgrade row does not show the station's current tier");
  assert.ok(src.includes("Tier {sel.u.tier} to 2"), "upgrade details do not show the station's current tier");
});

// Each craft row resolved its station name twice per render: once for
// the visible station line and once inside the Craft button's label.
test("craft row station name is resolved once", () => {
  const expr = "c.stationNeed ?? STATION_NAMES[c.station as Station] ?? c.station";
  assert.ok(src.includes(`const station = ${expr};`), "craft station name not resolved once");
  assert.equal(src.split(expr).length - 1, 1, "craft station expression still computed more than once");
});

// Bag read hud.station three times per render: the opening-tab
// choice and twice in the Craft tab label.
test("bag resolves the station once", () => {
  assert.ok(src.includes("const station = hud.station;"), "bag station not resolved once");
  assert.equal((src.match(/hud\.station(?![A-Za-z])/g) ?? []).length, 1, "hud.station still read more than once");
});

// Bag read hud.waystoneNote twice per render (gate + text),
// hud.crafts twice (rows + empty check) and hud.craftsHidden twice
// (gate + count).
test("bag resolves waystoneNote, crafts and craftsHidden once", () => {
  assert.ok(src.includes("const waystoneNote = hud.waystoneNote;"), "bag waystoneNote not resolved once");
  assert.ok(!src.includes("{hud.waystoneNote &&"), "bag note gate still walks hud.waystoneNote");
  assert.ok(src.includes("const crafts = hud.crafts;"), "bag crafts not resolved once");
  assert.equal((src.match(/hud\.crafts(?![A-Za-z])/g) ?? []).length, 1, "hud.crafts still read more than once");
  assert.ok(src.includes("const craftsHidden = hud.craftsHidden;"), "bag craftsHidden not resolved once");
  assert.equal((src.match(/hud\.craftsHidden(?![A-Za-z])/g) ?? []).length, 1, "hud.craftsHidden still read more than once");
});
