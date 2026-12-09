import assert from "node:assert/strict";
import test from "node:test";
import { mountRefusal, rideSpeed, galloping, STEED_LEVEL, STEED_SPEED, type MountCtx } from "./steed.ts";
import { ZONES } from "./zones.ts";
import { LEVEL_CAP } from "./progression.ts";
import { SPEEDS } from "../content.ts";

const ok: MountCtx = { level: STEED_LEVEL, online: false, zone: "over", inCombat: false, dead: false, busy: false };

test("a steed comes at its level, in the open, out of a fight, in a single-player world", () => {
  assert.equal(mountRefusal(ok), null);
  assert.equal(mountRefusal({ ...ok, level: LEVEL_CAP }), null);
  assert.match(mountRefusal({ ...ok, level: STEED_LEVEL - 1 })!, new RegExp(`level ${STEED_LEVEL}`));
  assert.match(mountRefusal({ ...ok, online: true })!, /single-player only/);
  assert.match(mountRefusal({ ...ok, inCombat: true })!, /fight/);
  // dead or mid-swing: refused quietly
  assert.equal(mountRefusal({ ...ok, dead: true }), "");
  assert.equal(mountRefusal({ ...ok, busy: true }), "");
});

test("every indoor zone refuses a steed and every outdoor one allows it", () => {
  for (const z of Object.values(ZONES)) {
    const r = mountRefusal({ ...ok, zone: z.id });
    if (z.indoor) assert.match(r!, /open sky/, z.id);
    else assert.equal(r, null, z.id);
  }
});

test("riding is faster than running, galloping faster than trotting, and a still stick stands", () => {
  assert.ok(STEED_SPEED.trot > SPEEDS.sprint);
  assert.ok(STEED_SPEED.gallop > STEED_SPEED.trot);
  assert.equal(rideSpeed(0, false), 0);
  assert.equal(rideSpeed(0.05, true), 0);
  assert.equal(rideSpeed(1, true), STEED_SPEED.gallop);
  assert.equal(rideSpeed(1, false), STEED_SPEED.trot);
  assert.ok(rideSpeed(0.4, false) < STEED_SPEED.trot);
  assert.equal(galloping(1, false), true);
  assert.equal(galloping(0.5, true), true);
  assert.equal(galloping(0.5, false), false);
});

test("the main quest never waits on a steed: it unlocks no sooner than the first boss is behind you", () => {
  // Act I is fought at levels 1-4 (see npm run sim); a steed is a reward for reaching the Kingsroad.
  assert.ok(STEED_LEVEL >= 4 && STEED_LEVEL <= ZONES.kingdom.level);
});
