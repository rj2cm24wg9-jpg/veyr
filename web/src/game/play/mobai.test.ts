import test from "node:test";
import assert from "node:assert/strict";
import {
  PROFILES, approachDist, assessDelay, attackGate, canTransition, chaseIntent, flankSide, meleeReach, pickAttack, pickTarget, profileOf, retreatDecision, retreatTime,
  spacingPush, backTurned, cooldownRate, firstStrikeDelay, moraleOnDeath, nightReach, noticeRange, notices, patrolPoint, playerNoise, retreatHeading, VIEW_HALF, type StateName,
  losBudget, LOS_PER_FRAME, lurkDepth, lurkHidden, lurkSnap, readLurkSnap, RISE_T, RISE_TELL, RISE_UP,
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

// ------------------------------------------------------------------ AI-02: personalities
test("AI-02: every kind that fights has its own profile, and the personalities differ in kind, not only in speed", () => {
  for (const k of ["redcap", "warlord", "boar", "drowned", "zombie", "skeleton", "crypt_dead", "croc"]) assert.notEqual(profileOf(k), profileOf("no_such_kind"), k);
  assert.ok(profileOf("croc").ambush > 0 && profileOf("bandit").ambush === 0);
  assert.equal(profileOf("drowned").maxAttackers, 3);
  assert.equal(profileOf("redcap").maxAttackers, 1);
  assert.ok(profileOf("goblin").opportunist > profileOf("soldier").opportunist);
  assert.equal(profileOf("soldier").opportunist, 0, "a deliberate fighter does not rush a turned back");
  for (const p of Object.values(PROFILES)) assert.ok(p.opportunist >= 0 && p.opportunist <= 1 && p.ambush >= 0);
});

test("AI-02: backTurned reads the target's facing; an opportunist's cooldown runs faster only from behind, and never more than 2.5x", () => {
  const facingPlusZ = { x: 0, z: 0, yaw: 0 };
  assert.equal(backTurned(facingPlusZ, { x: 0, z: -3 }), true);
  assert.equal(backTurned(facingPlusZ, { x: 0, z: 3 }), false);
  assert.equal(backTurned(facingPlusZ, { x: 3, z: 0 }), false, "the flank is not the back");
  assert.equal(backTurned(facingPlusZ, { x: 0, z: 0 }), false);
  assert.equal(backTurned({ x: 0, z: 0, yaw: Math.PI }, { x: 0, z: 3 }), true);
  const goblin = profileOf("goblin"), soldier = profileOf("soldier");
  assert.equal(cooldownRate(goblin, false), 1);
  assert.ok(cooldownRate(goblin, true) > 1 && cooldownRate(goblin, true) <= 2.5);
  assert.equal(cooldownRate(soldier, true), 1);
  for (const p of Object.values(PROFILES)) assert.ok(cooldownRate(p, true) <= 2.5);
});

test("AI-02: an ambusher waits until its prey is close and then springs; others notice at range and size it up", () => {
  const croc = profileOf("croc"), bandit = profileOf("bandit");
  assert.equal(noticeRange(croc, 9), 5);
  assert.equal(noticeRange(croc, 3), 3, "never wider than the kind's own aggro");
  assert.equal(noticeRange(bandit, 14), 14);
  assert.ok(firstStrikeDelay(croc, 0.9) < 0.2);
  for (const roll of [0, 0.5, 1]) assert.ok(firstStrikeDelay(bandit, roll) >= 0.4, "everything else still gives a first beat");
});

test("AI-02: a regrouping foe falls back toward its friends, but never through its target; a loner runs straight away", () => {
  const self = { x: 0, z: 0 }, target = { x: 0, z: -3 };
  const straight = retreatHeading(self, target, [{ x: 6, z: 4 }], false);
  assert.ok(Math.abs(straight.x) < 1e-9 && straight.z > 0);
  const bent = retreatHeading(self, target, [{ x: 6, z: 4 }], true);
  assert.ok(bent.x > 0.3 && bent.z > 0, JSON.stringify(bent));
  // friends on the far side of the target: no refuge there
  const through = retreatHeading(self, target, [{ x: 0, z: -8 }], true);
  assert.ok(Math.abs(through.x) < 1e-9 && through.z > 0);
  // already among them: just away
  assert.deepEqual(retreatHeading(self, target, [{ x: 0.5, z: 0.5 }], true), retreatHeading(self, target, [], true));
  // whatever the layout it never heads into the target
  for (let i = 0; i < 50; i++) {
    const a = { x: Math.cos(i) * 7, z: Math.sin(i) * 7 };
    const h = retreatHeading(self, target, [a], true);
    assert.ok(h.x * 0 + h.z * 1 > -0.6 * Math.hypot(h.x, h.z), `heads at the target for ally ${JSON.stringify(a)}`);
  }
});

test("AI-02: followers lose heart when their leader falls near them: goblins rout, the raised dead falter; once, and never mid-blow", () => {
  const base = { d: 6, state: "chase" as const, used: false, roll: 0.5 };
  assert.equal(moraleOnDeath({ ...base, profile: profileOf("goblin"), fallen: "warlord" }).kind, "rout");
  assert.equal(moraleOnDeath({ ...base, profile: profileOf("goblin"), fallen: "redcap" }).kind, "rout");
  assert.equal(moraleOnDeath({ ...base, profile: profileOf("bandit"), fallen: "deserter" }).kind, "rout");
  assert.equal(moraleOnDeath({ ...base, profile: profileOf("skeleton"), fallen: "necromancer" }).kind, "falter");
  assert.equal(moraleOnDeath({ ...base, profile: profileOf("zombie"), fallen: "necromancer" }).kind, "falter");
  assert.equal(moraleOnDeath({ ...base, profile: profileOf("goblin"), fallen: "goblin" }).kind, "none", "an equal falling is no rout");
  assert.equal(moraleOnDeath({ ...base, profile: profileOf("soldier"), fallen: "warlord" }).kind, "none");
  assert.equal(moraleOnDeath({ ...base, d: 20, profile: profileOf("goblin"), fallen: "warlord" }).kind, "none", "too far to see");
  assert.equal(moraleOnDeath({ ...base, used: true, profile: profileOf("goblin"), fallen: "warlord" }).kind, "none");
  for (const st of ["tell", "active", "dead", "return"] as const) assert.equal(moraleOnDeath({ ...base, state: st, profile: profileOf("goblin"), fallen: "warlord" }).kind, "none", st);
  const m = moraleOnDeath({ ...base, profile: profileOf("goblin"), fallen: "warlord" });
  assert.ok(m.kind === "rout" && m.t >= 2.4 && m.t <= 3.8 && canTransition("chase", "flee"));
});

test("AI-03: under an open night sky the dead see further and people less far; weather shortens everyone a little", () => {
  const bandit = profileOf("bandit"), skeleton = profileOf("skeleton"), wolf = profileOf("wolf"), croc = profileOf("croc");
  const day = { dark: 0, foul: 0 }, night = { dark: 1, foul: 0 }, storm = { dark: 0, foul: 1 };
  assert.equal(noticeRange(bandit, 14, day), 14, "a fair day changes nothing");
  assert.equal(noticeRange(bandit, 14), 14, "indoors (no sky) changes nothing");
  assert.ok(noticeRange(bandit, 14, night) < 14 * 0.8);
  assert.ok(noticeRange(skeleton, 14, night) > 14 * 1.2);
  assert.equal(noticeRange(wolf, 14, night), 14, "beasts are unchanged by the dark");
  assert.ok(noticeRange(wolf, 14, storm) < 14 && noticeRange(wolf, 14, storm) >= 14 * 0.8);
  assert.ok(noticeRange(croc, 9, night) <= 5, "an ambusher still waits");
  for (const p of Object.values(PROFILES)) for (const s of [day, night, storm, { dark: 1, foul: 1 }]) {
    const k = nightReach(p, s.dark, s.foul);
    assert.ok(k >= 0.5 && k <= 1.3 + 1e-9, `reach stays within half to 1.3 times (${k})`);
  }
});

test("EN-02: a foe sees ahead within its reach and hears all round by noise; a creeping player can come up behind", () => {
  const reach = 13;
  const ahead = 0, behind = Math.PI, side = VIEW_HALF + 0.05;
  assert.ok(notices(reach, 12, ahead, 0), "seen ahead at almost full reach, even silent");
  assert.ok(!notices(reach, 13.5, ahead, 1), "never beyond its reach");
  assert.ok(!notices(reach, 8, behind, 0.1), "a creeping player behind it, at 8 m, is not heard");
  assert.ok(!notices(reach, 8, side, 0.1), "nor just outside its view cone");
  assert.ok(notices(reach, 3, behind, 0), "too close not to be sensed, from any side");
  assert.ok(notices(reach, 12, behind, 1), "a sprinting or fighting player is heard at full reach");
  assert.ok(notices(reach, 7, behind, 0.5) && !notices(reach, 10, behind, 0.5), "a walking player is heard at a little over half its reach");
  const wall = () => false;
  assert.ok(!notices(reach, 10, ahead, 0.1, wall), "a quiet player behind a wall, ahead of it, is not seen");
  assert.ok(notices(reach, 10, ahead, 1, wall), "a loud one is heard through it");
  assert.ok(notices(reach, 3, ahead, 0, wall), "and anyone right by it is sensed");
  let asked = 0;
  notices(reach, 10, behind, 0.1, () => (asked++, true));
  notices(reach, 3, ahead, 0, () => (asked++, true));
  assert.equal(asked, 0, "line of sight is not asked when it cannot matter");
  // hearing grows with noise and never shrinks below the close ring
  let last = 0;
  for (let n = 0; n <= 1.0001; n += 0.1) {
    let r = 0;
    while (notices(reach, r + 0.05, behind, n)) r += 0.05;
    assert.ok(r >= last - 1e-9 && r >= reach * 0.25 - 0.05, `hearing range at noise ${n.toFixed(1)}: ${r.toFixed(2)}`);
    last = r;
  }
});

test("EN-02: how much noise the player makes: still and creeping are quiet, walking moderate, sprinting, fighting and riding loud", () => {
  const walk = 4.2;
  assert.ok(playerNoise({ speed: 0, walk, sprint: false, riding: false, fighting: false }) <= 0.1);
  assert.ok(playerNoise({ speed: 1.5, walk, sprint: false, riding: false, fighting: false }) < 0.3, "a slow creep");
  const w = playerNoise({ speed: walk, walk, sprint: false, riding: false, fighting: false });
  assert.ok(w >= 0.4 && w <= 0.6, `a walk (${w})`);
  for (const o of [{ sprint: true }, { riding: true }, { fighting: true }]) assert.ok(playerNoise({ speed: walk, walk, sprint: false, riding: false, fighting: false, ...o }) >= 0.9, JSON.stringify(o));
  for (let v = 0; v <= 9; v += 0.5) {
    const n = playerNoise({ speed: v, walk, sprint: false, riding: false, fighting: false });
    assert.ok(n >= 0 && n <= 1);
  }
});

test("EN-02: guards and the restless dead walk a beat about their post; everything else keeps to its old wander", () => {
  for (const k of ["soldier", "black_guard", "keep_knight", "deserter", "skeleton"]) assert.ok(profileOf(k).patrol > 0, k);
  for (const k of ["wolf", "croc", "goblin", "bandit", "zombie", "boar"]) assert.equal(profileOf(k).patrol, 0, k);
  assert.ok(profileOf("skeleton").patrol < profileOf("soldier").patrol, "the dead keep a shorter beat");
  const r = 9;
  const pts = [0, 1, 2, 3, 4, 5].map((i) => patrolPoint(10, -4, r, i, 0.3));
  for (const [x, z] of pts) assert.ok(Math.abs(Math.hypot(x - 10, z + 4) - r) < 1e-9, "every point lies on the beat");
  assert.deepEqual(pts[4], pts[0], "four points, then round again");
  assert.ok(Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) > r, "each leg crosses a fair way of ground");
  assert.notDeepEqual(patrolPoint(10, -4, r, 0, 0.3), patrolPoint(10, -4, r, 0, 1.3), "posts set their beats at different angles");
});

test("EN-02 ambush: crocs and the drowned lurk until 6 m; the rise gives at least a full second of tell", () => {
  assert.equal(profileOf("croc").lurk, 6);
  assert.equal(profileOf("drowned").lurk, 6);
  for (const k of ["bandit", "wolf", "soldier", "skeleton", "goblin"]) assert.equal(profileOf(k).lurk, 0, `${k} never lurks`);
  assert.ok(RISE_TELL >= 1, "the bubbling tell lasts at least 1 s (Gameplay design 13.5)");
  assert.equal(RISE_T, RISE_TELL + RISE_UP);
  const h = 0.7;
  assert.equal(lurkDepth(false, 0, h), 0, "not under: at its footing");
  assert.equal(lurkDepth(true, 0, h), h + 0.15, "under and still: fully sunk");
  // throughout the tell it stays fully under; it comes up only in the last RISE_UP seconds, and steadily
  for (let t = RISE_T; t > RISE_UP; t -= 0.05) assert.equal(lurkDepth(true, t, h), h + 0.15, `still under with ${t.toFixed(2)} s left`);
  let last = Infinity;
  for (let t = RISE_UP; t > 0; t -= 0.05) {
    const y = lurkDepth(true, t, h);
    assert.ok(y <= last && y >= 0, `rising with ${t.toFixed(2)} s left: ${y.toFixed(3)}`);
    last = y;
  }
});

test("EN-02 ambush: a lurker is not drawn while waiting or bubbling, and is drawn from the moment it starts up", () => {
  assert.equal(lurkHidden(false, 0), false, "in the open");
  assert.equal(lurkHidden(true, 0), true, "lying sunk");
  assert.equal(lurkHidden(true, RISE_T), true, "bubbling");
  assert.equal(lurkHidden(true, RISE_UP), false, "coming up");
  assert.equal(lurkHidden(true, 0.01), false, "almost up");
});

test("EN-02 line-of-sight budget: a frame gives LOS_PER_FRAME checks, and the next frame gives them again", () => {
  const b = losBudget();
  let got = 0;
  for (let i = 0; i < LOS_PER_FRAME * 3; i++) if (b.take(1.0)) got++;
  assert.equal(got, LOS_PER_FRAME);
  assert.ok(b.take(1.016), "a new frame refills it");
  const small = losBudget(2);
  assert.deepEqual([small.take(5), small.take(5), small.take(5)], [true, true, false]);
});

test("EN-02 ambush over the network: sunk, rising and up survive the trip, and an older client's foe stands in the open", () => {
  const trip = (under: boolean, rise: number) => readLurkSnap(JSON.parse(JSON.stringify([lurkSnap(under, rise) ?? null]))[0]);
  assert.deepEqual(trip(false, 0), { under: false, rise: 0 });
  assert.deepEqual(trip(true, 0), { under: true, rise: 0 });
  assert.deepEqual(trip(true, RISE_T), { under: true, rise: RISE_T });
  assert.equal(trip(true, 0.001).rise, 0.01, "the last moment of the rise is never read as sunk");
  assert.equal(lurkSnap(false, 0), undefined, "a foe in the open adds nothing to the snapshot");
  for (const odd of [undefined, null, "1", NaN, Infinity, -1]) assert.deepEqual(readLurkSnap(odd), { under: false, rise: 0 }, String(odd));
  assert.equal(readLurkSnap(99).rise, RISE_T, "never longer than a whole rise");
});
