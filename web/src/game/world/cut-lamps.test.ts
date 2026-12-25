import assert from "node:assert/strict";
import test from "node:test";
import { ENDS, RIDE, SWAP } from "./cut-ride.ts";
import { CUT_LIFT, CUT_RING, CUT_TALLY, CUT_WAY, CUT_WAY_LENGTH } from "../data/caveSketch.ts";
import { CAVE_BY_ID, caveFinds, caveLayout, caveSpawns, caveWays } from "../data/caves.ts";
import { MINE_ENTRANCE } from "../data/mining.ts";
import { distToPolyline } from "../engine/noise.ts";
import { aimScore } from "../perspective.ts";
import { ANSWER, answerAt, cageLight, CUT_BOX, CUT_CHAIN, CUT_LAMPS, CUT_LAST, CUT_PRINTS, CUT_RAIL, CUT_REACH, CUT_TINS, UNDERFOOT, CUT_TOP, chillAt, heardKnocks, hopAt, hushAt, lidAt, noteClear, noteKnocks, noteTins, PULL, sentTins, stoodClear, TRIP, tripAt, whose } from "./cut-lamps.ts";

const def = CAVE_BY_ID.cave_smugglers, C = caveLayout(def);

test("a lamp for each stroke on the tally, in order from the ring to the mouth, the next never far", () => {
  assert.equal(CUT_LAMPS.length, 18);
  assert.ok(CUT_LAMPS[0].out < CUT_RING.r + 3 && CUT_LAMPS.at(-1)!.out > CUT_WAY_LENGTH - 3);
  for (let i = 1; i < 18; i++) {
    const gap = CUT_LAMPS[i].out - CUT_LAMPS[i - 1].out;
    assert.ok(gap > 1.5 && gap < 7.5, `${gap.toFixed(1)} m between lamps ${i - 1} and ${i}`);
  }
});

test("no lamp stands where you walk, in the ring or in front of the board", () => {
  for (const l of CUT_LAMPS) {
    assert.ok(C.inside(l.x, l.z) && !C.water(l.x, l.z));
    for (const w of [...caveWays(def), CUT_WAY as [number, number][]]) assert.ok(distToPolyline(l.x, l.z, w) > 0.42 + 0.3, `in the way at ${l.x}, ${l.z}`);
    assert.ok(Math.hypot(l.x - CUT_LIFT.x, l.z - CUT_LIFT.z) > CUT_RING.r + 0.2);
    assert.ok(Math.hypot(l.x - CUT_TALLY.x, l.z - CUT_TALLY.z) > 0.9);
  }
});

test("the dark closes in on the lantern in the cage, and hides the change of ends", () => {
  let was = Infinity;
  for (let d = 0; d <= 1.001; d += 0.05) {
    const reach = cageLight(d);
    assert.ok(reach > 0 && reach < was, "closer the darker it is");
    was = reach;
  }
  assert.ok(cageLight(1) < 0.03 && cageLight(0.8) > 0.5, "only the lantern as the ride changes ends, the rider too on either side of that");
});

test("one lamp more than there were men, by the way out, and the prints go from the ring past it", () => {
  assert.ok(C.inside(CUT_LAST.x, CUT_LAST.z) && Math.hypot(CUT_LAST.x - CUT_TOP.x, CUT_LAST.z - CUT_TOP.z) > CUT_RING.r + 0.4);
  for (const w of [...caveWays(def), CUT_WAY as [number, number][]]) assert.ok(distToPolyline(CUT_LAST.x, CUT_LAST.z, w) > 0.42 + 0.3);
  const first = CUT_PRINTS[0], end = CUT_PRINTS.at(-1)!;
  assert.ok(Math.hypot(first.x - CUT_LIFT.x, first.z - CUT_LIFT.z) > CUT_RING.r && Math.hypot(first.x - CUT_LIFT.x, first.z - CUT_LIFT.z) < CUT_RING.r + 1.5);
  assert.ok(end.z < CUT_LAST.z - 1, "on past the lamp, to the daylight");
  CUT_PRINTS.forEach((p, i) => {
    assert.ok(C.inside(p.x, p.z) && !C.water(p.x, p.z));
    const q = CUT_PRINTS[i + 1];
    if (!q) return;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    assert.ok(d < 1.6, `${d.toFixed(1)} m between prints ${i} and ${i + 1}`);
    assert.ok(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw) > 0, `print ${i} goes the way of the next`);
  });
});

test("the chain hangs by the pit head, out of everybody's way", () => {
  assert.ok(C.inside(CUT_CHAIN.x, CUT_CHAIN.z) && !C.water(CUT_CHAIN.x, CUT_CHAIN.z));
  for (const w of [...caveWays(def), CUT_WAY as [number, number][]]) assert.ok(distToPolyline(CUT_CHAIN.x, CUT_CHAIN.z, w) > 0.42 + 0.3);
  const d = Math.hypot(CUT_CHAIN.x - CUT_TOP.x, CUT_CHAIN.z - CUT_TOP.z);
  assert.ok(d > CUT_RING.pit + 0.42 + 0.25 && d < 3, "room to walk between, and the cage in front of you");
  for (const l of [...CUT_LAMPS, CUT_LAST]) assert.ok(Math.hypot(l.x - CUT_CHAIN.x, l.z - CUT_CHAIN.z) > 1);
});

test("a tin for each man on the board and one more, apart, all of them on the cage's floor or on each other", () => {
  assert.equal(CUT_TINS.length, CUT_LAMPS.length + 1);
  const last = CUT_TINS.at(-1)!, rest = CUT_TINS.slice(0, -1);
  assert.ok(rest.every((t) => t.size > last.size && Math.hypot(t.x - last.x, t.z - last.z) > 0.25));
  for (const t of CUT_TINS) assert.ok(Math.abs(t.x) < 0.7 && Math.abs(t.z) < 0.6, "inside the bars");
  CUT_TINS.forEach((a, i) => { for (const b of CUT_TINS.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) > 0.2 || Math.abs(a.y - b.y) > 0.15 || Math.abs(a.z - b.z) > 0.2, "none inside another"); });
});

test("sent down empty, the cage goes right out of sight and comes back to where it stood", () => {
  assert.equal(tripAt(0), 0);
  assert.equal(tripAt(TRIP.down + TRIP.below + TRIP.up), 0);
  for (let t = TRIP.down; t <= TRIP.down + TRIP.below; t += 0.1) assert.ok(tripAt(t) > 0.2 + 2.73, "its roof is under the floor while it is loaded");
});

test("the far end answers after the third knock, and is heard at the mouth before the next pull", () => {
  assert.ok(ANSWER > CUT_WAY_LENGTH / PULL.run + 2 * PULL.gap + 0.8, "a hush you can hear between the third and the one more");
  assert.ok(answerAt(ANSWER - 0.01) > CUT_WAY_LENGTH + 20, "nothing on the cable until then");
  assert.equal(answerAt(ANSWER), CUT_WAY_LENGTH);
  assert.ok(answerAt(PULL.answered - 0.5) < 0, "all the way back in time");
  assert.ok(PULL.answered > PULL.every);
});

test("the rail can be stood at, and everywhere else round the cage you are offered the ride", () => {
  // off the lift, and a pace further on whichever way you were heading: never the rail
  const [ox, oz] = [ENDS[0].x + ENDS[0].off[0], ENDS[0].z + ENDS[0].off[1]];
  for (const [dx, dz] of [[0, 0], [-0.4, 0.7], [0.5, 0], [0, -0.5]]) assert.ok(Math.hypot(ox + dx - CUT_RAIL.x, oz + dz - CUT_RAIL.z) > CUT_RAIL.r, `${dx}, ${dz}`);
  let room = 0, all = 0;
  for (let x = CUT_LIFT.x - CUT_REACH; x <= CUT_LIFT.x + CUT_REACH; x += 0.1) for (let z = CUT_LIFT.z - CUT_REACH; z <= CUT_LIFT.z + CUT_REACH; z += 0.1) {
    const d = Math.hypot(x - CUT_LIFT.x, z - CUT_LIFT.z);
    if (!C.inside(x, z) || d > CUT_REACH || d < CUT_RING.pit + 0.42) continue;
    all++;
    if (Math.hypot(x - CUT_RAIL.x, z - CUT_RAIL.z) < CUT_RAIL.r) room++;
  }
  assert.ok(room > 50, `${room} places to stand and knock`);
  assert.ok(room / all < 0.12, `the rail takes ${(room / all * 100).toFixed(0)}% of the way round`);
});

test("struck from beneath, the cage jumps clear, never sinks, and is still again well before the next pull", () => {
  let most = 0;
  for (let t = -1; t < 4; t += 0.02) { assert.ok(hopAt(t) >= 0); most = Math.max(most, hopAt(t)); }
  assert.ok(most > 0.15 && most < 0.4, `${most.toFixed(2)} m`);
  assert.ok(hopAt(1.59) < 0.01 && ANSWER + 1.6 < PULL.answered);
});

test("the knock underfoot lands in the full dark, turns the lantern cold after it, and is done before the ride is", () => {
  assert.equal(hushAt(UNDERFOOT.hit), 1);
  assert.equal(hushAt(UNDERFOOT.over), 0);
  assert.equal(chillAt(-0.01), 0);
  // still cold once the dark has lifted, so it is seen on the rock and not only on the lamp
  assert.ok(chillAt(UNDERFOOT.over - UNDERFOOT.hit) > 0.95);
  assert.equal(chillAt(2.8), 0);
  assert.ok(UNDERFOOT.hit + 2.8 < RIDE - SWAP - 1);
});

test("nobody comes for you at the ring, wherever they have strolled to", () => {
  // play/mobs.ts: how near each notices you, through rock or not, and how far an idle one strolls from its post
  const NOTICE: Record<string, number> = { bandit: 13, deserter: 14, cave_spider: 11, cave_bat: 10 }, STROLL = 4;
  const stands: [number, number][] = [[CUT_LIFT.x + 3.4, CUT_LIFT.z + 0.2], [CUT_TALLY.x + 0.5, CUT_TALLY.z - 0.9]];
  for (let a = 0; a < 6.28; a += 0.1) for (const r of [CUT_RING.pit + 0.42, CUT_RING.r]) {
    const x = CUT_LIFT.x + Math.cos(a) * r, z = CUT_LIFT.z + Math.sin(a) * r;
    if (C.inside(x, z)) stands.push([x, z]);
  }
  for (const f of caveSpawns(def)) {
    if (f.z < 65) continue; // met and beaten in the halls before it
    for (let a = 0; a < 6.28; a += 0.2) for (let r = 0; r <= STROLL; r += 0.5) {
      const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
      if (C.inside(x, z)) for (const [p, q] of stands) assert.ok(Math.hypot(x - p, z - q) > NOTICE[f.kind], `${f.key} at ${x.toFixed(1)}, ${z.toFixed(1)} would come for you at ${p.toFixed(1)}, ${q.toFixed(1)}`);
    }
  }
});

test("the board says east, and the Lanternvein is", () => {
  const dx = MINE_ENTRANCE.x - def.x, dz = MINE_ENTRANCE.z - def.z;
  assert.ok(dx > 0 && Math.abs(dz) < dx * 0.41, "nearer east than south-east");
});

test("getting clear is kept for the character who did it, and storage that fails is no error", () => {
  const store = new Map<string, string>([["veyrmarch.char", "a"]]), g = globalThis as { localStorage?: unknown }, was = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const put = (value: unknown) => Object.defineProperty(globalThis, "localStorage", { value, configurable: true, writable: true });
  try {
    put({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    assert.equal(stoodClear(), false);
    noteClear();
    assert.equal(stoodClear(), true);
    const a = whose();
    assert.equal(heardKnocks(), false, "clear of the ring is not yet a ride");
    noteKnocks();
    assert.ok(heardKnocks() && stoodClear(), "one note does not cost the other");
    assert.equal(sentTins(), false, "nor is a ride the tins");
    noteTins();
    assert.ok(sentTins() && heardKnocks() && stoodClear());
    store.set("veyrmarch.char", "b");
    assert.equal(sentTins(), false);
    assert.equal(stoodClear(), false);
    assert.equal(heardKnocks(), false);
    assert.notEqual(whose(), a);
    put(undefined);
    noteKnocks();
    noteTins();
    assert.equal(heardKnocks() || sentTins(), false);
    noteClear();
    assert.equal(stoodClear(), false);
  } finally { if (was) Object.defineProperty(globalThis, "localStorage", was); else delete g.localStorage; }
});

test("the wage box stands by the small lamp, on open floor and out of everybody's way", () => {
  const def = CAVE_BY_ID.cave_smugglers, L = caveLayout(def), B = CUT_BOX;
  // the game moves a cache off anything within 1.1 m of it, and then it would not be under the lamp
  for (let a = 0; a < 6.28; a += 0.2) assert.ok(L.inside(B.x + Math.cos(a) * 0.75, B.z + Math.sin(a) * 0.75), `rock at ${a.toFixed(1)}`);
  assert.ok(Math.hypot(B.x - CUT_LAST.x, B.z - CUT_LAST.z) < 2.3);
  for (const w of [...caveWays(def), CUT_WAY as [number, number][]]) assert.ok(distToPolyline(B.x, B.z, w) - B.r > 0.42 + 0.2);
  for (const f of caveFinds(def)) if (f.id !== B.id) assert.ok(Math.hypot(f.x - B.x, f.z - B.z) > B.reach + 1.1, "at the box, nothing else asks to be read");
  for (const e of ENDS) assert.ok(Math.hypot(e.x + e.off[0] - B.x, e.z + e.off[1] - B.z) > B.reach, "stepping off is not opening it");
});

test("while it is shut it is the lid you are offered, never what is inside, from any side and wherever you look", () => {
  const { x: bx, z: bz, r, reach } = CUT_BOX, turn = (a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  for (let a = 0; a < 6.28; a += 0.1) for (let d = r + 0.42; d < reach; d += 0.1) {
    const x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d;
    // one slow frame behind, at a run
    for (const [sx, sz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
      const [lx, lz] = lidAt(x + sx, z + sz), ld = Math.hypot(lx - x, lz - z);
      assert.ok(ld <= reach, "the lid is in reach whenever the box is");
      for (let look = 0; look < 6.28; look += 0.2) {
        const score = (tx: number, tz: number) => Math.hypot(tx - x, tz - z) + turn(Math.atan2(tx - x, tz - z) - look) * 0.6;
        if (sx || sz) continue;
        assert.ok(score(lx, lz) < score(bx, bz));
        for (let pitch = -0.6; pitch < 1.2; pitch += 0.1) {
          const own = aimScore(bx - x, bz - z, look, pitch, 1.7, 1.6, 0.78);
          if (Number.isFinite(own)) assert.ok(aimScore(lx - x, lz - z, look, pitch, 1.7, 1.8, 0.78) < own, `first person, ${d.toFixed(1)} m off, looking ${look.toFixed(1)}, ${pitch.toFixed(1)}`);
        }
      }
    }
  }
});
