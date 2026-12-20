import assert from "node:assert/strict";
import test from "node:test";
import { WATCH_LINE, insideWatchLine, watchAttackAllowed, watchPartnerKey } from "./boneGateWatchRules.ts";

const original = ["cleave", "sweep"];
const attacks = [...original, WATCH_LINE.name];
const eligible = (kind: string, key: string, hp: number, partnerHp: number) =>
  attacks.filter((attack) => watchAttackAllowed(watchPartnerKey(kind, key), attack, hp / 380, partnerHp / 380));

test("either Bone Gate sentry reaching half HP puts both on alert", () => {
  assert.equal(watchPartnerKey("undead_knight", "wk1"), "wk2");
  assert.equal(watchPartnerKey("undead_knight", "wk2"), "wk1");
  for (const key of ["wk1", "wk2"]) {
    assert.deepEqual(eligible("undead_knight", key, 191, 191), original);
    for (const [hp, partnerHp] of [[190, 380], [380, 190], [380, 0]]) {
      assert.deepEqual(eligible("undead_knight", key, hp, partnerHp), ["sweep", WATCH_LINE.name]);
    }
  }
});

test("Citadel knights and other kinds never select the watch variant", () => {
  for (const key of ["ck1", "ck2", "ck3", "ck4", ""]) {
    assert.deepEqual(eligible("undead_knight", key, 1, 0), original);
  }
  for (const kind of ["keep_knight", "black_guard", "grave_confessor"]) {
    assert.deepEqual(eligible(kind, "wk1", 1, 0), original);
  }
});

test("the watch strike respects the drawn line's start, end, and both sides", () => {
  assert.equal(insideWatchLine(0, 0), true);
  assert.equal(insideWatchLine(WATCH_LINE.size - 0.01, WATCH_LINE.width - 0.01), true);
  assert.equal(insideWatchLine(-0.01, 0), false);
  assert.equal(insideWatchLine(WATCH_LINE.size, 0), false);
  assert.equal(insideWatchLine(1, WATCH_LINE.width), false);
  assert.equal(insideWatchLine(1, -WATCH_LINE.width), false);
});
