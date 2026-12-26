import assert from "node:assert/strict";
import test from "node:test";
import { CUT_LIFT, CUT_RING, CUT_TALLY, CUT_WAY } from "../data/caveSketch.ts";
import { CAVE_BY_ID, caveFinds, caveLayout, caveSeams, caveSpawns, caveWays, ORE_ROCK } from "../data/caves.ts";
import { distToPolyline } from "../engine/noise.ts";
import { CUT_LAMPS, CUT_TOP } from "./cut-lamps.ts";
import { cutRide, ENDS, LENGTH, LENGTHS, lanternAt, RIDE, shaftAt, STEP, SWAP, type Rider } from "./cut-ride.ts";

const def = CAVE_BY_ID.cave_smugglers, L = caveLayout(def), WIDE = 0.42;
const floors = [L.floor(CUT_LIFT.x, CUT_LIFT.z), L.floor(CUT_TOP.x, CUT_TOP.z)] as const;

test("the pit head by the mouth leaves the way in open and stands on nothing", () => {
  for (const w of [...caveWays(def), CUT_WAY as [number, number][]]) assert.ok(distToPolyline(CUT_TOP.x, CUT_TOP.z, w) > CUT_RING.pit + WIDE + 0.2);
  for (let a = 0; a < 6.28; a += 0.2) assert.ok(L.inside(CUT_TOP.x + Math.cos(a) * 1.45, CUT_TOP.z + Math.sin(a) * 1.45));
  assert.ok(L.headroom(CUT_TOP.x, CUT_TOP.z) > 4.9, "the frame is 4.7 m tall");
  for (const s of caveSeams(def)) assert.ok(Math.hypot(s.x - CUT_TOP.x, s.z - CUT_TOP.z) > CUT_RING.pit + ORE_ROCK);
  for (const s of [...caveFinds(def), ...CUT_LAMPS]) assert.ok(Math.hypot(s.x - CUT_TOP.x, s.z - CUT_TOP.z) > CUT_RING.pit + 0.2);
});

test("you step off onto open floor at both ends, clear of the pit, the board and the lamps", () => {
  for (const e of ENDS) {
    const x = e.x + e.off[0], z = e.z + e.off[1];
    assert.ok(L.inside(x, z) && L.inside(x + 0.5, z) && !L.water(x, z));
    assert.ok(Math.hypot(e.off[0], e.off[1]) > CUT_RING.pit + WIDE);
    assert.ok(Math.hypot(x - CUT_TALLY.x, z - CUT_TALLY.z) > 1.3);
    for (const l of CUT_LAMPS) assert.ok(Math.hypot(x - l.x, z - l.z) > 0.7);
  }
});

test("nobody comes for you at the top, wherever they have strolled to", () => {
  const NOTICE: Record<string, number> = { bandit: 13, deserter: 14, cave_spider: 11, cave_bat: 10 };
  for (const f of caveSpawns(def)) assert.ok(Math.hypot(f.x - CUT_TOP.x, f.z - CUT_TOP.z) > NOTICE[f.kind] + 4 + 0.2, f.key);
});

test("up and down again, at any frame rate, whatever you push at, and you are let go on the floor at the other end", () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.1]) {
    const ride = cutRide(floors), p: Rider = { x: CUT_LIFT.x + 1.9, y: floors[0], z: CUT_LIFT.z, vx: 0, vz: 0 };
    for (const to of [1, 0] as const) {
      assert.ok(ride.board(p));
      assert.ok(!ride.board(p), "nobody gets in twice");
      let time = 0, changed = 0, told = "", seen = "";
      while (ride.aboard()) {
        p.x += 5 * dt; p.z -= 5 * dt; // the legs go on walking
        const before = ride.end();
        told = ride.step(p, dt, 0.28);
        seen += told ? told + " " : "";
        if (ride.end() !== before) { changed = time; assert.ok(ride.dark() > 0.5, "the ends change in the dark"); assert.ok(ride.shaft()!.shut); }
        if (ride.aboard()) assert.ok(Math.abs(floors[ride.end()] + ride.under(p.x, p.z, 0.28) - p.y) < 1e-6, "drawn where they stand");
        assert.ok(p.y >= floors[ride.end()] && p.y < floors[ride.end()] + 2.2);
        time += dt;
        assert.ok(time < STEP * 2 + RIDE + 1, "it always ends");
      }
      assert.equal(seen, "start change stop off ");
      assert.equal(ride.end(), to);
      const e = ENDS[to];
      assert.ok(Math.hypot(p.x - e.x - e.off[0], p.z - e.z - e.off[1]) < 0.01 && Math.abs(p.y - floors[to]) < 0.01);
      // server/schema.sql vm_heartbeat takes a place once a walker could have come as far
      const far = Math.hypot(ENDS[0].x - ENDS[1].x, ENDS[0].z - ENDS[1].z);
      assert.ok(far < 9.5 * (time - changed) + 8, `${far.toFixed(0)} m, ${(time - changed).toFixed(1)} s`);
    }
  }
});

test("the lanterns on the wall slide by with the rock and are out of sight whenever it opens or closes", () => {
  let shown = false, last = 0;
  for (let u = 0; u <= RIDE; u += 0.01) {
    const shut = shaftAt(u, u > SWAP ? 1 : 0).shut, h = lanternAt(u);
    if (shut !== shown) assert.ok(h > 6.3 || h < -0.4, `at ${h.toFixed(2)} as it ${shut ? "closes" : "opens"}`);
    if (shown && Math.abs(h - last) > 0.1) assert.ok(last < -0.6 && h > 6.4, "it only jumps from under the floor to over the roof");
    shown = shut; last = h;
  }
});

test("whoever is sent elsewhere on the way is let go of there", () => {
  const ride = cutRide(floors), p: Rider = { x: CUT_LIFT.x, y: 0, z: CUT_LIFT.z };
  ride.board(p);
  ride.step(p, 0.1, 0.28);
  Object.assign(p, { x: 1, z: 2 });
  assert.equal(ride.step(p, 0.1, 0.28), "off");
  assert.deepEqual([p.x, p.z, ride.aboard()], [1, 2, false]);
});

test("the rock never stops short of the roof or the floor while it is all there is to see, and is so at the change", () => {
  assert.ok(shaftAt(SWAP, 0).shut && shaftAt(SWAP, 1).shut && shaftAt(RIDE - SWAP, 0).shut && shaftAt(RIDE - SWAP, 1).shut);
  for (const end of [0, 1] as const) for (let u = 0; u <= RIDE; u += 0.05) {
    const s = shaftAt(u, end);
    if (s.shut) assert.ok(s.foot <= 0 && s.foot + LENGTH * LENGTHS >= 5.4, `${end} ${u}`);
  }
  assert.ok(shaftAt(0, 0).foot >= 5.7 && shaftAt(RIDE, 1).foot + LENGTH * LENGTHS <= 0, "out of sight as you get in and out");
});
