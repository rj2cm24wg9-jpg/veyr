import assert from "node:assert/strict";
import test from "node:test";
import { SEAMS, mineCenter } from "../data/mining.ts";
import { mineInside } from "./mineLayout.ts";
import { DIAL, LANDING, SHAFT, ShaftRun, along, blow, needle, under, type ShaftEvent, type Spot } from "./shift-approach-run.ts";

const DT = 0.05;
const run = (r: ShaftRun, secs: number, open: boolean, at: Spot[]) => {
  const ev: ShaftEvent[] = [];
  for (let t = 0; t < secs; t += DT) ev.push(...r.step(DT, open, at));
  return ev;
};
const mouth = { x: 0, z: 10 }, hall = { x: 6, z: 50 }, by = { x: 0.5, z: 58 }, far = { x: 1, z: 50 }, below = { x: 3, z: 74 };

test("until Bram falls it is held down and dark, however close you come", () => {
  const r = new ShaftRun();
  assert.deepEqual(run(r, 20, false, [by]), []);
  assert.deepEqual([r.st, r.lift, r.lit, r.seal], ["sealed", 0, 0, 1]);
});

test("the way in: lamps ahead of you, three bells, then the fall, and a landing that stays put", () => {
  const r = new ShaftRun();
  assert.deepEqual(run(r, 3, true, [mouth]), []);
  assert.equal(r.st, "up");
  assert.deepEqual(run(r, 3, true, [hall]), ["wake"]);
  assert.ok(r.lit > along(hall.z) && r.lit < 1, "lit past you, not all the way");
  assert.deepEqual(run(r, SHAFT.tell - 0.3, true, [by]), ["bell", "bell", "bell"]);
  assert.equal(r.lift, 1, "nothing has moved while the bells ring");
  assert.deepEqual(run(r, 30, true, [by]), ["land"], "it falls once, not over and over");
  assert.ok(r.landed);
});

test("there is time to step out of the ring at a walk", () => {
  assert.ok(SHAFT.r / (SHAFT.tell + SHAFT.fall) < 1.6, "metres a second needed from its very middle");
});

test("turning back during the bells calls it off, and coming back rings them again", () => {
  const r = new ShaftRun();
  run(r, 1, true, [mouth]);
  assert.deepEqual(run(r, 1.2, true, [by]).filter((e) => e === "bell").length, 2);
  assert.deepEqual(run(r, 10, true, [far]).filter((e) => e !== "wake"), ["slack"]);
  assert.deepEqual([r.st, r.lift], ["up", 1]);
  assert.deepEqual(run(r, 4, true, [by]), ["bell", "bell", "bell", "land"]);
});

test("once everybody has gone, either way, it is hauled up and the lamps go out", () => {
  for (const off of [mouth, below]) {
    const r = new ShaftRun();
    run(r, 1, true, [mouth]);
    run(r, 6, true, [by]);
    assert.deepEqual(run(r, 8, true, [by, off]), [], "not while a friend is still beside it");
    assert.deepEqual(run(r, 8, true, [off]), ["haul"]);
    assert.deepEqual([r.st, r.lift], ["up", 1]);
    assert.equal(r.lit, off === mouth ? 0 : 1);
  }
});

test("Bram falls while a friend is down here: the roots let go and it is hauled up", () => {
  const r = new ShaftRun();
  run(r, 2, false, [far]);
  const ev = run(r, 8, true, [far]);
  assert.deepEqual(ev.filter((e) => e !== "wake"), ["haul"]);
  assert.deepEqual([r.st, r.seal], ["up", 0]);
});

test("a reload finds it as Bram left it, and a fresh visit starts from the top", () => {
  const saved = new ShaftRun();
  saved.step(DT, true, [mouth]);
  assert.deepEqual([saved.st, saved.seal, saved.lift], ["up", 0, 1]);
  run(saved, 6, true, [by]);
  saved.leave();
  saved.step(DT, true, [mouth]);
  assert.deepEqual([saved.st, saved.lift, saved.lit], ["up", 1, 0]);
  saved.leave();
  assert.deepEqual(run(saved, 6, true, [by]), ["wake"], "loaded beside it, or a friend is: it is down already and falls on nobody");
  assert.equal(saved.st, "down");
  saved.leave();
  saved.step(DT, false, [mouth]);
  assert.deepEqual([saved.st, saved.seal], ["sealed", 1], "another world, where he still stands");
});

test("the blow is a warning: it never kills", () => {
  assert.deepEqual([100, 11, 10, 1, 0.4, 0].map(blow), [10, 10, 9, 0, 0, 0]);
  assert.ok(under({ x: LANDING.x + 2.4, z: LANDING.z }) && !under({ x: LANDING.x + 2.6, z: LANDING.z }));
});

test("the cage on the floor leaves the mine open and covers no ore", () => {
  assert.ok(mineInside(LANDING.x, LANDING.z));
  for (const s of SEAMS) if (s.zone === "mine") assert.ok(Math.hypot(s.x - LANDING.x, s.z - LANDING.z) > SHAFT.r, s.id);
  for (let z = LANDING.z - 3; z <= LANDING.z + 3; z += 0.25) {
    let free = 0, best = 0;
    for (let x = -14; x < 6; x += 0.1) {
      const ok = mineInside(x, z) && Math.hypot(x - LANDING.x, z - LANDING.z) > 1.1 + 0.4 && !SEAMS.some((s) => s.zone === "mine" && Math.hypot(s.x - x, s.z - z) < 1.3);
      free = ok ? free + 0.1 : 0;
      best = Math.max(best, free);
    }
    assert.ok(best > 1.4, `a way past at z ${z}: ${best.toFixed(1)} m of the middle ${mineCenter(z).toFixed(1)}`);
  }
});

test("the dial at the mouth stands clear of the rails and the ore, and its needle has two plain ends", () => {
  assert.ok(mineInside(DIAL.x + 1.6, DIAL.z) && mineInside(DIAL.x, DIAL.z + 1.6));
  assert.ok(DIAL.x - DIAL.r - (mineCenter(DIAL.z) - 1 + 0.8) > 1.6, "room to walk beside the rails");
  for (const s of SEAMS) if (s.zone === "mine") assert.ok(Math.hypot(s.x - DIAL.x, s.z - DIAL.z) > 1.6, s.id);
  assert.ok(needle(0) < -1.5 && needle(1) > 1.5 && needle(0.5) === 0);
});
