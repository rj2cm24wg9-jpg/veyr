import assert from "node:assert/strict";
import test from "node:test";
import { emptyHomestead, snapPiece, type Homestead } from "./homestead.ts";
import { QUINTAIN, bagAt, quintainTally, restingQuintain, strikeQuintain, swingRoomIssue, turnQuintain, type BagTouch, type Quintain } from "./quintain.ts";

/** Turns the arm until it rests, with somebody standing at `who`. */
function spinOut(q: Quintain, who: { x: number; z: number } | null, guard: "roll" | "block" | null, dt = 1 / 60) {
  const seen: BagTouch[] = [];
  for (let t = 0; t < 60 && q.spin; t += dt) { const r = turnQuintain(q, dt, 0, who, guard); if (r) seen.push(r); }
  assert.equal(q.spin, 0, "it comes to rest");
  return seen;
}
const inReach = { x: 1.3, z: 0 }; // opposite the bag at rest

test("a harder blow turns the arm faster, up to a limit, and a turning arm keeps its way round", () => {
  const soft = restingQuintain(), hard = restingQuintain();
  strikeQuintain(soft, 10, 1);
  strikeQuintain(hard, 60, 1);
  assert.ok(hard.spin > soft.spin);
  for (let i = 0; i < 9; i++) strikeQuintain(hard, 999, -1);
  assert.equal(hard.spin, QUINTAIN.top);
  const back = restingQuintain();
  strikeQuintain(back, 10, -1);
  assert.ok(back.spin < 0);
});

test("the bag comes round to whoever stands still, and to nobody out of its reach", () => {
  const q = restingQuintain();
  strikeQuintain(q, 20, 1);
  assert.equal(spinOut(q, inReach, null)[0], "knock");
  strikeQuintain(q, 20, 1);
  assert.deepEqual(spinOut(q, { x: 3, z: 0 }, null), []);
  strikeQuintain(q, 20, 1);
  assert.deepEqual(spinOut(q, null, null), []);
});

test("clean rolls add up, one for each pass; a block keeps the run and a knock ends it", () => {
  const q = restingQuintain();
  strikeQuintain(q, 80, 1);
  const passes = spinOut(q, inReach, "roll");
  assert.ok(passes.length >= 1 && passes.length <= 3 && passes.every((p) => p === "clean"), String(passes));
  assert.equal(q.run, passes.length);
  strikeQuintain(q, 20, 1);
  assert.equal(spinOut(q, inReach, "block")[0], "block");
  assert.equal(q.run, passes.length);
  strikeQuintain(q, 20, 1);
  spinOut(q, inReach, null);
  assert.equal(q.run, 0);
});

test("a roll that has just carried somebody clear counts, where standing there would not", () => {
  for (const [guard, want] of [["roll", ["clean"]], [null, []]] as const) {
    const q = restingQuintain();
    strikeQuintain(q, 20, 1);
    assert.deepEqual(spinOut(q, { x: 2.4, z: 0 }, guard), want);
  }
  const q = restingQuintain();
  strikeQuintain(q, 20, 1);
  assert.deepEqual(spinOut(q, { x: 3.2, z: 0 }, "roll"), [], "rolling about far away is not practice");
});

test("a blow never brings the bag down on the spot, and a slow frame cannot carry it through somebody", () => {
  const q = restingQuintain();
  strikeQuintain(q, 20, 1);
  assert.equal(turnQuintain(q, 1 / 60, 0, bagAt(q, 0), null), null);
  const slow = restingQuintain();
  strikeQuintain(slow, 90, 1);
  assert.equal(spinOut(slow, inReach, null, 0.25)[0], "knock");
});

test("the arm needs open sky and room, whichever goes up first", () => {
  const plot = (...pieces: Homestead["pieces"]): Homestead => ({ ...emptyHomestead(), pieces });
  const q = snapPiece("quintain", 51, 36, 0), roof = snapPiece("roof", 51, 36, 0), wall = snapPiece("wall", 51, 37, 0);
  const far = snapPiece("wall", 51, 43, 0), floor = snapPiece("floor", 51, 36, 0), fence = snapPiece("fence", 51, 37, 0);
  assert.equal(swingRoomIssue(plot(floor, fence, far), q), null);
  for (const p of [roof, wall]) {
    assert.ok(swingRoomIssue(plot(p), q), p.kind);
    assert.ok(swingRoomIssue(plot(q), p), p.kind);
  }
  assert.ok(swingRoomIssue(plot(q), snapPiece("quintain", 53, 36, 0)));
  assert.equal(swingRoomIssue(plot(roof), wall), null, "other building is not affected");
});

test("the tally says what to do until there is something to tell", () => {
  assert.match(quintainTally(0, 0), /roll as the sandbag/);
  assert.match(quintainTally(1, 30), /30.*1 clean roll\./);
  assert.match(quintainTally(4, 30), /4 clean rolls/);
});
