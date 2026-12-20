import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ORES, seamDamage, seamDrops } from "../src/game/data/mining.ts";
import { PLAY_ITEMS } from "../src/game/data/items.ts";

// Proposed scheduling and economy. One machine cycle completes one whole fresh seam.
const units = bag => Object.values(bag).reduce((a,b) => a+b, 0);
const hours = 3600;
const interval = 60;
const maxBatch = 2;
function pilot() {
  return { tier: 13, throughBoss: 12, manual: true, member: true, bag: {}, capacity: 12 };
}
function rig(owner) {
  return { owner, bit: "wpn_iron_pick", fuel: 30, service: 6, last: 0, active: true,
    container: {}, capacity: 12, revision: 0, route: true, allowed: true };
}
function realm() {
  return {
    world: "w", now: 0, sessions: { alice: "a", bob: "b", alt: "c" },
    people: { a: pilot(), b: pilot(), c: { ...pilot(), throughBoss: 0 } },
    rigs: { first: rig("a"), second: rig("b") },
    source: { ore: "silver", left: 6, exposed: true, sealed: false },
    protected: [], receipts: {},
  };
}
function transaction(state, fn, abort) {
  const draft = structuredClone(state);
  const result = fn(draft);
  if (abort) throw Error("rollback");
  Object.assign(state, draft);
  return structuredClone(result);
}
function eligible(person) {
  return person.member && person.manual && person.tier >= 13 && person.throughBoss >= 12;
}

// Private server scheduler. No player-supplied clock, yield, target or cycle count.
function settle(state, id = "first", abort = false) {
  return transaction(state, s => {
    const m = s.rigs[id], v = s.source;
    if (s.now < m.last) throw Error("clock");
    const elapsed = Math.floor((s.now - m.last) / interval);
    m.last += elapsed * interval; // discard blocked and excess work, no banked backlog
    if (!m.active || !eligible(s.people[m.owner]) || !m.allowed || !m.route ||
        !v.exposed || v.sealed || ["rig","vein","rail","bin"].some(c => s.protected.includes(c))) return 0;
    const bit = PLAY_ITEMS[m.bit];
    const power = bit?.moveset.includes("pick") ? bit.tier : 0;
    const damage = seamDamage(v.ore, power);
    if (!damage) return 0;
    const cost = Math.ceil(ORES[v.ore].hits / damage);
    const drops = seamDrops(v.ore, power);
    const size = drops.reduce((n,[,qty]) => n + qty, 0);
    let done = 0;
    while (done < Math.min(elapsed, maxBatch) && v.left > 0 && m.fuel >= cost &&
           m.service >= 1 && units(m.container) + size <= m.capacity) {
      v.left--;
      m.fuel -= cost;
      m.service--;
      for (const [item,n] of drops) m.container[item] = (m.container[item] ?? 0) + n;
      m.revision++;
      done++;
    }
    return done;
  }, abort);
}

test("pilot requires personal tier, ordered boss progress and manual mastery even with borrowed power", () => {
  for (const patch of [{ tier: 12 }, { throughBoss: 11 }, { manual: false }, { member: false }]) {
    const s = realm();
    Object.assign(s.people.a, patch);
    s.rigs.first.bit = "wpn_soulbreaker_pick";
    s.now = interval;
    assert.equal(settle(s), 0);
    assert.equal(s.source.left, 6);
  }
  const s = realm();
  s.rigs.first.owner = "c";
  s.now = interval;
  assert.equal(settle(s), 0);
});

test("manual silver yield and strike costs match the bounded container pilot", () => {
  const s = realm();
  s.now = interval;
  assert.equal(settle(s), 1);
  assert.deepEqual(s.rigs.first.container, { mat_silver: 2, mat_stone: 1 });
  assert.equal(s.rigs.first.fuel, 25);
  assert.equal(s.rigs.first.service, 5);
  assert.equal(s.source.left, 5);
});
