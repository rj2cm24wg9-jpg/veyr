import test from "node:test";
import assert from "node:assert/strict";
import {
  PROFILES, approachDist, assessDelay, attackGate, canTransition, chaseIntent, flankSide, meleeReach, pickAttack, pickTarget, profileOf, retreatDecision, retreatTime,
  spacingPush, type StateName,
} from "./mobai.ts";

const STATES: StateName[] = ["idle", "chase", "tell", "active", "recover", "stagger", "flee", "dead", "return"];
const swordAtks = [{ name: "slash", range: 2.3 }, { name: "lunge", range: 3.6, min: 1.6 }];

test("state transitions: the attack cycle is the only way in, and an attack never starts from the wrong state", () => {
  for (const [a, b] of [["idle", "chase"], ["chase", "tell"], ["tell", "active"], ["active", "recover"], ["recover", "chase"], ["stagger", "chase"], ["flee", "chase"], ["return", "idle"]] as const)
    assert.ok(canTransition(a, b), `${a}->${b}`);
  for (const [a, b] of [["idle", "tell"], ["idle", "active"], ["recover", "tell"], ["recover", "active"], ["stagger", "tell"], ["flee", "tell"], ["return", "tell"], ["dead", "tell"], ["dead", "chase"]] as const)
    assert.equal(canTransition(a, b), false, `${a}->${b}`);
  for (const s of STATES) assert.ok(canTransition(s, s));
  for (const s of STATES) if (s !== "dead") assert.ok(canTransition(s, "dead"));
});

test("no attacking in invalid states, without a target, or on cooldown", () => {
  const base = { state: "chase" as StateName, hasTarget: true, cd: 0, busy: 0, keeper: false, maxAttackers: 2, roll: 0.5 };
  assert.deepEqual(attackGate(base), { ok: true, reason: null, retry: 0 });
  for (const s of STATES.filter((x) => x !== "chase")) assert.equal(attackGate({ ...base, state: s }).reason, "state", s);
  assert.equal(attackGate({ ...base, hasTarget: false }).reason, "target");
  assert.equal(attackGate({ ...base, cd: 0.2 }).reason, "cooldown");
});

test("attack opportunities: at most maxAttackers at once, casters are outside the queue, waiters retry soon", () => {
  const g = (busy: number, maxAttackers: number, keeper = false) => attackGate({ state: "chase", hasTarget: true, cd: 0, busy, keeper, maxAttackers, roll: 0 });
  assert.equal(g(1, 2).ok, true); // one other is attacking: this one may join (two total)
  const wait = g(2, 2);
  assert.equal(wait.reason, "turn");
  assert.ok(wait.retry >= 0.35 && wait.retry <= 0.85);
  assert.equal(g(1, 1).reason, "turn"); // a deliberate foe waits for the one already attacking
  assert.equal(g(0, 1).ok, true);
  assert.equal(g(5, 1, true).ok, true);
});

test("approach: foes hold at their weapon's reach, not on top of the target", () => {
  assert.equal(meleeReach(swordAtks), 3.6);
  assert.equal(meleeReach([{ name: "charge", range: 14 }, { name: "buck", range: 2.6 }]), 2.6);
  assert.equal(meleeReach([{ name: "charge", range: 14 }]), 14);
  assert.equal(meleeReach([]), 1);
  assert.ok(Math.abs(approachDist(profileOf("bandit"), swordAtks) - 3.6 * 0.9) < 1e-9);
  assert.ok(approachDist(profileOf("black_guard"), swordAtks) > approachDist(profileOf("goblin"), swordAtks));
  assert.equal(approachDist(profileOf("deer"), []), 1);
  assert.ok(approachDist(profileOf("mouse"), [{ name: "nip", range: 1.3 }]) >= 1);
});

test("attack selection: listed order for plain foes, varied and non-repeating for mix foes", () => {
  assert.equal(pickAttack([], true, "", () => 0), null);
  assert.equal(pickAttack(swordAtks, false, "slash", () => 0.99)!.name, "slash");
  assert.equal(pickAttack(swordAtks, true, "slash", () => 0)!.name, "lunge");
  assert.equal(pickAttack(swordAtks, true, "lunge", () => 0)!.name, "slash");
  assert.equal(pickAttack([swordAtks[0]], true, "slash", () => 0)!.name, "slash"); // nothing else to pick
  const seen = new Set<string>();
  for (let r = 0; r < 1; r += 0.1) seen.add(pickAttack([...swordAtks, { name: "x", range: 2 }], true, "", () => r)!.name);
  assert.equal(seen.size, 3);
  assert.equal(pickAttack(swordAtks, true, "", () => 1)!.name, "lunge"); // roll of exactly 1 stays in range
});

test("movement intent: wait, circle, back off, close in", () => {
  const c = { d: 4, close: 3, cd: 0.5, waitT: 0, strafe: false, circle: false, backoff: false };
  assert.equal(chaseIntent(c), "close");
  assert.equal(chaseIntent({ ...c, d: 2.5 }), "hold");
  assert.equal(chaseIntent({ ...c, strafe: true }), "circle");
  assert.equal(chaseIntent({ ...c, circle: true }), "circle");
  assert.equal(chaseIntent({ ...c, waitT: 1 }), "circle");
  assert.equal(chaseIntent({ ...c, d: 1.5, backoff: true }), "back");
  assert.equal(chaseIntent({ ...c, d: 1.5, backoff: true, cd: 0 }), "hold"); // ready to strike: it stays
  assert.equal(chaseIntent({ ...c, d: 8, circle: true }), "close"); // too far to circle
});

test("retreat: hurt or outnumbered, only where the kind allows, never mid-attack or twice", () => {
  const bandit = profileOf("bandit"), knight = profileOf("keep_knight"), blackwolf = profileOf("blackwolf");
  const c = { state: "chase" as StateName, hpFrac: 1, profile: bandit, foesNear: 1, alliesNear: 0 };
  assert.equal(retreatDecision(c), "none");
  assert.equal(retreatDecision({ ...c, hpFrac: 0.3 }), "retreat");
  assert.equal(retreatDecision({ ...c, hpFrac: 0.3, used: true }), "none");
  for (const s of STATES.filter((x) => x !== "chase")) assert.equal(retreatDecision({ ...c, hpFrac: 0.1, state: s }), "none", s);
  assert.equal(retreatDecision({ ...c, hpFrac: 0.6, foesNear: 3 }), "retreat"); // hurt and outnumbered
  assert.equal(retreatDecision({ ...c, hpFrac: 1, foesNear: 3 }), "none"); // outnumbered but unhurt: stands
  assert.equal(retreatDecision({ ...c, hpFrac: 0.05, profile: knight }), "none");
  assert.equal(retreatDecision({ ...c, hpFrac: 0.05, profile: blackwolf }), "none");
  assert.ok(retreatTime(0) >= 1.3 && retreatTime(1) <= 2.5 && retreatTime(5) <= 2.5);
});

test("profiles produce different decisions, not just different speeds", () => {
  const bandit = profileOf("bandit"), soldier = profileOf("soldier"), goblin = profileOf("goblin"), wolf = profileOf("wolf");
  assert.ok(assessDelay(soldier, 0.5) > assessDelay(bandit, 0.5) && assessDelay(bandit, 0.5) > assessDelay(goblin, 0.5));
  assert.ok(wolf.assess > goblin.assess);
  assert.ok(soldier.maxAttackers < bandit.maxAttackers);
  assert.equal(soldier.circle, false);
  assert.equal(bandit.circle, true);
  assert.equal(soldier.backoff, true);
  assert.equal(bandit.backoff, false);
  assert.ok(bandit.retreatAt > 0 && soldier.retreatAt === 0);
  assert.equal(profileOf("no_such_kind").circle, false);
  const d = { d: 2, close: 3.2, cd: 0.5, waitT: 0, strafe: false };
  assert.notEqual(chaseIntent({ ...d, circle: bandit.circle, backoff: bandit.backoff }), chaseIntent({ ...d, circle: soldier.circle, backoff: soldier.backoff }));
  assert.ok(assessDelay(soldier, 0) >= soldier.assess * 0.6 - 1e-9 && assessDelay(soldier, 1) <= soldier.assess * 1.4 + 1e-9);
  for (const p of Object.values(PROFILES)) assert.ok(p.assess >= 0 && p.assess <= 1 && p.maxAttackers >= 1 && p.standoff > 0 && p.standoff <= 1);
});

test("spacing: foes that stack are pushed apart, distant ones are left alone", () => {
  const self = { x: 0, z: 0 };
  assert.deepEqual(spacingPush(self, [{ x: 10, z: 0, r: 0.5 }], 0.5, 1), { x: 0, z: 0 });
  const p = spacingPush(self, [{ x: 0.5, z: 0, r: 0.5 }], 0.5, 1);
  assert.ok(p.x < 0 && Math.abs(p.z) < 1e-9);
  assert.ok(Math.hypot(spacingPush(self, [{ x: 0.1, z: 0, r: 0.5 }, { x: 0.1, z: 0.1, r: 0.5 }, { x: -0.1, z: 0, r: 0.5 }], 0.5, 1).x, 0) <= 1);
  const same = spacingPush(self, [{ x: 0, z: 0, r: 0.5 }], 0.5, 1); // exactly overlapped: still moves
  assert.ok(Math.hypot(same.x, same.z) > 0);
  assert.deepEqual(spacingPush(self, [], 0.5, 1), { x: 0, z: 0 });
});

test("flanking: circle toward the side with fewer packmates; a tie leaves it to chance", () => {
  const target = { x: 0, z: 0 }, self = { x: 3, z: 0 };
  assert.equal(flankSide(self, target, []), 0);
  // an ally at larger angle (z > 0) sits on the negative-direction side: circle the other way (+1)
  assert.equal(flankSide(self, target, [{ x: 3, z: 1.5 }]), 1);
  assert.equal(flankSide(self, target, [{ x: 3, z: -1.5 }]), -1);
  assert.equal(flankSide(self, target, [{ x: 3, z: -1.5 }, { x: 3, z: 1.5 }]), 0);
  assert.equal(flankSide(self, target, [{ x: -3, z: 0 }]), 0); // an ally on the far side does not matter
});

test("target loss and reacquisition: sticky target, switches only when clearly nearer, none when nobody is left", () => {
  const self = { x: 0, z: 0 };
  const a = { x: 5, z: 0 }, b = { x: 4, z: 0 }, c = { x: 1, z: 0 };
  assert.equal(pickTarget(null, [a, b], self), b);
  assert.equal(pickTarget(a, [a, b], self), a); // b is nearer but not by the margin
  assert.equal(pickTarget(a, [a, c], self), c); // c is clearly nearer
  assert.equal(pickTarget(a, [b], self), b); // a is gone (dead or left the zone): reacquire
  assert.equal(pickTarget(a, [], self), null); // target lost, nobody to take
  assert.equal(pickTarget(a, [a], self), a);
});
