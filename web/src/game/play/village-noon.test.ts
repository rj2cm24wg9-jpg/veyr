// Hearthfen's midday: work stops, everyone sits or gathers to eat, a word is passed, and work goes on.
//   node --experimental-strip-types --test src/game/play/village-noon.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { CLIPS, FRAMES, bakeCostume } from "../engine/crowd.ts";
import { SUPPER } from "../world/hearthfen-closing.ts";
import { Crowd, CROWD_BUDGET } from "./crowd.ts";
import { HAILS, HEARTHFEN_LIFE } from "./village-life.ts";
import { BACK, NOON, NOON_HAILS, NOON_LINES, NOON_SPREAD, PLACES, REPLY_LINES, SIT_LINES } from "./village-noon.ts";

const free = (x: number, z: number) => ({ x, z }), far = { x: 200, z: 200 }, cam = { x: 0, z: 0 };
const make = (tier: "low" | "medium") => new Crowd(new THREE.Group(), "town", [], tier, "t", () => 0, HEARTHFEN_LIFE);
const from = new THREE.Vector3();
/** the table's solid middle, as somebody 0.38 m wide meets it */
const table = (x: number, z: number) => {
  from.set(x - SUPPER.x, 0, z - SUPPER.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -SUPPER.yaw);
  return Math.abs(from.x) < 1.35 + 0.38 && Math.abs(from.z) < 0.95 + 0.38;
};

test("everyone has a place of their own, and the table's six seats go to Low's six people", () => {
  const all = HEARTHFEN_LIFE.map((j) => PLACES[j.id]);
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.7);
  for (const s of all.slice(0, CROWD_BUDGET.low.people)) {
    assert.ok(table(s.x, s.z) && !table(s.from!.x, s.from!.z), "sat at the table, and stepped in from clear of it");
    const to = Math.atan2(SUPPER.x - s.x, SUPPER.z - s.z);
    assert.ok(Math.cos(to - s.face) > 0.6, "facing across it");
  }
});

for (const tier of ["low", "medium"] as const) test(`a midday on ${tier}: stop, gather, eat, and back to work`, () => {
  const crowd = make(tier), ate = new Set<string>(), talked = new Set<string>(), away = new Set<string>();
  const seats = HEARTHFEN_LIFE.slice(0, CROWD_BUDGET[tier].people).filter((j) => PLACES[j.id].from).length;
  // the table is as solid to them here as it is in the game
  const solid = (x: number, z: number) => (table(x, z) ? { x: x + 1, z } : { x, z });
  for (let h = 11.5; h < 14.4; h += 0.1 / 90) {
    crowd.update(0.1, false, true, () => 0, solid, far, cam, h, []);
    for (const p of crowd.roll()) {
      if (h < NOON) assert.equal(p.day, "out");
      if (p.day === "noon") away.add(p.id);
      if (p.clip === "eat" || p.clip === "sit") {
        (p.clip === "eat" ? ate : talked).add(p.id);
        assert.equal(p.day, "noon", `${p.id} eats only at midday`);
      }
    }
    if (Math.abs(h - 12.9) < 0.05 / 90) for (const p of crowd.roll()) assert.ok(Math.hypot(p.x - PLACES[p.id].x, p.z - PLACES[p.id].z) < 0.35, `${p.id} is at their place`);
  }
  const roll = crowd.roll();
  assert.equal(away.size, roll.length);
  assert.equal(ate.size, seats);
  assert.equal(talked.size, seats);
  for (const p of roll) {
    assert.equal(p.day, "out");
    assert.ok(!["sit", "eat"].includes(p.clip) && !table(p.x, p.z), `${p.id} has got up`);
  }
  assert.ok(roll.some((p) => p.clip === "hoe" || p.clip === "sweep"), "somebody is working again");
  crowd.dispose();
});

test("somebody near hears them greet each other, and is greeted without anyone getting up", () => {
  const crowd = make("low"), said = new Set<string>(), by = { x: SUPPER.x, z: SUPPER.z + 2 };
  for (let h = 11.9; h < 13.1; h += 0.1 / 90) {
    crowd.update(0.1, false, true, () => 0, free, by, cam, h, []);
    crowd.eachSpeech((_id, _x, _y, _z, text) => said.add(text));
    if (h > 12.8) for (const p of crowd.roll()) assert.ok(["sit", "eat"].includes(p.clip), `${p.id} ${p.clip}`);
  }
  for (const lines of [SIT_LINES, REPLY_LINES, NOON_LINES]) assert.ok(lines.some((l) => said.has(l)), lines[0]);
  crowd.dispose();
});

test("coming to the village halfway through finds them sat; a clock put right does not start it over", () => {
  const crowd = make("low");
  const go = (h: number) => { crowd.update(0.1, false, true, () => 0, free, far, cam, h, []); return crowd.roll(); };
  assert.ok(go(12.7).every((p) => ["sit", "eat"].includes(p.clip)));
  assert.ok(go(12.65).every((p) => p.day === "noon"));
  assert.ok(go(BACK + NOON_SPREAD).every((p) => p.day === "out"));
  assert.ok(go(BACK).every((p) => p.day === "out"));
  // away from the village from midday until after dark: home, not still at the table
  const late = make("low");
  late.update(0.1, false, true, () => 0, free, far, cam, 12.7, []);
  late.update(0.1, true, true, () => 0, free, far, cam, 22.5, []);
  assert.ok(late.roll().every((p) => p.day === "in" && !p.show));
  crowd.dispose();
  late.dispose();
});

test("sat down, their feet are on the ground, they are a head lower, and nothing goes through the floor", () => {
  for (const cut of ["tunic", "dress", "cloak"] as const) {
    const b = bakeCostume({ boots: 0x222222, cut, height: 1.75 }), n = b.geometry.getAttribute("position").count, data = b.vat.image.data as Float32Array;
    const ys = (clip: "idle" | "sit" | "eat", f: number) => Array.from({ length: n }, (_, i) => data[((CLIPS.indexOf(clip) * FRAMES + f) * n + i) * 4 + 1]);
    for (const clip of ["sit", "eat"] as const) for (let f = 0; f < FRAMES; f++) {
      const y = ys(clip, f), low = Math.min(...y), top = Math.max(...y);
      assert.ok(low > -0.03 && low < 0.08, `${cut} ${clip} feet at ${low.toFixed(2)}`);
      assert.ok(top < Math.max(...ys("idle", 0)) - 0.3, `${cut} ${clip} head at ${top.toFixed(2)}`);
    }
  }
});

test("everybody named has something to say at midday", () => assert.deepEqual(Object.keys(NOON_HAILS), Object.keys(HAILS)));
