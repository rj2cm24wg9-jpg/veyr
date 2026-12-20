import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { BOSSES } from "../src/game/data/bosses.ts";
import { ITEMS } from "../src/game/data/items.ts";
import { PORTALS } from "../src/game/data/zones.ts";
import { bossTune, PRESS_MIN_TELL } from "../src/game/data/bosstune.ts";

// All new identifiers and rules below are test-only proposals. Never call a live realm.
const boss = BOSSES.stevie;
const anchors = new Map([[1, "cookie"], [2, "bram"], [5, "boe"], [11, "finlay"], [14, "grave_king"], [15, boss.id]]);
const order = Array.from({ length: 15 }, (_, i) => anchors.get(i + 1) ?? "slot-" + (i + 1));
const prior = order.slice(0, 14);

test("main baseline: the existing arch and Flipper do not implement campaign tier 15", () => {
  assert.equal(PORTALS.find(p => p.id === "over_burger").flag, undefined);
  assert.equal(PORTALS.find(p => p.id === "burger_over").to, "over");
  assert.equal(ITEMS.wpn_stevie_flipper.tier, 4);
  assert.ok(BOSSES.grave_king.rewards.some(([id]) => id === "key_crown_shard"));
  assert.ok(boss.hp < BOSSES.grave_king.hp);
  assert.equal(order[14], "stevie");
});

// Trusted snapshot fields belong to the authority. Client inputs cannot set them.
const reload = x => JSON.parse(JSON.stringify(x));
const player = () => ({
  session: 1, life: 1, alive: true, online: true, entered: false, inRange: true,
  history: [...prior], pass: true, road: true, tier: 15, inventory: {}, xp: 0, crowns: 0,
});
const initial = () => ({
  version: 2, history: [...prior], players: { a: player(), b: player() },
  serial: 0, fight: null, victory: false, grants: {}, story: [], legacy: null,
});
const complete = ids => Array.isArray(ids) && ids.length === 14 && prior.every((id, i) => ids[i] === id);
function ready(w, p) {
  return w.version === 2 && !w.victory && complete(w.history) && complete(p.history) &&
    p.tier === 15 && p.road === true && p.pass === true;
}

// Symbolic availability graph, with no new recipe IDs, costs or stat values.
function materials(w, id) {
  const p = w.players[id];
  const result = new Set();
  if (!complete(w.history) || !complete(p.history) || !p.road || p.tier !== 15) return result;
  result.add("charged drill");
  for (const [needs, output] of [
    [["charged drill"], "home realmheart"],
    [["home realmheart"], "excavator"],
    [["excavator"], "crownmetal"],
    [["excavator"], "eclipse"],
    [["crownmetal"], "refit"],
    [["crownmetal", "eclipse"], "public supplies"],
  ]) if (needs.every(k => result.has(k))) result.add(output);
  if (w.victory && w.grants?.[id]) result.add("tempered finish");
  return result;
}

test("every skipped or reordered victory blocks both world and personal admission", () => {
  for (let i = 0; i < prior.length; i++) {
    for (const personal of [false, true]) {
      const w = initial(), ledger = personal ? w.players.a.history : w.history;
      ledger.splice(i, 1);
      assert.equal(ready(w, w.players.a), false);
      ledger.push("stevie");
      assert.equal(ready(w, w.players.a), false);
    }
  }
  const w = initial();
  w.players.a.history.reverse();
  assert.equal(ready(w, w.players.a), false);
});

test("a borrowed shard, pass item, flipper or party leader cannot replace personal evidence", () => {
  for (const missing of [{ road: false }, { pass: false }, { tier: 14 }, { history: [] }]) {
    const w = initial();
    Object.assign(w.players.b, missing, { inventory: { key_crown_shard: 1, pass: 1, wpn_stevie_flipper: 1 } });
    assert.equal(ready(w, w.players.a), true);
    assert.equal(ready(w, w.players.b), false);
  }
});

test("preparation precedes entry and requires neither the pass item nor any victory loot", () => {
  const w = initial(), p = w.players.a;
  p.pass = false;
  assert.deepEqual([...materials(w, "a")], ["charged drill", "home realmheart", "excavator", "crownmetal", "eclipse", "refit", "public supplies"]);
  assert.equal(ready(w, p), false);
  p.pass = true;
  assert.ok(ready(w, p));
  assert.deepEqual(p.inventory, {});
  p.history.pop();
  assert.equal(materials(w, "a").size, 0);
});

// One isolated PGlite connection, with competing callers serialized by the driver.
// Tables exist only for this test process. No game schema or migration is loaded.
const db = new PGlite();
before(() => db.exec(`
  create table runs (id uuid primary key, state jsonb not null);
  create table receipts (world uuid, actor text, request uuid, intent jsonb, result jsonb,
    primary key(world, actor, request));
`));
after(() => db.close());
async function seed(w = initial()) {
  const id = randomUUID();
  await db.query("insert into runs values ($1,$2)", [id, w]);
  return id;
}
async function read(id) {
  return (await db.query("select state from runs where id=$1", [id])).rows[0].state;
}
const cues = ["duel", "tray", "ferry", "kennel", "mine", "protect", "interrupt", "strike"];
function pay(w, f) {
  if (w.victory || !complete(w.history)) throw Error("already settled");
  const recipients = Object.keys(f.credit).filter(id => {
    const p = w.players[id];
    return ready(w, p) && p.alive && p.entered && p.inRange && p.online && f.credit[id] >= 2;
  });
  if (!recipients.length) throw Error("no eligible fighter");
  for (const id of recipients) {
    if (w.grants[id]) throw Error("grant conflict");
    const p = w.players[id];
    for (const [item, n] of boss.rewards) p.inventory[item] = (p.inventory[item] ?? 0) + n;
    p.xp += boss.xp;
    p.crowns += boss.crowns;
    w.grants[id] = { attempt: f.attempt, supper: true, receipt: true };
  }
  w.victory = true;
  w.story.push("second bowl");
  w.fight = null;
  return { status: "won", recipients: recipients.sort() };
}

function apply(w, id, intent) {
  const p = w.players[id], f = w.fight;
  const { op, attempt, life } = intent;
  if (op === "claim") {
    if (!w.grants[id]) throw Error("ineligible");
    return w.grants[id]; // Claim reads an existing award, never increments it.
  }
  if (life !== p.life) throw Error("stale life");
  if (op === "respawn") {
    if (p.alive) throw Error("alive");
    p.alive = true;
    p.life++;
    p.entered = false;
    return { life: p.life };
  }
  if (!p.alive || !ready(w, p)) throw Error("locked");
  if (op === "travel") {
    p.entered = true;
    return { status: "counter" };
  }
  if (!p.entered || !p.inRange) throw Error("outside");
  if (op === "summon") {
    if (f || attempt !== w.serial + 1) throw Error("attempt");
    w.fight = { attempt: ++w.serial, cursor: 0, credit: {}, counter: "intact" };
    return { attempt };
  }
  if (!f || f.attempt !== attempt) throw Error("attempt");
  if (op === "death") {
    p.alive = false;
    delete f.credit[id];
    if (!Object.values(w.players).some(q => q.entered && q.alive && q.online && q.inRange && ready(w, q))) w.fight = null;
    return { wiped: !w.fight };
  }
  if (op !== cues[f.cursor]) throw Error("wrong cue");
  // Abstract accepted mechanics. No client-supplied HP, damage, reward, phase or roster.
  if (op === "protect") f.counter = "collapsing";
  f.credit[id] = (f.credit[id] ?? 0) + 1;
  f.cursor++;
  if (op === "strike") return pay(w, f);
  return { next: cues[f.cursor] };
}

function command(world, actor, op, { session = 1, life = 1, attempt = 1, request = randomUUID(), fault = false } = {}) {
  const intent = { op, attempt, life };
  return db.transaction(async tx => {
    const w = (await tx.query("select state from runs where id=$1 for update", [world])).rows[0].state;
    if (!Object.hasOwn(w.players, actor) || !w.players[actor].online || w.players[actor].session !== session) throw Error("session");
    const key = [world, actor, request];
    const prior = (await tx.query("select intent=$4::jsonb as same,result from receipts where world=$1 and actor=$2 and request=$3", [...key, intent])).rows[0];
    if (prior) {
      if (!prior.same) throw Error("UUID reuse");
      return prior.result;
    }
    const result = apply(w, actor, intent);
    await tx.query("update runs set state=$2 where id=$1", [world, w]);
    await tx.query("insert into receipts values ($1,$2,$3,$4,$5)", [...key, intent, result]);
    if (fault) throw Error("lost transaction");
    return result;
  });
}

// Harness-only authority changes between commands, never supplied by a caller.
async function update(world, change) {
  const w = await read(world);
  change(w);
  await db.query("update runs set state=$2 where id=$1", [world, w]);
}
async function primed(pair = false) {
  const world = await seed();
  await command(world, "a", "travel");
  if (pair) await command(world, "b", "travel");
  await command(world, "a", "summon");
  for (const [i, cue] of cues.slice(0, -1).entries())
    await command(world, pair && i % 2 ? "b" : "a", cue);
  return world;
}

test("authority checks admission again at summon, mechanics and settlement", async () => {
  const world = await seed();
  await assert.rejects(command(world, "c", "travel"), /session/);
  await assert.rejects(command(world, "a", "summon"), /outside/);
  await command(world, "a", "travel");
  await update(world, w => w.players.a.pass = false);
  await assert.rejects(command(world, "a", "summon"), /locked/);
  await update(world, w => w.players.a.pass = true);
  await command(world, "a", "summon");
  for (const cue of cues.slice(0, -1)) {
    await assert.rejects(command(world, "a", "strike"), /wrong cue/);
    await command(world, "a", cue);
  }
  await update(world, w => w.players.a.tier = 14);
  await assert.rejects(command(world, "a", "strike"), /locked/);
  assert.deepEqual((await read(world)).grants, {});
});

test("rollback and lost victory response across session rotation pay once", async () => {
  const world = await primed(), request = randomUUID(), before = await read(world);
  await assert.rejects(command(world, "a", "strike", { request, fault: true }), /lost transaction/);
  assert.deepEqual(await read(world), before);
  await command(world, "a", "strike", { request });
  await update(world, w => w.players.a.session++);
  await assert.rejects(command(world, "a", "strike", { request }), /session/);
  const retry = { request, session: 2 };
  assert.deepEqual(await command(world, "a", "strike", retry), { status: "won", recipients: ["a"] });
  await assert.rejects(command(world, "a", "claim", retry), /UUID reuse/);
  await assert.rejects(command(world, "a", "strike", { session: 2 }), /locked/);
  const w = await read(world);
  assert.deepEqual(w.story, ["second bowl"]);
  assert.equal(w.players.a.xp, 1100);
  assert.ok(materials(w, "a").has("tempered finish"));
  assert.ok(!materials(w, "b").has("tempered finish"));
});

test("two eligible finishers race, duplicate loot reads conserve both wallets", async () => {
  const world = await primed(true);
  const results = await Promise.allSettled(["a", "b"].map(id => command(world, id, "strike")));
  assert.deepEqual(results.filter(r => r.status === "fulfilled").map(r => r.value.recipients), [["a", "b"]]);
  assert.match(results.find(r => r.status === "rejected").reason.message, /locked/);
  const w = await read(world);
  for (const id of ["a", "b"]) {
    const p = w.players[id], request = randomUUID();
    assert.deepEqual(p.inventory, { wpn_stevie_flipper: 1, cons_greater_draught: 2 });
    assert.deepEqual([p.xp, p.crowns], [1100, 250]);
    for (const key of [request, request, randomUUID()])
      assert.deepEqual(await command(world, id, "claim", { request: key }), { attempt: 1, supper: true, receipt: true });
  }
  assert.deepEqual(await read(world), w);
});

test("attendance alone, departure, disconnect or revoked eligibility cannot earn a grant", async () => {
  for (const patch of [null, { inRange: false }, { online: false }, { pass: false }]) {
    const world = await primed(!!patch);
    if (patch) await update(world, w => Object.assign(w.players.b, patch));
    else await command(world, "b", "travel");
    assert.deepEqual((await command(world, "a", "strike")).recipients, ["a"]);
    await update(world, w => w.players.b.online = true);
    await assert.rejects(command(world, "b", "claim"), /ineligible/);
    assert.deepEqual((await read(world)).players.b.inventory, {});
  }
});

test("disconnect retains stage, death clears credit, wipe restores counter and fences stale hits", async () => {
  const world = await primed(true);
  const checkpoint = (await read(world)).fight;
  assert.equal(checkpoint.counter, "collapsing");
  await update(world, w => w.players.a.online = false);
  await assert.rejects(command(world, "a", "strike"), /session/);
  await update(world, w => Object.assign(w.players.a, { session: 2, online: true }));
  assert.deepEqual((await read(world)).fight, checkpoint);
  assert.deepEqual(await command(world, "a", "death", { session: 2 }), { wiped: false });
  assert.equal((await read(world)).fight.credit.a, undefined);
  assert.deepEqual(await command(world, "b", "death"), { wiped: true });
  assert.equal((await read(world)).fight, null);
  await command(world, "b", "respawn");
  await assert.rejects(command(world, "b", "travel"), /stale life/);
  const fresh = { life: 2, attempt: 2 };
  await command(world, "b", "travel", fresh);
  await command(world, "b", "summon", fresh);
  assert.deepEqual((await read(world)).fight, { attempt: 2, cursor: 0, credit: {}, counter: "intact" });
  await assert.rejects(command(world, "b", "strike", { life: 2 }), /attempt/);
  for (const cue of cues) await command(world, "b", cue, fresh);
  assert.deepEqual(Object.keys((await read(world)).grants), ["b"]);
});

function canExcavate(zone, x, z, radius) {
  return [x, z, radius].every(Number.isFinite) && radius >= 0 &&
    (zone !== boss.zone || Math.hypot(x - boss.x, z - boss.z) > boss.r + radius);
}
test("generic edits cannot touch the arena even at brush tangency", () => {
  for (const dx of [-17, -15, 0, 15, 17, NaN])
    assert.equal(canExcavate(boss.zone, boss.x + dx, boss.z, 2), false);
  assert.ok(canExcavate(boss.zone, boss.x, boss.z + 17.01, 2));
  assert.ok(canExcavate("over", boss.x, boss.z, 2));
  assert.ok(!canExcavate(boss.zone, boss.x, boss.z, -1));
});

function inspectSave(save) {
  const snapshot = reload(save);
  if (snapshot.version === 2) return { snapshot, status: "current" };
  const evidence = [snapshot.flags?.stevie, snapshot.dead?.stevie, snapshot.grants?.stevie];
  const status = evidence.every(Boolean) ? "paid" : evidence.some(Boolean) ? "review" : "pending";
  return { snapshot, status };
}
test("legacy completion and inconsistent grants are preserved without inventing a campaign", () => {
  for (const [flag, dead, grant, status] of [[true,true,true,"paid"], [true,false,false,"review"],
    [false,false,true,"review"], [false,false,false,"pending"]]) {
    const save = { flags: { stevie: flag, bram: true }, dead: { stevie: dead }, grants: { stevie: grant },
      gear: ["wpn_stevie_flipper"], unknown: 9 };
    const result = inspectSave(save);
    assert.equal(result.status, status);
    assert.deepEqual(result.snapshot, save);
    assert.equal(ready(result.snapshot, player()), false);
    assert.deepEqual(inspectSave(result.snapshot), result);
  }
  assert.deepEqual(inspectSave(initial()), { snapshot: initial(), status: "current" });
});

const increasing = rows => rows.length === 15 && rows.every((r, i) =>
  r.id === order[i] && r.tell >= PRESS_MIN_TELL && (!i ||
    (r.durability > rows[i-1].durability && r.pressure > rows[i-1].pressure)));
test("each adjacent rank must increase both normalized challenges without unreadable tells", () => {
  assert.ok(bossTune("stevie", 1).dmg < bossTune("grave_king", 1).dmg);
  for (let party = 1; party <= 4; party++) {
    const rows = order.map((id, i) => ({ id, durability: (i+1)*party, pressure: i+1, tell: 1.5 }));
    assert.ok(increasing(rows));
    for (let i = 1; i < rows.length; i++) for (const key of ["durability", "pressure"]) {
      const bad = reload(rows);
      bad[i][key] = rows[i-1][key];
      assert.ok(!increasing(bad));
    }
    rows[14].tell = PRESS_MIN_TELL - 0.01;
    assert.ok(!increasing(rows));
  }
});
