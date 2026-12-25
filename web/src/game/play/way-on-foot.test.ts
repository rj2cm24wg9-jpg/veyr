// How a named villager gets to somebody they have been called over to: round the houses, and beside whatever stands on the spot.
//   node --experimental-strip-types --test src/game/play/way-on-foot.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { Colliders } from "../world/collide.ts";
import { wayOnFoot } from "./way-on-foot.ts";

const R = 0.38;
type Pt = { x: number; z: number };
const village = (...boxes: [x: number, z: number, w: number, d: number][]) => {
  const col = new Colliders();
  for (const [x, z, w, d] of boxes) col.box(x, z, w, d);
  return (x: number, z: number) => col.resolve(x, z, R);
};
/** on foot, as Npc.update walks: straight at each corner, pushed out of whatever is in the way */
const walk = (from: Pt, way: readonly Pt[], resolve: (x: number, z: number) => Pt, seconds = 34, pace = 0.9) => {
  let at = { ...from }, i = 0;
  for (let t = 0; t < seconds; t += 0.05) {
    const to = way[i], d = Math.hypot(to.x - at.x, to.z - at.z);
    if (d <= (i < way.length - 1 ? 0.5 : 0.35)) { if (++i === way.length) return at; continue; }
    at = resolve(at.x + ((to.x - at.x) / d) * pace * 0.05, at.z + ((to.z - at.z) / d) * pace * 0.05);
  }
  return null;
};

test("Old Penn comes round the house between his hives and the stall, where the straight way leaves him pushing at a wall", () => {
  const hives = { x: 18.2, z: -11.8 }, stall = { x: 4.4, z: -6.8 }, resolve = village([8, -8.4, 4.4, 3.4]);
  assert.equal(walk(hives, [stall], resolve), null, "or this proves nothing");
  assert.ok(walk(hives, wayOnFoot(hives, stall, resolve)!, resolve));
});
test("the straight way is taken when it is free", () => {
  assert.deepEqual(wayOnFoot({ x: 0, z: 0 }, { x: 9, z: 0 }, village([4, 5, 2, 2])), [{ x: 9, z: 0 }]);
});
test("where something stands on the spot they stop beside it", () => {
  const resolve = village([9, 0, 1, 1]), way = wayOnFoot({ x: 0, z: 0 }, { x: 8.8, z: 0 }, resolve)!, end = way.at(-1)!;
  assert.deepEqual(resolve(end.x, end.z), end, "somewhere they can stand");
  assert.ok(Math.hypot(end.x - 8.8, end.z) < 0.8);
  assert.ok(walk({ x: 0, z: 0 }, way, resolve));
});
test("the same far outside the village, where the guards of the Harrenvale road stand", () => {
  const from = { x: 197.5, z: -5 }, to = { x: 197.5, z: 4.4 }, resolve = village([197.5, 0, 6, 1.5]);
  assert.equal(walk(from, [to], resolve), null);
  assert.ok(walk(from, wayOnFoot(from, to, resolve)!, resolve));
});
test("they get away from a place that is a little inside a wall, as somebody's own stop may be", () => {
  const resolve = village([0, 0, 2, 2]), from = { x: 1.2, z: 0 };
  assert.ok(resolve(from.x, from.z).x > 1.3, "or this proves nothing");
  assert.ok(walk(from, wayOnFoot(from, { x: 9, z: 0 }, resolve)!, resolve));
  assert.ok(walk(from, wayOnFoot(from, { x: -9, z: 0 }, resolve)!, resolve), "to the far side of it too");
  assert.equal(wayOnFoot(from, from, resolve)!.length, 1);
});
test("a gap between two houses is found wherever it falls", () => {
  // a wall right across with one gap, three metres wide, at every tenth of a metre
  for (let gap = -4; gap <= 4; gap += 0.1) {
    const resolve = village([-20 + gap - 1.5, 0, 40, 1.5], [20 + gap + 1.5, 0, 40, 1.5]);
    const from = { x: 0, z: -6 }, to = { x: 1, z: 7 }, way = wayOnFoot(from, to, resolve);
    assert.ok(way && walk(from, way, resolve), `gap at ${gap.toFixed(1)}`);
  }
});
test("nobody is sent where there is no way", () => {
  const pen = village([0, 5, 10, 1], [0, -5, 10, 1], [5, 0, 1, 10], [-5, 0, 1, 10]);
  assert.equal(wayOnFoot({ x: 0, z: 0 }, { x: 9, z: 0 }, pen), null);
});
