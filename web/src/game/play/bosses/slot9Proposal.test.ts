import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { ITEMS } from "../../data/items.ts";
import { PORTALS, toWorld } from "../../data/zones.ts";
import { planSlot9Tell, resolveSlot9Tell, slot9DefeatNotice } from "./slot9Encounter.ts";
import { SLOT9_ATTACKS, SLOT9_DROP, SLOT9_ENRAGE, SLOT9_MODEL, SLOT9_PARRY, SLOT9_PROPOSAL, slot9Clip, slot9HpBand, slot9MaxHp } from "./slot9Proposal.ts";

const caster = { x: 0, z: 0 };
const target = { x: 0, z: 3 };
const guard = { iframe: false, holding: true, facing: true, age: 0 };
const plan = (hp: number, step = 0, time = 0) => planSlot9Tell(hp, 100, time, null, step, caster, target)!;

test("HP is between Istren's proposal and Finlay at every party size", () => {
  assert.deepEqual([1, 2, 3, 4].map(slot9MaxHp), [1380, 2249, 3119, 3988]);
  for (const n of [1, 2, 3, 4]) assert.ok(slot9MaxHp(n) < bossHp(BOSSES.finlay, n));
  assert.equal(slot9HpBand(undefined, BOSSES.finlay), "pending-slot8");
  assert.equal(slot9HpBand({ hp: 1250, scale: 0.9 }, BOSSES.finlay), "outside-band");
  // Lane B1's Slot #8 design proposal (ef1ed4e), not an approved or shipped encounter.
  assert.equal(slot9HpBand({ hp: 1300, scale: 0.62 }, BOSSES.finlay), "in-band");
  assert.equal(slot9MaxHp(0), slot9MaxHp(1));
  assert.equal(slot9MaxHp(200), slot9MaxHp(4));
  assert.equal(slot9MaxHp(NaN), slot9MaxHp(1));
});

test("the proposed hits have more pressure than Istren's planned equivalents without reaching Finlay's heavy-hit ceiling", () => {
  const istren = [[24, 0.90 + 1.05], [26, 1.10 + 1.15], [28, 1.65 + 1.30]] as const;
  const tells = [plan(100), plan(100, 1), plan(70)];
  for (const [i, tell] of tells.entries()) {
    assert.ok(tell.damage > istren[i][0]);
    assert.ok(tell.duration + tell.recovery < istren[i][1]);
  }
  assert.ok(plan(17).damage < Math.round(30 * 1.25));
});

test("phase thresholds, locked tells, and faster recovery communicate the escalation", () => {
  assert.deepEqual([100, 71, 70, 36, 35].map(hp => plan(hp).phase), [1, 1, 2, 2, 3]);
  assert.deepEqual([0, 1, 2, 3].map(i => plan(35, i).attack), ["ring", "thrust", "ring", "sweep"]);
  assert.ok(plan(100).recovery > plan(70).recovery && plan(70).recovery > plan(35).recovery);
  const moved = { ...target };
  const ring = planSlot9Tell(50, 100, 0, plan(95), 7, caster, moved)!;
  moved.z += 20;
  assert.equal(ring.attack, "ring");
  assert.equal(ring.origin.z, 3);
  assert.deepEqual(ring.callouts, ["Cinders in the Wake"]);
  assert.equal(plan(100, NaN).attack, "sweep");
  assert.equal(planSlot9Tell(0, 100, 0, null, 0, caster, target), null);
  assert.equal(planSlot9Tell(1, 0, 0, null, 0, caster, target), null);
});

test("enrage latches by timer or HP, preserves warnings, and leaves recovery after every strike", () => {
  assert.equal(plan(18, 0, SLOT9_ENRAGE.after - 0.01).enraged, false);
  const desperate = plan(17);
  const timed = plan(100, 0, SLOT9_ENRAGE.after);
  assert.equal(timed.enraged, true);
  assert.equal(desperate.enraged, true);
  assert.ok(desperate.callouts.includes(SLOT9_ENRAGE.text));
  assert.equal(desperate.duration, plan(18).duration);
  assert.equal(desperate.damage, Math.round(plan(18).damage * 1.1));
  assert.ok(desperate.recovery > 0.7 && desperate.recovery < plan(18).recovery);
  assert.equal(planSlot9Tell(40, 100, 0, desperate, 1, caster, target)?.callouts.includes(SLOT9_ENRAGE.text), false);
});

test("directional block, timed parry, and dodge resolve only when a tell goes live", () => {
  const sweep = plan(100);
  assert.equal(resolveSlot9Tell(sweep, sweep.duration - 0.001, target, guard), "windup");
  const resolve = (g: typeof guard, p = target) => resolveSlot9Tell(sweep, sweep.duration, p, g);
  assert.equal(resolve(guard), "parry");
  assert.equal(resolve({ ...guard, age: SLOT9_PARRY }), "block");
  assert.equal(resolve({ ...guard, facing: false }), "hit");
  assert.equal(resolve({ ...guard, holding: false, iframe: true }), "dodge");
  assert.equal(resolve(guard, { x: 0, z: -1 }), "miss");
  assert.equal(resolve(guard, { x: 2, z: 1 }), "miss");
  const thrust = plan(100, 1);
  assert.equal(resolveSlot9Tell(thrust, thrust.duration, target, guard), "block");
});

test("the single unblockable cinder ring has a clear inner safe spot and outer escape", () => {
  const tell = plan(56);
  const ring = SLOT9_ATTACKS.ring.shape;
  const resolve = (r: number, iframe = false) => resolveSlot9Tell(tell, tell.duration, { x: target.x + r, z: target.z }, { ...guard, iframe });
  assert.equal(resolve(0), "miss");
  assert.equal(resolve(ring.inner), "hit");
  assert.equal(resolve(ring.outer), "hit");
  assert.equal(resolve(ring.outer, true), "dodge");
  assert.equal(resolve(ring.outer + 0.01), "miss");
});

test("mapped attacks exist in the shipped CC0 asset; missing clips are errors", () => {
  const glb = readFileSync(new URL(`../../../../public${SLOT9_MODEL}`, import.meta.url));
  const { animations } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { animations: { name: string }[] };
  const names = new Set(animations.map(a => a.name));
  for (const a of ["sweep", "thrust", "ring"] as const) assert.match(slot9Clip(a, names), /^1H_Melee_Attack_/);
  assert.throws(() => slot9Clip("ring", new Set(["Idle"])), /missing clip/);
});

test("victory only proposes a drop; the Wasteland still requires Finlay on the existing route", () => {
  assert.equal(slot9DefeatNotice(5, 1), null);
  assert.equal(slot9DefeatNotice(0, 0), null);
  assert.equal(slot9DefeatNotice(5, 0), "Proposed reward: Cinderbound Signet (not awarded)");
  assert.equal(BOSSES[SLOT9_PROPOSAL.id], undefined);
  assert.equal(ITEMS[SLOT9_DROP.id], undefined);
  assert.equal(toWorld(SLOT9_PROPOSAL.zone, SLOT9_PROPOSAL.x, SLOT9_PROPOSAL.z).x, 13003);
  assert.equal(PORTALS.find(p => p.id === "keep_waste")?.flag, "finlay");
});
