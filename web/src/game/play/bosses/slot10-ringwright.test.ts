import assert from "node:assert/strict";
import { test } from "node:test";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { RINGWRIGHT, resolveRingwrightAttack, ringwrightPhase, ringwrightWindow, startRingwrightAttack } from "./slot10-ringwright.ts";

test("the #10 proposal keeps HP below Finlay for all supported party sizes", () => {
  for (const fighters of [1, 2, 3, 4]) {
    assert.ok(bossHp({ ...BOSSES.finlay, ...RINGWRIGHT }, fighters) < bossHp(BOSSES.finlay, fighters));
  }
});

test("half health unlocks alternating fan and ring without shortening the tell", () => {
  assert.equal(ringwrightPhase(701, 1400), 1);
  assert.equal(ringwrightPhase(700, 1400), 2);
  const origin = { x: 0, z: 0 };
  assert.equal(startRingwrightAttack(1, "fan", origin, 0, 0).attack, "fan");
  const move = startRingwrightAttack(2, "fan", origin, 0, 0);
  assert.equal(move.attack, "ring");
  assert.equal(move.releaseAt, 1.1);
  assert.equal(startRingwrightAttack(2, "ring", origin, 0, 0).attack, "fan");
});

test("locked fan hits once on release; sidestep and dodge avoid it", () => {
  const move = startRingwrightAttack(1, null, { x: 10, z: 5 }, Math.PI / 2, 5);
  const targets = [
    { id: "hit", x: 13, z: 5 },
    { id: "hit", x: 13, z: 5 },
    { id: "side", x: 11, z: 8 },
    { id: "dodge", x: 13, z: 5, dodging: true },
    { id: "dead", x: 13, z: 5, dead: true },
  ];
  assert.equal(ringwrightWindow(move, 5.5), "tell");
  assert.equal(resolveRingwrightAttack(move, 5.5, targets).hits.size, 0);
  const release = resolveRingwrightAttack(move, move.releaseAt, targets);
  assert.deepEqual([...release.hits], ["hit"]);
  assert.equal(ringwrightWindow(release.move, move.releaseAt), "recovery");
  assert.equal(resolveRingwrightAttack(release.move, 7, targets).hits.size, 0);
  assert.equal(ringwrightWindow(release.move, release.move.readyAt), "ready");
});

test("ring leaves inner and outer safe ground even when an update reaches release late", () => {
  const move = startRingwrightAttack(2, "fan", { x: 0, z: 0 }, 0, 0);
  const release = resolveRingwrightAttack(move, 3, [
    { id: "inside", x: 1, z: 0 },
    { id: "band", x: 0, z: -3 },
    { id: "outside", x: 5, z: 0 },
  ]);
  assert.deepEqual([...release.hits], ["band"]);
  assert.equal(ringwrightWindow(release.move, 3.5), "recovery");
  assert.equal(release.move.readyAt, 3.95);
});
