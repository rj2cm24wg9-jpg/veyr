// Whoever is expected somewhere goes round you; the rest of the walk is in npcs.test.ts.   node --experimental-strip-types --test src/game/play/npc-movement.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { roundYou } from "./npc-movement.ts";

type Pt = { x: number; z: number };
const walk = (from: Pt, to: Pt, you: Pt) => {
  const at = { ...from }, seen = { near: Infinity, swaps: 0, steps: 0 };
  let was = 0;
  let last: Pt | null = null;
  while (Math.hypot(to.x - at.x, to.z - at.z) > 0.35 && seen.steps < 2000) {
    const d = Math.hypot(to.x - at.x, to.z - at.z), go = roundYou((to.x - at.x) / d, (to.z - at.z) / d, at.x - you.x, at.z - you.z);
    assert.ok(Math.abs(Math.hypot(go.x, go.z) - 1) < 1e-6, "no faster and no slower for it");
    const turn = last ? go.x * last.z - go.z * last.x : 0;
    if (Math.abs(turn) > 0.001) {
      if (turn * was < 0) seen.swaps++;
      was = turn;
    }
    last = go;
    at.x += (go.x * 1.35) / 60;
    at.z += (go.z * 1.35) / 60;
    seen.steps++;
    seen.near = Math.min(seen.near, Math.hypot(at.x - you.x, at.z - you.z));
  }
  return { ...seen, seconds: seen.steps / 60 };
};

test("somebody expected elsewhere walks round you, whether you stand dead in their way or a little to one side", () => {
  for (const off of [0, 0.01, -0.3, 0.6, -0.9]) {
    const w = walk({ x: -6, z: 0 }, { x: 6, z: 0 }, { x: 0, z: off });
    assert.ok(w.near > 0.8, `${off}: ${w.near.toFixed(2)} m, and two people are 0.8 m across`);
    assert.ok(w.seconds < (12 / 1.35) * 1.25, `${off}: ${w.seconds.toFixed(1)} s`);
  }
});
test("in one sweep: out, round and on, with no dithering from side to side", () => {
  for (const off of [0, 0.05, -0.3, 0.6]) assert.ok(walk({ x: -6, z: 0 }, { x: 6, z: 0 }, { x: 0, z: off }).swaps <= 2, `${off}`);
});
test("you are nothing to them once they have passed, or when you stand well clear", () => {
  assert.deepEqual(roundYou(1, 0, 0.5, 0.4), { x: 1, z: 0 });
  assert.deepEqual(roundYou(1, 0, -1.7, 0), { x: 1, z: 0 });
});
