import assert from "node:assert/strict";
import test from "node:test";
import { BOSSES } from "../data/bosses.ts";
import { distToPolyline } from "../engine/noise.ts";
import { CASTLE_DOOR, PATH_MAIN, PATH_SHRINE } from "../world/layout.ts";
import { CATCH, FORK, RISE, bramRoad, calmEnough, greenAt, haloAt, litAt, watching } from "./bramRoad.ts";

const B = BOSSES.bram;

test("the lanterns lead from the castle door to Bram's stones with no gap a player could lose them in", () => {
  const { posts, board } = bramRoad();
  assert.deepEqual(posts, bramRoad().posts, "everyone in a realm sees the same ones");
  assert.ok(posts.length >= 7 && posts.length <= 12, `${posts.length} posts`);
  assert.ok(Math.hypot(posts[0].x - CASTLE_DOOR.x, posts[0].z - CASTLE_DOOR.z) < 14, "the first is in sight of the door");
  for (let i = 1; i < posts.length; i++) assert.ok(Math.hypot(posts[i].x - posts[i - 1].x, posts[i].z - posts[i - 1].z) < 16, `from ${i - 1} to ${i}`);
  const end = posts.at(-1)!, d = Math.hypot(end.x - B.x, end.z - B.z);
  assert.ok(d > B.r + 1.4 && d < B.r + 11, `the last stands ${d.toFixed(1)} m from his middle, outside the fight`);
  assert.ok(Math.hypot(posts[board].x - FORK.x, posts[board].z - FORK.z) < 5, "the board is at the turning");
});

test("they stand beside the road, not in it, and turn their light to it", () => {
  for (const p of bramRoad().posts) {
    const off = Math.min(distToPolyline(p.x, p.z, PATH_MAIN), distToPolyline(p.x, p.z, PATH_SHRINE));
    assert.ok(off > 1.7 && off < 4.5, `${off}`);
    const x = p.x + Math.sin(p.yaw), z = p.z + Math.cos(p.yaw);
    assert.ok(Math.min(distToPolyline(x, z, PATH_MAIN), distToPolyline(x, z, PATH_SHRINE)) < off);
  }
});

test("a tree in the way moves a post, and never puts one inside it", () => {
  const free = bramRoad().posts[1];
  const { posts } = bramRoad((x, z) => Math.hypot(x - free.x, z - free.z) > 0.6);
  assert.ok(posts.every((p) => Math.hypot(p.x - free.x, p.z - free.z) > 0.6));
  assert.equal(posts.length, bramRoad().posts.length);
});

test("the first waits until the player is out of the doorway, but not for ever", () => {
  assert.equal(watching(0, 161, 3), false, "the view from the door is all wall");
  assert.equal(watching(0, 156, 3), true);
  assert.equal(watching(0, 161, 10), true);
  assert.equal(watching(1.5, -22, 0.2), false, "not in the moment of arriving");
  assert.equal(watching(1.5, -22, 2), true, "someone in the village has them lit too");
});

test("they catch one after another, away from the castle, and then all burn", () => {
  const n = bramRoad().posts.length;
  assert.equal(litAt(0, 0), 0);
  assert.equal(litAt(RISE, 0), 1);
  assert.equal(litAt(CATCH, 1), 0);
  for (let i = 0; i < n; i++) assert.equal(litAt(n * CATCH + RISE, i), 1);
});

test("they turn green the other way: from Bram's stones back to the castle", () => {
  const n = bramRoad().posts.length;
  assert.equal(greenAt(RISE, n - 1, n), 1, "his end first");
  assert.equal(greenAt(RISE, 0, n), 0);
  for (let i = 1; i < n; i++) assert.ok(greenAt(2, i, n) >= greenAt(2, i - 1, n));
  for (let i = 0; i < n; i++) assert.equal(greenAt(n * CATCH + RISE, i, n), 1);
});

test("the green waits for a prize on its way, but not for one that never comes", () => {
  assert.equal(calmEnough(0.1, false), false);
  assert.equal(calmEnough(1, false), true);
  assert.equal(calmEnough(3, true), false);
  assert.equal(calmEnough(7, true), true);
});

test("a halo is whole from up the road and gone when the view brushes past it", () => {
  assert.equal(haloAt(12), 1);
  assert.equal(haloAt(2), 0);
  assert.ok(haloAt(4) < 0.5);
});
