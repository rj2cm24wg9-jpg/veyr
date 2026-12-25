import { test } from "node:test";
import assert from "node:assert/strict";
import { gloomLamps, MOON_MONTH, moonlight, moonPhase, skyPhase, sunLook, underlight, waterLight } from "./sky-phase.ts";
import { createFireflies, wrapAround, FIREFLY_REACH } from "./fireflies.ts";

test("daylight draws none of the night sky", () => {
  assert.deepEqual(skyPhase(0), { dome: 0, dusk: 0, moon: 0, stars: 0, fireflies: 0, lamps: 0 });
});

test("sunset is warm with no stars yet; full night has moon, stars and fireflies and no warm band", () => {
  const sunset = skyPhase(0.5), night = skyPhase(1);
  assert.ok(sunset.dusk > 0.9 && sunset.stars === 0 && sunset.fireflies === 0);
  assert.deepEqual(night, { dome: 1, dusk: 0, moon: 1, stars: 1, fireflies: 1, lamps: 1 });
});

test("cloud hides the stars and nearly all of the moon", () => {
  const p = skyPhase(1, 1);
  assert.equal(p.stars, 0);
  assert.ok(p.moon < 0.15);
});

test("a firefly left behind reappears within reach of the player", () => {
  for (const [v, c] of [[0, 100], [250, -40], [-3, 0]]) {
    const w = wrapAround(v, c);
    assert.ok(w >= c - FIREFLY_REACH && w < c + FIREFLY_REACH);
  }
  assert.equal(wrapAround(3, 0), 3);
});

test("fireflies hover just over the ground they are on, and hide by day", () => {
  const flies = createFireflies(20, { value: 400 });
  flies.update(3, 0, 0, 0, () => 5);
  assert.equal(flies.points.visible, false);
  flies.update(3, 500, -200, 1, () => 5);
  const p = flies.points.geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    assert.ok(Math.abs(p.getX(i) - 500) < FIREFLY_REACH + 2);
    assert.ok(p.getY(i) > 5 && p.getY(i) < 7.5);
  }
});

test("water mirrors the sun by day and the moon at night, dark at the hand-over, and clouds hide the moon", () => {
  assert.deepEqual(waterLight(0), { moon: false, strength: 1 });
  assert.deepEqual(waterLight(1), { moon: true, strength: 1 });
  assert.ok(waterLight(0.77).strength < 0.05);
  assert.ok(waterLight(1, 1).strength < 0.2);
});

test("morning and evening agree at full night and full day, so noon and midnight cannot pop", () => {
  for (const night of [0, 1]) {
    assert.deepEqual(skyPhase(night, 0, true), skyPhase(night, 0, false));
    assert.deepEqual(waterLight(night, 0, true), waterLight(night, 0, false));
  }
});

test("at dawn fireflies, then stars, then lamps give way sooner than they came on at dusk", () => {
  for (const night of [0.55, 0.65, 0.75, 0.85]) {
    const am = skyPhase(night, 0, true), pm = skyPhase(night);
    assert.ok(am.fireflies <= pm.fireflies && am.stars <= pm.stars && am.lamps <= pm.lamps, `night ${night}`);
  }
  assert.equal(skyPhase(0.83, 0, true).fireflies, 0);
  assert.ok(skyPhase(0.7, 0, true).stars === 0 && skyPhase(0.7, 0, true).lamps > 0.3);
  assert.equal(skyPhase(0.43, 0, true).lamps, 0);
});

test("dawn fades change smoothly, and the creek hands from moon to sun at sunrise", () => {
  let last = skyPhase(1, 0, true), water = waterLight(1, 0, true);
  for (let night = 0.99; night >= 0; night -= 0.01) {
    const now = skyPhase(night, 0, true), w = waterLight(night, 0, true);
    for (const key of Object.keys(now) as (keyof typeof now)[]) assert.ok(Math.abs(now[key] - last[key]) < 0.1, `${key} at ${night}`);
    if (w.moon !== water.moon) assert.ok(w.strength < 0.1 && water.strength < 0.1, `jump at ${night}`);
    last = now; water = w;
  }
  assert.ok(waterLight(0.75, 0, true).moon, "moon still on the water with the sun at the horizon");
  assert.ok(!waterLight(0.6, 0, true).moon);
});

test("rain and thunder bring the lamps on, dry skies do not", () => {
  assert.equal(gloomLamps(0, 0), 0);
  assert.ok(gloomLamps(1, 0) > 0.3, "rain lights the whole lantern round");
  assert.ok(gloomLamps(1, 1) <= 0.5);
});

test("cloud is lit from underneath only by a low sun, and a storm smothers it", () => {
  assert.equal(underlight(0), 0);
  assert.equal(underlight(1), 0);
  assert.ok(underlight(0.5) > 0.9);
  assert.ok(underlight(0.5, 1) < 0.25);
});

test("cloud takes the sun off the creek", () => {
  assert.ok(waterLight(0, 1).strength < 0.15);
  assert.equal(waterLight(0, 0).strength, 1);
});

test("the moon waxes and wanes over its month, is full on a new world's first night and holds through midnight", () => {
  assert.equal(moonPhase(1, 20).lit, 1);
  assert.deepEqual(moonPhase(1, 23.9), moonPhase(2, 0.1));
  const month = Array.from({ length: MOON_MONTH }, (_, i) => moonPhase(1 + i, 20).lit);
  assert.equal(Math.min(...month), 0);
  assert.ok(month[1] < month[0] && month[MOON_MONTH - 1] > month[MOON_MONTH - 2], "wanes after full, waxes back");
  assert.deepEqual(moonPhase(1 + MOON_MONTH, 20), moonPhase(1, 20));
});

test("moonlight and the creek glint follow the phase at night and leave the day alone", () => {
  assert.deepEqual(moonlight(0, 0), { key: 1, fill: 1 });
  const dark = moonlight(0, 1), full = moonlight(1, 1);
  assert.ok(dark.key < 0.5 && full.key > 1.2 && dark.fill >= 0.8 && full.fill > dark.fill);
  assert.equal(waterLight(1, 0, false, 0).strength, 0);
  assert.equal(waterLight(0, 0, false, 0).strength, 1);
});

test("sunrise keeps its painted colour into the morning, after the evening would still be plain day", () => {
  const am = skyPhase(0.4, 0, true), pm = skyPhase(0.4);
  assert.ok(am.dome > pm.dome && am.dusk >= pm.dusk, "more dawn than dusk with the sun this high");
  assert.ok(am.dome > 0.6 && am.dusk > 0.9);
});

test("the last stars of the morning are the brightest, and the lamps are out before the painted sky has gone", () => {
  assert.ok(skyPhase(0.8, 0, true).stars > 0 && skyPhase(0.8, 0, true).stars < 0.5);
  assert.equal(skyPhase(0.45, 0, true).lamps, 0);
  assert.ok(skyPhase(0.45, 0, true).dome > 0.5);
});

test("evening arrives in order: painted gold, then lamps, then the first stars", () => {
  const golden = skyPhase(0.2), rose = skyPhase(0.45), late = skyPhase(0.65);
  assert.ok(golden.dome > 0 && golden.dusk > 0, "the sky is already warming");
  assert.equal(golden.lamps, 0, "no lamps under a gold sky");
  assert.equal(golden.stars, 0);
  assert.ok(rose.lamps > 0.2 && rose.stars === 0, "lamps before stars");
  assert.ok(late.lamps > 0.7 && late.stars > 0);
});

test("the sun swells and reddens as it sinks, then is gone", () => {
  const up = (deg: number) => sunLook(Math.sin((deg * Math.PI) / 180));
  const high = up(30), afternoon = up(8), low = up(1), set = up(-6);
  assert.equal(high.seen, 0);
  assert.equal(set.seen, 0);
  assert.equal(afternoon.seen, 1);
  assert.equal(low.seen, 1);
  assert.ok(low.radius > afternoon.radius * 1.8 && low.ember > 0.8 && afternoon.ember < 0.2);
  // painted above the true sun, so the woods do not hide the whole of its setting, and still going down
  assert.ok(low.height > Math.sin((8 * Math.PI) / 180) && low.height < afternoon.height && set.height < 0.02);
  // the glow lingers a little after the disc has touched the horizon
  assert.ok(up(-4).glow > 0.3);
  assert.equal(sunLook(Math.sin(0.02), 1).seen, 0, "an overcast sky hides it");
});
