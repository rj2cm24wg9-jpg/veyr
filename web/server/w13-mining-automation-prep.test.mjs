import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ORES, seamDamage, seamDrops } from "../src/game/data/mining.ts";
import { PLAY_ITEMS } from "../src/game/data/items.ts";

// Proposed scheduling and economy. One machine cycle completes one whole fresh seam.
const units = bag => Object.values(bag).reduce((a,b) => a+b, 0);
const hour = 3600;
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

const request = (revision = 1) => ({ id: randomUUID(), machine: "first", revision });
function claim(state, token, req, abort = false) {
  return transaction(state, s => {
    if (Object.keys(req).sort().join() !== "id,machine,revision" ||
        typeof req.id !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(req.id) ||
        typeof req.machine !== "string" || !Number.isSafeInteger(req.revision)) throw Error("request");
    const actor = s.sessions[token], person = s.people[actor];
    if (!person?.member) throw Error("session");
    const key = JSON.stringify([s.world, actor, req.id]);
    const payload = JSON.stringify([req.machine, req.revision]);
    const old = s.receipts[key];
    if (old) {
      if (old.payload !== payload) throw Error("changed payload");
      return old.result;
    }
    const m = s.rigs[req.machine];
    if (m?.owner !== actor || !eligible(person) || !m.allowed || s.protected.includes("bin"))
      throw Error("permission");
    if (m.revision !== req.revision) throw Error("stale");
    const amount = units(m.container);
    if (!amount || units(person.bag) + amount > person.capacity) throw Error("capacity");
    for (const [item,n] of Object.entries(m.container)) person.bag[item] = (person.bag[item] ?? 0) + n;
    m.container = {};
    const result = { amount, revision: ++m.revision };
    s.receipts[key] = { payload, result };
    return result;
  }, abort);
}

function loaded() {
  const s = realm();
  s.now = interval;
  settle(s);
  return s;
}

test("forged quantities, character substitution, expired sessions and revoked access fail closed", () => {
  const s = loaded();
  for (const field of ["owner","amount","fuel","now","source","drops","id"])
    assert.throws(() => claim(s, "alice", { ...request(), [field]: 100 }), /request/);
  for (const token of ["alt","bob"]) assert.throws(() => claim(s, token, request()), /permission/);
  assert.throws(() => claim(s, "expired", request()), /session/);
  assert.deepEqual(s, loaded());
  s.rigs.first.allowed = false;
  assert.throws(() => claim(s, "alice", request()), /permission/);
});

test("lost response and duplicate after reconnect cannot take newly produced output", () => {
  const s = loaded(), req = request();
  const result = claim(s, "alice", req);
  result.amount = 999;
  const restored = JSON.parse(JSON.stringify(s));
  restored.sessions = { replacement: "a" };
  restored.now += interval;
  settle(restored);
  const before = structuredClone(restored);
  assert.throws(() => claim(restored, "alice", req), /session/);
  assert.deepEqual(claim(restored, "replacement", req), { amount: 3, revision: 2 });
  assert.throws(() => claim(restored, "replacement", { ...req, revision: 3 }), /changed payload/);
  assert.throws(() => claim(restored, "replacement", request()), /stale/);
  assert.deepEqual(restored, before);
  assert.deepEqual(restored.people.a.bag, { mat_silver: 2, mat_stone: 1 });
});

test("whole yield backpressure includes secondary drops and inventory transfer is all-or-none", () => {
  const s = realm();
  s.rigs.first.capacity = 5;
  s.now = 2 * interval;
  assert.equal(settle(s), 1);
  s.people.a.capacity = 2;
  const before = structuredClone(s);
  assert.throws(() => claim(s, "alice", request()), /capacity/);
  assert.deepEqual(s, before);
  s.people.a.capacity = 3;
  claim(s, "alice", request());
  assert.equal(settle(s), 0);
  s.now += interval;
  assert.equal(settle(s), 1);
  assert.equal(s.source.left, 4);
  assert.equal(s.rigs.first.fuel, 20);
  assert.equal(s.rigs.first.service, 4);
  for (const bag of [s.people.a.bag, s.rigs.first.container])
    assert.deepEqual(bag, { mat_silver: 2, mat_stone: 1 });
});

test("protected footprint, broken rail, seal, hidden ore, weak bit and missing inputs pause without debit", () => {
  for (const patch of [
    ...["vein","rail","rig","bin"].map(cell => ({ protected: [cell] })),
    { source: { sealed: true } }, { source: { exposed: false } },
    ...[{ bit: "wpn_copper_pick" }, { bit: "wpn_cookie_blade" }, { route: false }, { allowed: false },
      { fuel: 4 }, { service: 0 }, { capacity: 2 }].map(rig => ({ rig })),
  ]) {
    const s = realm();
    Object.assign(s.source, patch.source);
    Object.assign(s.rigs.first, patch.rig);
    s.protected = patch.protected ?? [];
    s.now = interval;
    const expected = structuredClone(s);
    expected.rigs.first.last = interval;
    assert.equal(settle(s), 0);
    assert.deepEqual(s, expected);
  }
});

test("server scheduling caps active work and discards offline time even with repeated reconnects", () => {
  const s = realm();
  s.now = 24 * hour;
  assert.equal(settle(s), 2);
  assert.equal(settle(s), 0);
  setPresence(s, false);
  s.now += 48 * hour;
  assert.equal(settle(s), 0);
  setPresence(s, true);
  setPresence(s, false);
  s.now += 12 * hour;
  setPresence(s, true); // no scheduler tick during the second absence
  assert.equal(settle(s), 0);
  s.now--;
  assert.throws(() => settle(s), /clock/);
  s.now += interval + 1;
  assert.equal(settle(s), 1);
  assert.equal(s.source.left, 3);
});

test("two owners on the last seam in either serialization pay for exactly one complete yield", async () => {
  for (const order of [["first","second"],["second","first"]]) {
    const s = realm();
    s.source.left = 1;
    s.now = interval;
    const results = await Promise.all(order.map(id => Promise.resolve().then(() => settle(s, id))));
    assert.deepEqual(results, [1,0]);
    assert.equal(s.source.left, 0);
    assert.equal(settle(s, order[0]), 0);
    const winner = s.rigs[order[0]], loser = s.rigs[order[1]];
    assert.deepEqual([winner.fuel, winner.service, loser.fuel, loser.service], [25,5,30,6]);
    assert.deepEqual(loser.container, {});
    const token = order[0] === "first" ? "alice" : "bob";
    const req = { ...request(), machine: order[0] };
    claim(s, token, req);
    assert.throws(() => claim(s, token, { ...req, id: randomUUID() }), /stale/);
    assert.deepEqual(s.people[winner.owner].bag, { mat_silver: 2, mat_stone: 1 });
  }
});

test("fault after debit or receipt leaves no partial output, spent time or phantom success", () => {
  const s = realm();
  s.now = interval;
  const initial = structuredClone(s);
  assert.throws(() => settle(s, "first", true), /rollback/);
  assert.deepEqual(s, initial);
  assert.equal(settle(s), 1);
  const req = request(), before = structuredClone(s);
  assert.throws(() => claim(s, "alice", req, true), /rollback/);
  assert.deepEqual(s, before);
  assert.equal(claim(s, "alice", req).amount, 3);
  assert.equal(Object.keys(s.receipts).length, 1);
});

// Server lease transitions discard partial cycles even if no worker ran while offline.
function setPresence(s, online) {
  if (online) s.sessions.replacement = "a";
  else for (const [token, owner] of Object.entries(s.sessions)) {
    if (owner === "a") delete s.sessions[token];
  }
  for (const m of Object.values(s.rigs)) {
    if (m.owner !== "a" || m.active === online) continue;
    m.last = Math.max(m.last, s.now);
    m.active = online;
  }
}
