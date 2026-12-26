import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { craftLockFraction, craftLockLabel, craftLockPercent, craftLockProgress } from "./craftLockProgress.ts";

const BAR = "Level 2: 40/100 XP from tasks or fights";

// The locked recipe level bar was aria-hidden, so the gold fill had
// no value. The helper clamps the fill, rounds the percent, and names
// the bar with the same line the eye reads.

test("a level-lock fill clamps to 0..1", () => {
  assert.equal(craftLockFraction(0), 0);
  assert.equal(craftLockFraction(1), 1);
  assert.equal(craftLockFraction(0.4), 0.4);
  assert.equal(craftLockFraction(-0.01), 0);
  assert.equal(craftLockFraction(-1), 0);
  assert.equal(craftLockFraction(1.01), 1);
  assert.equal(craftLockFraction(4), 1);
  assert.equal(craftLockFraction(Number.NaN), 0);
  assert.equal(craftLockFraction(Number.POSITIVE_INFINITY), 0);
  assert.equal(craftLockFraction(Number.NEGATIVE_INFINITY), 0);
});

test("the lock percent is the clamped fill, rounded", () => {
  assert.equal(craftLockPercent(0), 0);
  assert.equal(craftLockPercent(1), 100);
  assert.equal(craftLockPercent(0.4), 40);
  assert.equal(craftLockPercent(0.335), 34);
  assert.equal(craftLockPercent(0.334), 33);
  assert.equal(craftLockPercent(0.995), 100);
  assert.equal(craftLockPercent(0.994), 99);
  assert.equal(craftLockPercent(-0.2), 0);
  assert.equal(craftLockPercent(1.8), 100);
  assert.equal(craftLockPercent(Number.NaN), 0);
});

test("the lock label keeps the bar line and says the percent toward unlock", () => {
  assert.equal(craftLockLabel(BAR, 0.4), `${BAR}, 40% toward unlock`);
  assert.equal(craftLockLabel(BAR, 0), `${BAR}, 0% toward unlock`);
  assert.equal(craftLockLabel(BAR, 1), `${BAR}, 100% toward unlock`);
  assert.equal(craftLockLabel(BAR, 1.4), `${BAR}, 100% toward unlock`);
  assert.equal(craftLockLabel("Locked until level 5. You are level 2", 0.2), "Locked until level 5. You are level 2, 20% toward unlock");
});

test("one lock progress value feeds the fill, the percent, and the name", () => {
  assert.deepEqual(craftLockProgress(0.4, BAR), {
    fraction: 0.4,
    percent: 40,
    label: `${BAR}, 40% toward unlock`,
  });
  assert.deepEqual(craftLockProgress(-0.5, BAR), {
    fraction: 0,
    percent: 0,
    label: `${BAR}, 0% toward unlock`,
  });
  assert.deepEqual(craftLockProgress(2, BAR), {
    fraction: 1,
    percent: 100,
    label: `${BAR}, 100% toward unlock`,
  });
});

test("the locked recipe bar is a progressbar named by the helper", () => {
  const src = readFileSync(new URL("./Crafting.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { craftLockProgress } from "./craftLockProgress.ts";'), "bar does not use the lock progress helper");
  assert.ok(src.includes("const lockBar = lock && lock.part !== null ? craftLockProgress(lock.part, lock.bar) : null;"), "fill is not computed once");
  assert.ok(src.includes('role="progressbar"'), "lock bar is not a progressbar");
  assert.ok(src.includes("aria-valuemin={0}"), "lock bar has no minimum");
  assert.ok(src.includes("aria-valuemax={100}"), "lock bar has no maximum");
  assert.ok(src.includes("aria-valuenow={lockBar.percent}"), "lock bar value is not the rounded percent");
  assert.ok(src.includes("aria-label={lockBar.label}"), "lock bar name is not the helper label");
  assert.ok(src.includes("width: `${lockBar.percent}%`"), "lock bar width is not the rounded percent");
  assert.equal(src.includes("aria-hidden"), false, "lock bar is still hidden from assistive tech");
  assert.ok(src.includes('background: "var(--gold)"'), "lock fill is not antique gold");
});
