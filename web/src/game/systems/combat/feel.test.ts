import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { feelFor, FAMILY_HIT_STOP, SHAKE_CAP } from "./feel.ts";
import { HIT_STOP_MAX } from "./impact.ts";
import { swingHit } from "./cues.ts";

const ev = (family: string, slot: "light1" | "heavy" = "light1") =>
  swingHit({ attacker: "p", target: "m", family, slot, t: 1, at: { x: 0, y: 1, z: 0 }, dmg: 10 });

test("hit-stop by family follows §6.5: dagger 40 ms, sword 55, axe and mace 75, greatsword 95", () => {
  const ms = (f: string) => Math.round(feelFor(ev(f)).hitStop * 1000);
  assert.deepEqual([ms("dagger"), ms("sword"), ms("axe"), ms("mace"), ms("greatsword")], [40, 55, 75, 75, 95]);
  assert.ok(ms("spear") > 0 && ms("fists") > 0);
});

test("a crit adds 25 ms; a heavy holds longer than a light; never above the CB-02 cap", () => {
  assert.equal(Math.round((feelFor(ev("sword"), { crit: true }).hitStop - feelFor(ev("sword")).hitStop) * 1000), 25);
  assert.ok(feelFor(ev("sword", "heavy")).hitStop > feelFor(ev("sword")).hitStop);
  for (const f of Object.keys(FAMILY_HIT_STOP)) for (const slot of ["light1", "heavy"] as const) for (const crit of [false, true])
    assert.ok(feelFor(ev(f, slot), { crit }).hitStop <= HIT_STOP_MAX + 1e-12, `${f} ${slot} ${crit}`);
  assert.equal(feelFor(ev("greatsword", "heavy"), { crit: true }).hitStop, HIT_STOP_MAX);
});

test("a sword light matches CB-02's uniform feel (55 ms, shake 0.1) so the flag is a refinement, not a rebalance", () => {
  const f = feelFor(ev("sword"));
  assert.ok(Math.abs(f.hitStop - 0.055) < 1e-9 && Math.abs(f.shake - 0.1) < 1e-9);
  assert.ok(Math.abs(feelFor(ev("sword", "heavy")).shake - 0.22) < 1e-9);
});

test("shake scales with hit-stop, is capped, and a 0% setting gives none", () => {
  assert.ok(feelFor(ev("mace")).shake > feelFor(ev("dagger")).shake);
  assert.ok(feelFor(ev("greatsword", "heavy"), { crit: true }).shake <= SHAKE_CAP);
  assert.equal(feelFor(ev("mace", "heavy"), { shakeScale: 0 }).shake, 0);
  assert.ok(Math.abs(feelFor(ev("sword"), { shakeScale: 0.5 }).shake - 0.05) < 1e-9);
});

test("haptics off gives no pulse; on, heavier weapons pulse longer", () => {
  assert.equal(feelFor(ev("mace"), { haptics: false }).haptic, 0);
  assert.ok(feelFor(ev("greatsword")).haptic > feelFor(ev("dagger")).haptic && feelFor(ev("dagger")).haptic > 0);
});

test("feel takes no damage input and returns none", () => {
  const a = feelFor(swingHit({ attacker: "p", target: "m", family: "sword", slot: "light1", t: 1, at: { x: 0, y: 1, z: 0 }, dmg: 1 }));
  const b = feelFor(swingHit({ attacker: "p", target: "m", family: "sword", slot: "light1", t: 1, at: { x: 0, y: 1, z: 0 }, dmg: 999 }));
  assert.deepEqual(a, b);
});

test("Game.ts applies feel only behind veyrmarch.ff.feel, inside the impact gate, honouring settings", () => {
  const g = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(g.includes('ff("feel")') && g.includes("feelFor(") && g.includes("clampHitStop(fb.hitStop)"));
  assert.ok(g.indexOf("impactGate.take(last)") < g.indexOf("feelFor("), "feel is applied after the gate");
  assert.ok(g.includes("veyrmarch.shake") && g.includes("veyrmarch.haptics") && g.includes("navigator.vibrate"));
  assert.ok(readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8").includes('"feel"'));
});
