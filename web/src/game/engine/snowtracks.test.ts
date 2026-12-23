import { test } from "node:test";
import assert from "node:assert/strict";
import { SnowTracks, SPAN } from "./snowtracks.ts";

const snowy = () => {
  const t = new SnowTracks();
  t.follow(0, 0);
  t.age(0.1, 1, false, true, 0);
  return t;
};
const walkEast = (t: SnowTracks, id = "me") => { for (let x = 0; x <= 3; x += 0.1) t.walk(id, x, 0); };
const marks = (t: SnowTracks) => t.data.reduce((a, v) => a + (v > 0 ? 1 : 0), 0);

test("a walker leaves left and right prints, only where snow lies", () => {
  const bare = new SnowTracks();
  walkEast(bare);
  assert.equal(marks(bare), 0, "no snow, no prints");
  const t = snowy();
  walkEast(t);
  assert.ok(t.depth(0.6, -0.13) > 0.8 || t.depth(0.65, -0.13) > 0.8, "first foot to one side");
  assert.ok(t.depth(1.2, 0.13) > 0.8 || t.depth(1.25, 0.13) > 0.8, "next to the other");
  assert.equal(t.depth(1.5, 2), 0);
});

test("standing still and leaping leave nothing", () => {
  const t = snowy();
  for (let i = 0; i < 50; i++) t.walk("me", 1, 1);
  t.walk("me", 9, 1);
  assert.equal(marks(t), 0);
});

test("prints keep in a frost, go faster in a thaw and fastest in rain, and go with the snow", () => {
  const after = (frozen: boolean, rain: number) => {
    const t = snowy();
    walkEast(t);
    for (let i = 0; i < 20; i++) t.age(0.5, 1, false, frozen, rain);
    return t.data.reduce((a, v) => a + v, 0);
  };
  const frost = after(true, 0), thaw = after(false, 0), rain = after(false, 0.7);
  assert.ok(frost > thaw && thaw > rain, `${frost} ${thaw} ${rain}`);
  assert.equal(rain, 0, "ten seconds of rain washes them out");
  const t = snowy();
  walkEast(t);
  t.age(0.1, 0, false, false, 0);
  assert.equal(marks(t), 0, "the snow has gone");
});

test("walking on wipes what wraps round, and keeps what is still near", () => {
  const t = snowy();
  walkEast(t);
  t.follow(8, 0);
  assert.ok(marks(t) > 0);
  t.follow(SPAN / 2 + 8, 0);
  assert.equal(marks(t), 0, "left behind, not repeated a map's width further on");
});
