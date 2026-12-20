import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { openDb } from "./db.mjs";

const { rpc, pg } = await openDb();
after(() => pg.close());

async function player(p_name) {
  const p_secret = randomUUID();
  const auth = { p_secret, p_player: await rpc("vm_register", { p_secret }) };
  const { id } = await rpc("vm_create_character", { ...auth, p_name, p_look: {} });
  return { ...auth, p_char: id };
}

async function pair() {
  const owner = await player("Aster");
  const guest = await player("Birch");
  const { p_player, p_secret } = owner;
  const { id, code } = await rpc("vm_create_world", { p_player, p_secret, p_name: "Vale" });
  const a = { ...owner, p_world: id };
  const b = { ...guest, p_world: id };
  await rpc("vm_enter", a);
  return { a, b, guest, join: { ...guest, p_code: code } };
}

const beat = (args) => ({ ...args, p_x: 1.5, p_z: -22, p_yaw: 1, p_play: 9 });
const roster = async (args) => (await rpc("vm_peer_sessions", args)).map(m => m.ch).sort();
const count = (c, def) => c.items.filter(i => i.def === def).reduce((n, i) => n + i.count, 0);

// Submit together. db.mjs serializes execution on one PGlite connection.
async function oneWinner(fn, args, refusal) {
  const results = await Promise.allSettled([rpc(fn, args), rpc(fn, args)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.match(results.find(r => r.status === "rejected").reason.message, refusal);
}

test("Q06 ownership and membership are checked before world mutations", async () => {
  const { a, b, guest, join } = await pair();
  await assert.rejects(rpc("vm_enter", b), /code first/);
  await assert.rejects(rpc("vm_join", { ...join, p_char: a.p_char }), /not yours/);
  const before = await rpc("vm_character", guest);
  for (const [args, error] of [
    [{ ...a, p_secret: b.p_secret }, /Not signed in/],
    [{ ...b, p_char: a.p_char }, /not yours/],
    [b, /Not in this world/],
  ]) {
    await assert.rejects(rpc("vm_heartbeat", beat(args)), error);
    await assert.rejects(rpc("vm_gather", { ...args, p_node: "flint_0" }), error);
    await assert.rejects(rpc("vm_craft", { ...args, p_recipe: "recipe_stone_knife", p_station: "hand" }), error);
    await assert.rejects(rpc("vm_loot", { ...args, p_mob: "w1" }), error);
  }
  assert.deepEqual(await roster(a), [a.p_char]);
  assert.deepEqual(await rpc("vm_character", guest), before);
});

test("Q06 two members contest the last node charge and retries cannot overspend final inputs", async () => {
  const { a, b, guest, join } = await pair();
  await rpc("vm_join", join);
  for (const args of [a, b]) assert.ok((await rpc("vm_heartbeat", beat(args))).ok);
  await pg.query(`update vm_worlds set nodes = jsonb_build_object('flint_0',
    jsonb_build_object('left', 1, 'regrow_at', now() + interval '1 minute')) where id = $1`, [a.p_world]);
  const gather = args => rpc("vm_gather", { ...args, p_node: "flint_0" });
  const results = await Promise.allSettled([gather(a), gather(b), gather(a)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  for (const r of results) if (r.status === "rejected") assert.match(r.reason.message, /spent|too fast/);
  const { rows } = await pg.query(`select nodes->'flint_0'->'left' as remaining,
    vm_count($2,'mat_flint') + vm_count($3,'mat_flint') as paid from vm_worlds where id=$1`,
    [a.p_world, a.p_char, b.p_char]);
  assert.deepEqual(rows, [{ remaining: 0, paid: 1 }]);

  const me = () => rpc("vm_character", guest);
  await pg.query(`select vm_add_item($1,'mat_flint',2), vm_add_item($1,'mat_wood',1),
    vm_add_item($1,'cons_bandage',1)`, [b.p_char]);
  const before = await me();
  await oneWinner("vm_craft", { ...b, p_recipe: "recipe_stone_knife", p_station: "hand" }, /materials/);
  const crafted = await me();
  assert.equal(crafted.crafts, before.crafts + 1);
  assert.equal(count(crafted, "wpn_stone_knife"), 1);
  assert.equal(count(crafted, "mat_flint"), count(before, "mat_flint") - 2);
  assert.equal(count(crafted, "mat_wood"), 0);
  const use = { ...guest, p_uid: crafted.items.find(i => i.def === "cons_bandage").uid };
  await assert.rejects(rpc("vm_use", { ...use, p_player: a.p_player, p_secret: a.p_secret }), /not yours/);
  await oneWinner("vm_use", use, /do not have/);
  assert.equal(count(await me(), "cons_bandage"), 0);
});

test("Q06 repeated join, heartbeat and entry preserve one avatar and one kill across expiry", async () => {
  const { a, b, guest, join } = await pair();
  const ids = [a.p_char, b.p_char].sort();
  const joined = await Promise.all([rpc("vm_join", join), rpc("vm_join", join)]);
  assert.notEqual(joined[0].session, joined[1].session);
  // p_play is an interval delta. Identical packets are indistinguishable from two stationary intervals.
  const beats = await Promise.all([rpc("vm_heartbeat", beat(b)), rpc("vm_heartbeat", beat(b))]);
  assert.ok(beats.every(r => r.ok));
  assert.deepEqual(await roster(b), ids);
  const me = () => rpc("vm_character", guest);
  assert.equal((await me()).play_seconds, 18, "legacy heartbeat adds both deltas, even on replay");
  await rpc("vm_quest", { ...b, p_quest: "q_bell", p_op: "start" });
  await pg.query(`update vm_members set x=s.x,z=s.z from vm_mob_spawns s
    where s.key='w1' and character_id=$1 and world_id=$2`, [b.p_char, b.p_world]);
  const loot = () => rpc("vm_loot", { ...b, p_mob: "w1" });
  const claims = await Promise.all([loot(), loot()]);
  assert.equal(claims.filter(r => r.dup).length, 1);
  const saved = await me();
  assert.equal(saved.kills, 1);
  assert.ok(saved.xp > 0 && saved.quests.q_bell);
  const position = async () => (await pg.query(`select x,z,yaw,zone from vm_members
    where character_id=$1 and world_id=$2`, [b.p_char, b.p_world])).rows;
  const here = await position();
  await pg.query("update vm_members set last_seen=now()-interval '41 seconds' where character_id=$1", [b.p_char]);
  assert.deepEqual(await roster(a), [a.p_char]);
  await assert.rejects(rpc("vm_peer_sessions", b), /Not in this world/);
  const entries = await Promise.all([rpc("vm_enter", b), rpc("vm_enter", b)]);
  const sessions = await rpc("vm_peer_sessions", a);
  assert.equal(new Set([...joined, ...entries].map(r => r.session)).size, 4);
  assert.equal(sessions.find(m => m.ch === b.p_char).cid, entries[1].session);
  for (const args of [a, b]) assert.deepEqual(await roster(args), ids);
  assert.deepEqual(await position(), here);
  assert.deepEqual(entries[1].character, saved);
  assert.equal((await loot()).dup, true);
  assert.deepEqual(await me(), saved);
});

test("Q06 legacy replay gap with spare materials and a multi-dose stack", async () => {
  const { b, guest, join } = await pair();
  await rpc("vm_join", join);
  await pg.query(`select vm_add_item($1,'mat_flint',4), vm_add_item($1,'mat_wood',2),
    vm_add_item($1,'cons_bandage',2)`, [b.p_char]);
  const me = () => rpc("vm_character", guest);
  const use = { ...guest, p_uid: (await me()).items.find(i => i.def === "cons_bandage").uid };
  const craft = { ...b, p_recipe: "recipe_stone_knife", p_station: "hand" };
  // These RPCs identify the recipe or stack, never the logical action.
  await Promise.all([rpc("vm_craft", craft), rpc("vm_craft", craft)]);
  await Promise.all([rpc("vm_use", use), rpc("vm_use", use)]);
  const saved = await me();
  assert.equal(saved.crafts, 2);
  assert.equal(count(saved, "wpn_stone_knife"), 2);
  assert.equal(count(saved, "cons_bandage"), 0);
  assert.equal(count(saved, "mat_flint") + count(saved, "mat_wood"), 0);
});
