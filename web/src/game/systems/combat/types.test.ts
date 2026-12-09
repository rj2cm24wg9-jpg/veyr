import test from "node:test";
import assert from "node:assert/strict";
import { attackFor, attackId, isHitEvent, type HitEvent, type Moveset } from "./types.ts";

const A = (clip: string) => ({ clip, stamina: 10, dmgMul: 1, poise: 10, reach: 1.6 });
const sword: Moveset = { light: [A("light1"), A("light2"), A("light3")], heavy: { ...A("heavy"), dmgMul: 1.6 }, special: "riposte" };

test("attack ids and slots", () => {
  assert.equal(attackId("sword", "light2"), "sword.light2");
  assert.equal(attackId("", "heavy"), "fists.heavy");
  assert.equal(attackFor(sword, "light3")!.clip, "light3");
  assert.equal(attackFor({ ...sword, light: [A("light1")] }, "light3")!.clip, "light1");
  assert.equal(attackFor(sword, "heavy")!.dmgMul, 1.6);
  assert.equal(attackFor(sword, "charged"), undefined);
});

test("HitEvent shape check", () => {
  const e: HitEvent = { attacker: "c1", target: "over:wolf:3", attack: "sword.light1", t: 12.5, at: { x: 1, y: 1.2, z: -3 }, poise: 10, dmg: 14 };
  assert.equal(isHitEvent(e), true);
  for (const bad of [null, "x", { ...e, dmg: -1 }, { ...e, dmg: NaN }, { ...e, at: { x: 1, y: 2 } }, { ...e, attack: "sword.kick" }, { ...e, attacker: "" }, { ...e, t: Infinity }, { ...e, poise: "3" }])
    assert.equal(isHitEvent(bad), false, JSON.stringify(bad));
});
