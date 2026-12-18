import assert from "node:assert/strict";
import { test } from "node:test";
import { BOONS } from "./boons.ts";
import { EXPOSURES, exposure, exposureAt, exposureLine, isNight } from "./exposure.ts";

test("SURV-02: the weather bites outdoors only, by zone and by night", () => {
  assert.equal(exposureAt("over", false, 13, false), null, "a mild dry day in Hearthfen");
  assert.equal(exposureAt("over", false, 23, false)?.id, "chill");
  assert.equal(exposureAt("kingdom", false, 3, false)?.id, "chill");
  assert.equal(exposureAt("hunt", false, 13, true)?.id, "soaked", "rain by day soaks you");
  assert.equal(exposureAt("over", false, 23, true)?.id, "soaked", "a wet night reads as soaked, one exposure at a time");
  assert.equal(exposureAt("mire", false, 13, false)?.id, "damp", "the Mire is damp all day");
  assert.equal(exposureAt("waste", false, 13, true)?.id, "ash");
  for (const z of ["castle", "kennel", "keep", "citadel", "mine"] as const) assert.equal(exposureAt(z, true, 23, true), null, z + " is indoors");
  assert.ok(isNight(21) && isNight(4.9) && !isNight(5) && !isNight(20.9));
});

test("SURV-02: a fire, or the right meal, keeps each exposure off; the wrong meal does not", () => {
  for (const w of Object.values(EXPOSURES)) {
    assert.equal(exposure(w, true, null), null, w.id + ": a fire keeps it off");
    assert.equal(exposure(w, false, null)?.id, w.id, w.id + ": bites with no meal");
    assert.equal(exposure(w, false, "hearthkept"), null, w.id + ": the feast keeps every one off");
    for (const b of w.boons) assert.ok(BOONS[b], b + " is a real boon");
  }
  assert.equal(exposure(EXPOSURES.chill, false, "hearty"), null);
  assert.equal(exposure(EXPOSURES.soaked, false, "hearty"), null);
  assert.equal(exposure(EXPOSURES.chill, false, "mending")?.id, "chill", "broth is for the damp, not the cold");
  assert.equal(exposure(EXPOSURES.damp, false, "mending"), null);
  assert.equal(exposure(EXPOSURES.ash, false, "stout"), null);
  assert.equal(exposure(EXPOSURES.ash, false, "trail")?.id, "ash");
  assert.equal(exposure(null, false, null), null);
});

test("SURV-02: exposure is modest and never touches damage", () => {
  for (const w of Object.values(EXPOSURES)) {
    assert.ok(w.drain > 1 && w.drain <= 1.4, w.id + " drain");
    assert.ok(w.stamRegen >= 0.8 && w.stamRegen < 1, w.id + " stamina");
    assert.deepEqual(Object.keys(w).sort(), ["boons", "drain", "id", "name", "stamRegen", "text", "ward"], w.id + " has no damage or health effect");
  }
  // every one of the four specialised meal boons, bar the road ration, wards some weather
  const warding = new Set(Object.values(EXPOSURES).flatMap((w) => w.boons));
  for (const b of ["hearty", "mending", "stout", "hearthkept"]) assert.ok(warding.has(b), b);
});

test("SURV-02: lines when the weather starts and stops biting", () => {
  assert.equal(exposureLine(null, null), null);
  assert.equal(exposureLine(EXPOSURES.chill, EXPOSURES.chill), null);
  assert.equal(exposureLine(null, EXPOSURES.damp), "Mire damp. A fire, or hot broth or pie, keeps it off.");
  assert.equal(exposureLine(EXPOSURES.chill, null), "The night chill no longer bites.");
});
