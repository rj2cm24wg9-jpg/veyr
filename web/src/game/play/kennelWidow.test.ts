import assert from "node:assert/strict";
import { test } from "node:test";
import { QUESTS } from "../data/quests.ts";
import { MOB_SPAWNS } from "../data/world.ts";
import { KENNEL_WIDOW_ATTACKS, isKennelWidow, kennelWidowAttack } from "./kennelWidow.ts";

test("only the middle Royal Kennels hound is the Widow, not the first hound or the Kennelmaster", () => {
  assert.deepEqual(MOB_SPAWNS.filter(([key, kind, , , zone]) => isKennelWidow(kind, key, zone)).map(([key]) => key), ["kn3"]);
  assert.equal(isKennelWidow("kennel_hound", "kn3", "hunt"), false);
});

test("at half health the narrow guardable bite becomes a separately marked, unguardable circle", () => {
  const [bite, sweep] = KENNEL_WIDOW_ATTACKS;
  assert.equal(kennelWidowAttack(43, 85), bite);
  assert.equal(kennelWidowAttack(42.5, 85), sweep);
  assert.equal(kennelWidowAttack(42, 85), sweep);
  assert.equal(bite.shape, 2);
  assert.equal(bite.unblockable, false);
  assert.equal(sweep.shape, 0);
  assert.equal(sweep.unblockable, true);
  assert.ok(sweep.tell > bite.tell);
  assert.notEqual(bite.color, sweep.color);
});

test("the Kennelmaster and Millcross hound kill objectives still count the original kinds", () => {
  for (const [id, kind, n] of [["q_collar", "kennelmaster", 1], ["q_hounds", "hound", 4]] as const) {
    assert.ok(QUESTS.find((q) => q.id === id)?.steps.some((s) => s.k === "kill" && s.kind === kind && s.n === n));
  }
});
