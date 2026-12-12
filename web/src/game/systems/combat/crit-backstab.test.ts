import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BACKSTAB_MUL, openingMul } from "./dagger.ts";
import { poiseFor, poiseHit } from "./poise.ts";
import { SNEAK_MUL, hardPoise, isUnaware, openingMulFor } from "./crit-backstab.ts";

test("a crit is a poise hit: a light crit breaks a foe's bar as fast as a heavy would", () => {
  const lights = (kind: string, hard: boolean) => { const p = poiseFor(kind)!; let n = 0; while (!poiseHit(p, { heavy: hard, family: "sword" })) n++; return n + 1; };
  assert.equal(lights("bandit", false), 2, "two plain lights");
  assert.equal(lights("bandit", true), 1, "one crit (a heavy's worth)");
  assert.equal(lights("keep_knight", false), 5);
  assert.equal(lights("keep_knight", true), 3);
  assert.ok(hardPoise(true, false, false));
  assert.ok(!hardPoise(false, false, false), "no crit, no poise bonus");
});

test("a backstab on an unaware foe is a poise hit; on an aware foe it is not", () => {
  assert.ok(hardPoise(false, true, true));
  assert.ok(!hardPoise(false, true, false), "behind an aware foe: only the usual opening");
  assert.ok(!hardPoise(false, false, true), "unaware but struck from the front");
  assert.ok(isUnaware({ state: "idle", aggro: false }));
  assert.ok(!isUnaware({ state: "idle", aggro: true }), "struck or alerted");
  assert.ok(!isUnaware({ state: "chase", aggro: false }));
  assert.ok(!isUnaware({ state: "tell", aggro: false }));
});

test("the dagger's x2.0 backstab (CB-09) is reused, not duplicated or stacked", () => {
  assert.equal(openingMulFor("Backstab", true, true), BACKSTAB_MUL, "dagger unaware: x2.0, not x2.0 x1.5");
  assert.equal(openingMulFor("Backstab", true, false), BACKSTAB_MUL, "dagger on an aware foe keeps x2.0");
  assert.equal(openingMulFor("Backstab", true, true), openingMul("dagger", "Backstab"), "same number as CB-09's own rule");
  assert.equal(openingMulFor("Backstab", false, true), SNEAK_MUL, "other families get the sneak bonus on an unaware foe");
  assert.ok(SNEAK_MUL > 1.25 && SNEAK_MUL < BACKSTAB_MUL, "above an opening, below the dagger's specialty");
});

test("aware foes take exactly the old damage (sustained DPS vs the sword is unchanged)", () => {
  for (const word of ["Opening", "Reeling", "Backstab"]) assert.equal(openingMulFor(word, false, false), 1.25, word);
  assert.equal(openingMulFor("Reeling", false, true), 1.25, "only a backstab is a sneak attack");
  assert.equal(openingMulFor("Opening", true, true), 1.25);
});

test("Game.ts, mobs.ts and flags read it behind veyrmarch.ff.cb14 only", () => {
  const game = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(game.includes('ff("cb14") ? openingMulFor(openWord, !!dgDef, openUnaware) : dgDef ? openingMul(w.family, openWord) : 1.25'), "flag off keeps CB-09's rule");
  assert.ok(game.includes('blowHard = ff("cb14") && hardPoise('));
  assert.ok(game.includes("mainWeapon().family, blowHard)"));
  const mobs = readFileSync(new URL("../../play/mobs.ts", import.meta.url), "utf8");
  assert.ok(mobs.includes("heavy: heavy || hard, family,"));
  assert.ok(readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8").includes('"cb14"'));
});
