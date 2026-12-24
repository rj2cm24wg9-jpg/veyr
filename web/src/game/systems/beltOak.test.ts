import assert from "node:assert/strict";
import test from "node:test";
import { BOSSES } from "../data/bosses.ts";
import { distToPolyline } from "../engine/noise.ts";
import { PATH_SHRINE } from "../world/layout.ts";
import { DOWN, HOLD, NEAR, OAK, TRUNK, UP, heave, oakSpot, over, roots } from "./beltOak.ts";
import { bramRoad } from "./bramRoad.ts";
import { AWAY, OAKS } from "./groveKept.ts";

const bram = BOSSES.bram, { posts } = bramRoad();
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test("the oak stands by the road, short of his ring, clear of road and lanterns, and is seen from it", () => {
  const forest = (seed: number) => (x: number, z: number) => Math.sin(x * 1.7 + seed) + Math.sin(z * 1.3 - seed) < 1.2;
  for (const open of [() => true, forest(1), forest(2), forest(3)]) {
    const oak = oakSpot(open, posts), off = distToPolyline(oak.x, oak.z, PATH_SHRINE);
    assert.ok(off > TRUNK + 1.5 && off < 6, `${off} from the road`);
    assert.ok(open(oak.x, oak.z));
    assert.ok(far(oak, bram) > bram.r + 3);
    assert.ok(posts.every((p) => far(p, oak) > 2.4));
    assert.ok(off < NEAR, "whoever keeps to the road passes near enough to wake the roots");
    // it looks back down the road: the way it faces has the fork's side of the road in it
    assert.ok(Math.sin(oak.yaw) * (PATH_SHRINE[0][0] - oak.x) + Math.cos(oak.yaw) * (PATH_SHRINE[0][1] - oak.z) > 0);
    assert.ok(far(oak, OAKS) < AWAY - 24, "the grove is not seen to while anyone could see the belt go");
  }
});

test("the roots go up the road from the oak to his stones", () => {
  const oak = oakSpot(() => true, posts), r = roots(oak);
  assert.ok(r.length >= 7 && r.length < 24, String(r.length));
  assert.ok(far(r[0], oak) < 7);
  assert.ok(far(r[r.length - 1], bram) < bram.r + 1.5);
  r.forEach((p, i) => {
    assert.ok(distToPolyline(p.x, p.z, PATH_SHRINE) < 0.7);
    if (i) assert.ok(far(p, bram) < far(r[i - 1], bram) + 0.2, "each nearer him than the last");
  });
});

test("each root breaks the ground in turn, stands, and goes down again", () => {
  assert.equal(heave(0, 0), 0);
  assert.ok(heave(0, 0.1) > heave(1, 0.1));
  assert.equal(heave(3, 3 * 0.14 + UP + HOLD / 2), 1);
  for (let i = 0; i < 12; i++) for (let t = 0; t < 8; t += 0.05) assert.ok(heave(i, t) >= 0 && heave(i, t) <= 1);
  assert.equal(heave(11, over(12)), 0);
  assert.ok(heave(11, over(12) - DOWN / 2) > 0);
});

test("the plate gives his name, and what is said fits a phone", () => {
  assert.match(OAK.lines.stands.join(" "), /Bram/);
  assert.match(OAK.lines.fallen.join(" "), /old stones/);
  for (const l of [...Object.values(OAK.lines).flat(), OAK.stir]) assert.ok(l.length < 110, l);
});
