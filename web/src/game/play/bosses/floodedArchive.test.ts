import assert from "node:assert/strict";
import test from "node:test";
import { FloodedArchive } from "./floodedArchive.ts";

function prepared() {
  const fight = new FloodedArchive(1, 1);
  fight.move(0, -1, 1.2);
  fight.pickPage(1);
  assert.equal(fight.carried, false);
  fight.align(0);
  assert.equal(fight.started, false);
  fight.align(1);
  fight.pickPage(0);
  assert.equal(fight.carried, false);
  fight.pickPage(1);
  assert.equal(fight.carried, true);
  fight.strike();
  assert.equal(fight.hp, fight.max);
  fight.pin();
  assert.equal(fight.pinned, true);
  return fight;
}

function untilWarning(fight: FloodedArchive) {
  for (let i = 0; i < 300 && !fight.warning; i++) fight.update(1 / 60);
  assert.ok(fight.warning);
  assert.equal(fight.warningLeft, fight.warning.tell);
  return fight.warning;
}

test("only the true page can be pinned; rotating shelves makes the central ink lane safe", () => {
  const fight = prepared();
  for (let i = 0; i < 4; i++) {
    fight.update(0.4);
    fight.strike();
  }
  assert.equal(fight.phase, 2);
  fight.move(0, 1, 0.7);
  fight.rotate();
  assert.equal(fight.walkway, true);
  if (fight.warning) fight.update(fight.warningLeft);
  const ink = untilWarning(fight);
  assert.equal(ink.name, "Rising Ink");
  assert.equal(ink.disks.length, 2);
  const hp = fight.playerHp;
  fight.rotate();
  assert.equal(fight.walkway, true);
  fight.update(ink.tell);
  assert.equal(fight.playerHp, hp);
});

test("final replay freezes three actions, runs each full tell, and exposes the binding", () => {
  const fight = prepared();
  for (let i = 0; i < 8; i++) {
    fight.update(0.4);
    fight.strike();
  }
  assert.equal(fight.phase, 3);
  assert.equal(fight.openBinding, false);
  fight.guardOn();
  fight.guardOff();
  fight.dodge();
  const snapshot = [...fight.history];
  assert.deepEqual(snapshot, ["strike", "guard", "dodge"]);
  for (const action of snapshot) {
    const copied = untilWarning(fight);
    assert.equal(copied.name, `Copied ${action}`);
    fight.move(0, 0, 0);
    fight.move(-1, 0, 0.1);
    fight.update(copied.tell - 0.01);
    assert.equal(fight.warning, copied);
    fight.update(0.01);
    assert.ok(Math.abs(fight.lastWarningElapsed - copied.tell) < 1e-9);
  }
  assert.deepEqual(fight.copied, snapshot);
  assert.equal(fight.openBinding, true);
  fight.move(1, 0, 0.3);
  const hp = fight.hp;
  fight.strike();
  assert.ok(fight.hp < hp);
});
