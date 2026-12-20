import assert from "node:assert/strict";
import test from "node:test";
import {
  echoWarning, inkWarning, keeperMaxHp, keeperPhase, keeperRecovery, pageWarning, rememberAction,
  warningHits, type ArchiveAction,
} from "./floodedArchiveRules.ts";

test("Keeper tuning stays between the current neighbouring drafts for each party size", () => {
  for (const n of [1, 2, 3, 4]) {
    assert.ok(keeperMaxHp(n) > Math.round(1300 * (1 + 0.6 * (n - 1))));
    assert.ok(keeperMaxHp(n) < Math.round(1380 * (1 + 0.63 * (n - 1))));
  }
  assert.equal(keeperMaxHp(10), keeperMaxHp(4));
  assert.equal(keeperMaxHp(0), keeperMaxHp(1));
  assert.deepEqual([66, 65, 36, 35].map(hp => keeperPhase(hp, 100)), [1, 2, 2, 3]);
  assert.ok(keeperRecovery(15, 100) < keeperRecovery(16, 100));
});

test("Quill Cut warns forward from the cast origin and matches the damage edge", () => {
  const origin = { x: 7, z: -3 };
  const target = { x: 12, z: -3 };
  const warning = pageWarning(origin, target);
  target.x = 0;
  assert.deepEqual(warning.disks.map(d => d.x), [9.5, 11.5]);
  assert.equal(warningHits(warning, { x: 11.5, z: -4.4 }), true);
  assert.equal(warningHits(warning, { x: 11.5, z: -4.401 }), false);
  assert.equal(warningHits(warning, { x: 4.5, z: -3 }), false);
});

test("every ink and replay footprint uses its rendered disks for damage", () => {
  const target = { x: 0, z: 4 };
  const origin = { x: 0, z: 0 };
  const warnings = [inkWarning(false), inkWarning(true), ...(["strike", "guard", "dodge", "move"] as const)
    .map(action => echoWarning(action, origin, target))];
  for (const warning of warnings) {
    for (const { x, z, radius } of warning.disks) {
      assert.ok(warningHits(warning, { x, z }));
      assert.ok(warningHits(warning, { x: x + radius - 0.001, z }));
      assert.equal(warningHits(warning, { x: x + radius + 0.001, z }), false);
    }
  }
  assert.equal(warningHits(inkWarning(false), origin), true);
  assert.equal(warningHits(inkWarning(true), origin), false);
});

test("the replay retains the final three actions in order without mutating an earlier snapshot", () => {
  const history = ["strike", "guard", "move"] as const;
  const more: ArchiveAction[] = rememberAction(history, "dodge");
  assert.deepEqual(more, ["guard", "move", "dodge"]);
  assert.deepEqual(history, ["strike", "guard", "move"]);
});
