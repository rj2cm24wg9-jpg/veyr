import test from "node:test";
import assert from "node:assert/strict";
import { groundHeights, groundLayer, splatOf } from "./ground.ts";

for (const kind of ["turf", "soil", "rock"] as const) {
  test(`ground layer ${kind}: heights stay in 0..1 and the shade averages mid-grey`, () => {
    const n = 64;
    const h = groundHeights(kind, n);
    for (const v of h) assert.ok(v >= 0 && v <= 1.0001, `height ${v}`);
    const px = groundLayer(kind, n);
    let shade = 0;
    for (let i = 0; i < n * n; i++) shade += px[i * 4];
    shade /= n * n * 255;
    assert.ok(Math.abs(shade - 0.5) < 0.04, `mean shade ${shade}`);
  });
  test(`ground layer ${kind}: is deterministic`, () => {
    assert.deepEqual(groundLayer(kind, 32), groundLayer(kind, 32));
  });
}

test("splat weights: meadow is turf, a road is soil, a cliff is rock, and they sum to one", () => {
  const sum = (w: number[]) => w[0] + w[1] + w[2];
  const meadow = splatOf(0.35, 0.42, 0.24, 0.1);
  assert.ok(meadow[0] > 0.8);
  const road = splatOf(0.48, 0.38, 0.27, 0.05, 1);
  assert.ok(road[1] > 0.9);
  const cliff = splatOf(0.35, 0.42, 0.24, 1.2);
  assert.ok(cliff[2] > 0.9);
  const bank = splatOf(0.35, 0.42, 0.24, 0.1, 0, 1);
  assert.ok(bank[0] < 0.05);
  for (const w of [meadow, road, cliff, bank]) assert.ok(Math.abs(sum(w) - 1) < 1e-6);
});
