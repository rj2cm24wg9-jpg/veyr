import assert from "node:assert/strict";
import test from "node:test";
import { BOSSES } from "../data/bosses.ts";
import { distToPolyline } from "../engine/noise.ts";
import { GATE, IRON, PATH_EAST, RIVER_X, VOSS } from "../world/layout.ts";
import { FORK } from "./bramRoad.ts";
import { STONE, STONE_R, arrived, backKingdom, backOver, readSent, stoneSpot, trail } from "./beltStone.ts";
import { atGate } from "./gateSong.ts";
import { nextOn, overLeg } from "./onward.ts";

const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test("the waystone stands by the road short of the gate, clear of both, and faces whoever comes", () => {
  const forest = (seed: number) => (x: number, z: number) => Math.sin(x * 1.7 + seed) + Math.sin(z * 1.3 - seed) < 1.2;
  for (const open of [() => true, forest(1), forest(2), forest(3)]) {
    const s = stoneSpot(open), off = distToPolyline(s.x, s.z, PATH_EAST);
    assert.ok(off > STONE_R + 2.5 && off < 7, `${off} from the road`);
    assert.ok(open(s.x, s.z));
    assert.ok(atGate(s.x, s.z), "where the gate's notes are heard");
    assert.ok(far(s, { x: GATE.x - 3, z: 0 }) > 4.5 + 2, "it does not take the gate's own prompt");
    assert.ok(s.x > RIVER_X + 6 && far(s, IRON) > 5);
    assert.ok(overLeg().posts.every((p) => far(p, s) > 3));
    assert.ok(Math.sin(s.yaw) < 0 && Math.sin(s.yaw) * -7 + Math.cos(s.yaw) * -s.z > 0);
  }
});

test("the sparks run back along the road toward the bridge", () => {
  const t = trail(stoneSpot());
  assert.ok(t.length >= 6, String(t.length));
  t.forEach((p, i) => { assert.ok(distToPolyline(p.x, p.z, PATH_EAST) < 0.5); if (i) assert.ok(p.x < t[i - 1].x); });
});

test("the objective leads from anywhere on the way back to his stones, each step nearer the end", () => {
  const over = backOver(), end = over[over.length - 1];
  assert.ok(far(over[0], VOSS) < 1 && over.some((p) => p === FORK) && far(end, BOSSES.bram) < 24);
  // walked step by step from the hall, it arrives
  let at: { x: number; z: number } = { ...over[0] }, steps = 0;
  while (!arrived(at.x, at.z) && steps++ < 4000) {
    const to = nextOn(over, at.x, at.z), d = far(to, at);
    assert.ok(d > 0.01, "it never stops short");
    at = { x: at.x + ((to.x - at.x) / d) * Math.min(1, d), z: at.z + ((to.z - at.z) / d) * Math.min(1, d) };
  }
  assert.ok(arrived(at.x, at.z), JSON.stringify(at));
  const kingdom = backKingdom();
  assert.ok(kingdom[0].x > -5 && kingdom[kingdom.length - 1].x === -205);
  kingdom.forEach((p, i) => { if (i) assert.ok(p.x < kingdom[i - 1].x + 0.01); });
});

test("what is kept is read back or let go, and what is said fits a phone", () => {
  assert.deepEqual(["back", "there", "x", null].map(readSent), ["back", "there", null, null]);
  assert.match(STONE.stands.join(" "), /Bram.*forest/s);
  for (const l of [...STONE.dark, ...STONE.stands, ...STONE.fallen]) assert.ok(l.length < 110, `${l.length} ${l}`);
});
