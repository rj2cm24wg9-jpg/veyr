import assert from "node:assert/strict";
import { test } from "node:test";
import { ZONES } from "../data/zones.ts";
import { mineFloor, mineInside, mineWater } from "./mineLayout.ts";
import { soloRouteMove, type MovePlayerTarget } from "./solo-route.ts";
import { beyondSealedGate } from "./w05.ts";
import { haulageInteractions, W12_ROUTE } from "./w12-transport.ts";

test("both haulage endpoints are dry, walkable mine landings with a drop between them", () => {
  const heights = [W12_ROUTE.upper, W12_ROUTE.lower].map(({ x, z }) => {
    const localX = x - ZONES.mine.ox;
    assert.ok(mineInside(localX, z));
    assert.equal(mineWater(localX, z), 0);
    return mineFloor(localX, z);
  });
  assert.ok(heights[0] > heights[1]);
});

test("haulage delegates both directions to the solo hook without bypassing a closed seal", async () => {
  const moves: MovePlayerTarget[] = [];
  const messages: string[] = [];
  let solo = false;
  let upper = 3;
  const [descend, climb] = haulageInteractions(soloRouteMove({
    session: () => ({ solo, zone: "mine", ready: true }),
    blocked: ({ z }) => beyondSealedGate(z, { upper, deep: 3 }),
    move: async (at) => { moves.push(at); return true; },
  }), (message) => messages.push(message));
  await descend.act();
  assert.match(messages.pop()!, /Single Player/);
  solo = true;
  await descend.act();
  assert.match(messages.pop()!, /landing is blocked/);
  assert.deepEqual(moves, []);
  upper = 0;
  await descend.act();
  await climb.act();
  assert.deepEqual(moves, [W12_ROUTE.lower, W12_ROUTE.upper]);
  assert.deepEqual(messages, []);
});
