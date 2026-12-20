// W07 proposals only. Each key represents one server-known cave cell.
import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

function cave() {
  return {
    links: { spring: ["gate"], gate: ["pool"], pool: ["base", "shrine", "drain"],
      base: ["behindBase"], shrine: ["behindShrine"], drain: [], behindBase: [], behindShrine: [] },
    reserved: ["base", "shrine"], open: false, owner: "a",
  };
}

// Bounded breadth-first traversal, also used for the light and escape probes.
function reach(links, start, pass, radius = Infinity) {
  const seen = new Set();
  const queue = [[start, 0]];
  for (const [key, distance] of queue) {
    if (!Object.hasOwn(links, key) || seen.has(key) || !pass(key)) continue;
    seen.add(key);
    if (distance < radius) for (const next of links[key]) queue.push([next, distance + 1]);
  }
  return seen;
}

function barrier(c, actor, open) {
  if (actor !== c.owner || typeof open !== "boolean") throw Error("denied");
  return { ...c, open };
}
function field(c, kind, radius) {
  return reach(c.links, "spring", k => (c.open || k !== "gate") &&
    (kind === "light" || !c.reserved.includes(k)), radius);
}

test("dark beyond light radius, lit on its rim and occluded by a shut gate", () => {
  const c = barrier(cave(), "a", true);
  assert.deepEqual([...field(c, "light", 0)], ["spring"]);
  const lit = field(c, "light", 2);
  assert.ok(lit.has("pool") && !lit.has("drain"));
  assert.ok(!field(barrier(c, "a", false), "light", 5).has("pool"));
});

for (const kind of ["water", "lava"]) {
  test(kind + " obeys gate authority and cannot flow through a base or protected cell", () => {
    const c = cave();
    assert.throws(() => barrier(c, "b", true), /denied/);
    assert.deepEqual([...field(c, kind)], ["spring"]);
    const open = barrier(c, "a", true);
    assert.deepEqual([...field(open, kind)], ["spring", "gate", "pool", "drain"]);
    assert.throws(() => barrier(open, "b", false), /denied/);
    assert.deepEqual([...field(barrier(open, "a", false), kind)], ["spring"]);
  });
}

// Candidate safety check runs before publication, across all occupants together.
const paths = {
  camp: ["east", "west"], east: ["exit"], west: ["exit"],
  alcove: ["east"], exit: [],
};
function safety(occupants, blocked, changes, warned) {
  const after = new Set([...blocked, ...changes]);
  for (const at of occupants) {
    if (!reach(paths, at, k => !after.has(k)).has("exit")) return "refuse";
  }
  return warned ? "allow" : "warn";
}

test("activation warns before losing a path and never seals the only exit", () => {
  assert.equal(safety(["camp"], [], ["east"], false), "warn");
  assert.equal(safety(["camp"], [], ["east"], true), "allow");
  assert.equal(safety(["camp"], ["west"], ["east"], true), "refuse");
  assert.equal(safety(["camp"], [], ["east", "west"], true), "refuse");
  assert.equal(safety(["camp", "alcove"], [], ["east"], true), "refuse");
  assert.equal(safety(["unknown"], [], [], true), "refuse");
});

// One test-local database. World state is intentionally packed into one row to exercise
// transactional publication and rollback without importing or changing the game's schema.
const db = new PGlite();
after(async () => db.close());
before(() => db.exec(`
  create table worlds (id uuid primary key, state jsonb not null);
  create table edits (world uuid, actor text, id uuid, intent jsonb, result jsonb,
    primary key(world, actor, id));
  create table events (world uuid, seq int, delta jsonb, primary key(world, seq));
`));
const one = async (q, sql, args) => (await q.query(sql, args)).rows[0];
const read = async world => (await one(db, "select state from worlds where id=$1", [world])).state;
const log = async world => (await db.query("select seq,delta from events where world=$1 order by seq", [world])).rows;
const MAX_FALL = 3;
const initial = () => ({
  seq: 0, version: 0, support: true, stock: 0, rubble: {}, reserved: ["base", "shrine"],
  // One unit per ceiling block. Only unsupported rock directly above a legal void can move.
  roof: ["base", "shrine", "east", "floor", "far"],
  blocked: [], occupants: ["camp"], pathsRevision: 1, warnedRevision: 1,
  player: { life: 1, hp: 6, cell: "gas", tick: 0, deaths: 0, respawns: 0 },
});
async function create(overrides = {}) {
  const world = randomUUID();
  await db.query("insert into worlds values ($1,$2)", [world, { ...initial(), ...overrides }]);
  return world;
}
async function publish(tx, world, state, delta) {
  state.seq++;
  await tx.query("update worlds set state=$2 where id=$1", [world, state]);
  await tx.query("insert into events values ($1,$2,$3)", [world, state.seq, delta]);
}
const locked = async (tx, world) =>
  (await one(tx, "select state from worlds where id=$1 for update", [world])).state;
const mass = s => Number(s.support) + s.stock + s.roof.length + Object.keys(s.rubble).length;
const request = () => ({ actor: "a", id: randomUUID(), target: "pillar", version: 0 });

function remove(world, req, fail = false) {
  return db.transaction(async tx => {
    const s = await locked(tx, world);
    if (!["a", "b"].includes(req.actor)) throw Error("not a member");
    const key = [world, req.actor, req.id];
    const intent = { target: req.target, version: req.version };
    const prior = await one(tx, "select result, intent=$4::jsonb as same from edits where world=$1 and actor=$2 and id=$3",
      [...key, intent]);
    if (prior) {
      if (!prior.same) throw Error("UUID reuse");
      return prior.result;
    }
    if (s.version !== req.version) return { status: "conflict", version: s.version };
    if (!s.support || req.target !== "pillar") throw Error("invalid support");
    // Never truncate an oversized unstable component and commit a partial collapse.
    if (s.roof.length > 8) throw Error("scan limit");
    const fall = s.roof.filter(k => !s.reserved.includes(k) && !Object.hasOwn(s.rubble, k)).sort();
    if (fall.length > MAX_FALL) throw Error("fall limit");
    const decision = safety(s.occupants, s.blocked, fall, s.warnedRevision === s.pathsRevision);
    if (decision !== "allow") return { status: decision };
    s.support = false;
    s.stock++; // Only the removed pillar goes into the inventory.
    for (const k of fall) s.rubble[k] = "rock";
    s.roof = s.roof.filter(k => !fall.includes(k));
    s.blocked.push(...fall);
    s.version++;
    await publish(tx, world, s, { target: req.target, fall, version: s.version });
    const result = { status: "committed", seq: s.seq, version: s.version, yield: 1, fall };
    await tx.query("insert into edits values ($1,$2,$3,$4,$5)", [...key, intent, result]);
    if (fail) throw Error("injected after receipt");
    return result;
  });
}

test("simultaneous UUID retry returns one receipt and conserves material outside protected cells", async () => {
  const w = await create(), req = request(), before = await read(w);
  const [first, again] = await Promise.all([remove(w, req), remove(w, { ...req })]);
  assert.deepEqual(first, { status: "committed", seq: 1, version: 1, yield: 1, fall: ["east", "far", "floor"] });
  assert.deepEqual(again, first);
  const s = await read(w);
  assert.equal(mass(s), mass(before));
  assert.deepEqual(s.roof, ["base", "shrine"]);
  assert.deepEqual(Object.keys(s.rubble).sort(), first.fall);
  assert.equal(s.stock, 1);
  assert.equal((await log(w)).length, 1);
  await assert.rejects(remove(w, { ...req, target: "other" }), /UUID reuse/);
  await assert.rejects(remove(w, { ...req, version: 1 }), /UUID reuse/);
  assert.deepEqual(await read(w), s);
});

test("competing actors get one whole collapse and one version conflict", async () => {
  const w = await create();
  const pair = await Promise.all([remove(w, request()), remove(w, { ...request(), actor: "b" })]);
  assert.deepEqual(pair.map(x => x.status).sort(), ["committed", "conflict"]);
  assert.equal(pair.find(x => x.status === "conflict").version, 1);
  assert.equal((await read(w)).stock, 1);
  assert.equal((await log(w)).length, 1);
});

test("bounded work and changed escape conditions fail without committing any cells", async () => {
  for (const [override, reason] of [
    [{ roof: ["east", "floor", "far", "extra"] }, /fall limit/],
    [{ roof: Array.from({ length: 9 }, (_, i) => String(i)) }, /scan limit/],
    [{ pathsRevision: 2 }, "warn"], [{ occupants: ["camp", "alcove"] }, "refuse"],
    [{ blocked: ["west"] }, "refuse"],
  ]) {
    const w = await create(override), before = await read(w);
    if (typeof reason === "string") assert.equal((await remove(w, request())).status, reason);
    else await assert.rejects(remove(w, request()), reason);
    assert.deepEqual(await read(w), before);
    assert.deepEqual(await log(w), []);
  }
});

test("failure after receipt rolls back debris, stock, version, sequence and receipt", async () => {
  const w = await create(), req = request(), before = await read(w);
  await assert.rejects(remove(w, req, true), /injected/);
  assert.deepEqual(await read(w), before);
  assert.deepEqual(await log(w), []);
  assert.equal(await one(db, "select id from edits where world=$1", [w]), undefined);
  assert.equal((await remove(w, req)).seq, 1);
  assert.equal((await log(w)).length, 1);
});

// Source activation uses the same candidate-state escape check as debris.
// For the tiny fixture treat any newly flooded passage as impassable.
function release(c, actor, kind, occupants, blocked, warned) {
  const next = barrier(c, actor, true);
  const flooded = [...field(next, kind)].filter(k => Object.hasOwn(paths, k));
  const status = safety(occupants, blocked, flooded, warned);
  return { status, cave: status === "allow" ? next : c };
}
for (const kind of ["water", "lava"]) {
  test(kind + " release rechecks alternate escape after the warning", () => {
    const c = cave();
    c.links.pool.push("east");
    c.links.east = [];
    const warned = release(c, "a", kind, ["camp"], [], false);
    assert.deepEqual(warned, { status: "warn", cave: c });
    const refused = release(c, "a", kind, ["camp"], ["west"], true);
    assert.equal(refused.status, "refuse");
    assert.equal(refused.cave.open, false);
    const allowed = release(c, "a", kind, ["camp"], [], true);
    assert.equal(allowed.status, "allow");
    assert.ok(field(allowed.cave, kind).has("east"));
  });
}

// The clock is an injected server test clock. A heartbeat only requests reconciliation.
// One exposed character in a continuous gas volume, with a durable cursor per life.
const interval = 2000;
function reconcile(world, life, serverMs) {
  return db.transaction(async tx => {
    const s = await locked(tx, world), p = s.player;
    const due = Math.floor(serverMs / interval);
    if (p.life !== life || p.hp === 0 || p.cell !== "gas" || due <= p.tick) return p;
    // Count only through the fatal interval. No loop over missed heartbeats.
    const count = Math.min(due - p.tick, Math.ceil(p.hp / 2));
    p.tick += count;
    p.hp = Math.max(0, p.hp - 2 * count);
    if (p.hp === 0) p.deaths++;
    await publish(tx, world, s, { life, tick: p.tick, kind: p.hp ? "poison" : "death" });
    return p;
  });
}
function respawn(world, life, serverMs) {
  return db.transaction(async tx => {
    const s = await locked(tx, world), p = s.player;
    if (p.life !== life || p.hp !== 0) return p;
    const cell = ["east", "exit"].find(k => !s.blocked.includes(k) &&
      reach(paths, k, v => !s.blocked.includes(v)).has("exit"));
    if (!cell) throw Error("no safe spawn");
    Object.assign(p, { life: life + 1, hp: 6, cell, tick: Math.floor(serverMs / interval) });
    p.respawns++;
    await publish(tx, world, s, { kind: "respawn", life: p.life, cell });
    return p;
  });
}

test("poison settles once per interval despite concurrent heartbeats, clock regression and reload", async () => {
  const w = await create();
  assert.equal((await reconcile(w, 1, interval - 1)).hp, 6);
  const pair = await Promise.all([reconcile(w, 1, interval), reconcile(w, 1, interval)]);
  assert.deepEqual(pair.map(p => p.hp), [4, 4]);
  const checkpoint = JSON.parse(JSON.stringify(await read(w)));
  const restored = await create(checkpoint);
  assert.deepEqual(await reconcile(restored, 1, interval + 1), checkpoint.player);
  assert.deepEqual(await reconcile(restored, 1, 0), checkpoint.player);
  assert.deepEqual(await log(restored), []);
  assert.equal((await reconcile(restored, 1, 2 * interval)).hp, 2);
  assert.equal((await read(restored)).seq, 2);
  const missed = await create();
  assert.equal((await reconcile(missed, 1, 2 * interval + 50)).hp, 2);
  assert.equal((await read(missed)).player.tick, 2);
});

test("fatal catch-up, dropped replies, respawn and stale life packets yield one outcome", async () => {
  const w = await create({ blocked: ["east"] });
  await Promise.all([reconcile(w, 1, 3 * interval), reconcile(w, 1, 90 * interval)]);
  const rejoined = (await read(w)).player;
  assert.deepEqual(rejoined, { life: 1, hp: 0, cell: "gas", tick: 3, deaths: 1, respawns: 0 });
  const [a, b] = await Promise.all([respawn(w, 1, 91 * interval), respawn(w, 1, 91 * interval)]);
  assert.deepEqual(a, b);
  assert.deepEqual(a, { life: 2, hp: 6, cell: "exit", tick: 91, deaths: 1, respawns: 1 });
  assert.deepEqual(await reconcile(w, 1, 92 * interval), a);
  assert.deepEqual(await reconcile(w, 2, 92 * interval), a);
  assert.deepEqual(await respawn(w, 1, 92 * interval), a);
  assert.deepEqual((await log(w)).map(e => [e.seq, e.delta.kind]), [[1, "death"], [2, "respawn"]]);
});

test("an unavailable wake point cannot consume a dead life", async () => {
  const w = await create({ blocked: ["east", "exit"] });
  await reconcile(w, 1, 3 * interval);
  const before = await read(w);
  await assert.rejects(respawn(w, 1, 4 * interval), /no safe spawn/);
  assert.deepEqual(await read(w), before);
  assert.equal((await log(w)).length, 1);
});
