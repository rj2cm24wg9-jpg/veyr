import test from "node:test";
import assert from "node:assert/strict";
import { TECH } from "../data/disciplines.ts";
import { createTechniques } from "./techniques.ts";

test("with nothing in focus, nothing changes", () => {
  const t = createTechniques();
  assert.equal(t.kill(1), false);
  assert.equal(t.rush(1), false);
  assert.equal(t.arcMul("light3"), 1);
  assert.equal(t.reachAdd("light3"), 0);
  assert.equal(t.shockRadius(), 0);
  assert.deepEqual(t.lastStand(1, 10, 99), { dmg: 99, saved: false });
  assert.equal(t.cast(1), false);
  assert.equal(t.kindled(1), false);
  assert.deepEqual(t.dodge(1), { cinder: false, slip: false, nock: false });
  assert.equal(t.speedMul(1), 1);
  assert.equal(t.glintRange(), 0);
  assert.equal(t.drawReach("heavy"), 0);
  assert.equal(t.drawMul("heavy"), 1);
  assert.equal(t.nocked(1), false);
});

test("Bloodrush: a kill primes one certain critical, for a few seconds, and landing it spends it", () => {
  const t = createTechniques();
  t.setFocus(["bloodrush"]);
  assert.equal(t.rush(0), false, "not before a kill");
  assert.equal(t.kill(10), true);
  assert.equal(t.rush(10 + TECH.rushWindow), true);
  assert.equal(t.rush(10 + TECH.rushWindow + 0.01), false, "the window closes");
  t.kill(20);
  t.spendRush();
  assert.equal(t.rush(20.1), false, "one blow only");
});

test("Reaping Arc widens and lengthens only the third light blow", () => {
  const t = createTechniques();
  t.setFocus(["reaping"]);
  assert.equal(t.arcMul("light3"), TECH.reapArc);
  assert.equal(t.reachAdd("light3"), TECH.reapReach);
  for (const slot of ["light1", "light2", "heavy"]) {
    assert.equal(t.arcMul(slot), 1, slot);
    assert.equal(t.reachAdd(slot), 0, slot);
  }
});

test("Last Stand saves a killing blow once, then waits out its cooldown", () => {
  const t = createTechniques();
  t.setFocus(["laststand"]);
  assert.deepEqual(t.lastStand(100, 40, 39), { dmg: 39, saved: false }, "a blow that does not kill is untouched");
  assert.deepEqual(t.lastStand(100, 40, 55), { dmg: 39, saved: true }, "left on one health");
  assert.equal(t.standWait(100), TECH.standCooldown);
  assert.deepEqual(t.lastStand(100 + TECH.standCooldown - 1, 30, 30), { dmg: 30, saved: false }, "not twice inside the cooldown");
  assert.deepEqual(t.lastStand(100 + TECH.standCooldown, 30, 30), { dmg: 29, saved: true });
  assert.deepEqual(t.lastStand(9999, 1, 5), { dmg: 5, saved: false }, "on one health there is nothing left to save");
});

test("Last Stand's cooldown survives death and a change of focus cannot reset it", () => {
  const t = createTechniques();
  t.setFocus(["laststand"]);
  t.lastStand(50, 10, 10);
  t.reset();
  assert.ok(t.standWait(60) > 0);
  t.setFocus([]);
  t.setFocus(["laststand"]);
  assert.deepEqual(t.lastStand(60, 10, 10), { dmg: 10, saved: false });
});

test("Kindled Blade: a cast kindles the weapon for a while; the blow that lands spends it", () => {
  const t = createTechniques();
  t.setFocus(["kindled"]);
  assert.equal(t.kindled(0), false);
  assert.equal(t.cast(5), true);
  assert.equal(t.kindled(5 + TECH.kindleWindow), true);
  assert.equal(t.kindled(5 + TECH.kindleWindow + 0.01), false);
  t.cast(20);
  t.spendKindled();
  assert.equal(t.kindled(20.5), false);
});

test("a clean roll feeds Slipstream and Cinder Step independently", () => {
  const t = createTechniques();
  t.setFocus(["slipstream"]);
  assert.deepEqual(t.dodge(3), { cinder: false, slip: true, nock: false });
  assert.equal(t.speedMul(3 + TECH.slipWindow), TECH.slipSpeed);
  assert.equal(t.speedMul(3 + TECH.slipWindow + 0.01), 1);
  t.setFocus(["cinderstep"]);
  assert.deepEqual(t.dodge(9), { cinder: true, slip: false, nock: false });
  assert.equal(t.speedMul(9.1), 1);
  t.setFocus(["cinderstep", "slipstream"]);
  assert.deepEqual(t.dodge(12), { cinder: true, slip: true, nock: false });
});

test("taking a Technique out of focus drops what it had primed; death drops it too", () => {
  const t = createTechniques();
  t.setFocus(["bloodrush", "kindled", "slipstream"]);
  t.kill(1);
  t.cast(1);
  t.dodge(1);
  t.setFocus(["kindled"]);
  t.setFocus(["bloodrush", "kindled", "slipstream"]);
  assert.equal(t.rush(1.5), false);
  assert.equal(t.speedMul(1.5), 1);
  assert.equal(t.kindled(1.5), true, "what stayed in focus kept its state");
  t.reset();
  assert.equal(t.kindled(1.5), false);
});

test("Shockguard and Seeker's Eye report their reach", () => {
  const t = createTechniques();
  t.setFocus(["shockguard", "glint"]);
  assert.equal(t.shockRadius(), TECH.shockRadius);
  assert.equal(t.glintRange(), TECH.glintRange);
});

test("Steady Draw: only a full draw carries further and lands harder", () => {
  const t = createTechniques();
  t.setFocus(["steadydraw"]);
  assert.equal(t.drawReach("heavy"), TECH.drawReach);
  assert.equal(t.drawMul("heavy"), TECH.drawDmg);
  for (const quick of ["light1", "light2", "light3"]) {
    assert.equal(t.drawReach(quick), 0, quick);
    assert.equal(t.drawMul(quick), 1, quick);
  }
  t.setFocus([]);
  assert.equal(t.drawMul("heavy"), 1, "out of focus, the draw is as the bow looses it");
});

test("Quick Nock: a clean roll readies one arrow for a few seconds, and loosing it spends it", () => {
  const t = createTechniques();
  t.setFocus(["quicknock"]);
  assert.equal(t.nocked(0), false, "not before a roll");
  assert.equal(t.dodge(10).nock, true);
  assert.equal(t.nocked(10 + TECH.nockWindow), true);
  assert.equal(t.nocked(10 + TECH.nockWindow + 0.01), false, "the window closes");
  t.dodge(20);
  t.spendNock();
  assert.equal(t.nocked(20.1), false, "one arrow only");
  t.dodge(30);
  t.setFocus(["slipstream"]);
  assert.equal(t.nocked(30.1), false, "taken out of focus, it forgets the readied arrow");
  t.setFocus(["quicknock"]);
  t.dodge(40);
  t.reset();
  assert.equal(t.nocked(40.1), false, "a new life starts with nothing readied");
});

test("a roll feeds Slipstream, Cinder Step and Quick Nock together when all are in focus", () => {
  const t = createTechniques();
  t.setFocus(["slipstream", "cinderstep", "quicknock"]);
  assert.deepEqual(t.dodge(5), { cinder: true, slip: true, nock: true });
});
