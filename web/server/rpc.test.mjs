// Runs schema.sql + seed.sql in an in-process Postgres (PGlite) and plays the realm rules:
//   node --experimental-strip-types --test server/rpc.test.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { openDb } from "./db.mjs";
import { BOSSES, bossHp } from "../src/game/data/bosses.ts";
import { BASE_STATIONS, BASE_STATION_REACH } from "../src/game/data/base-stations.ts";
import { BASE_ITEMS, BASE_RECIPES, ITEMS, PLAY_ITEMS, RECIPES } from "../src/game/data/items.ts";
import { SELL_RATE } from "../src/game/data/shops.ts";
import { BUILD, BUILD_LIMIT, GRID_Z, PLOT, WORLD_BOUNDS, emptyHomestead, pieceKey, piecePoint, placementIssue } from "../src/game/systems/homestead.ts";
import { MARKS, makerHeal, makerPct, markRank } from "../src/game/data/marks.ts";
import { ORES, SEAMS, seamDrops } from "../src/game/data/mining.ts";
import { LEVEL_CAP, LEVEL_XP, MOB_XP, levelOf, statsFor } from "../src/game/data/progression.ts";
import { EDGE_ITEMS, QUESTS } from "../src/game/data/quests.ts";
import { MOB_SPAWNS, NODE_DEFS, WORLD_FLAGS } from "../src/game/data/world.ts";
import { REALM_PORTALS as PORTALS, SHRINES, STATIONS, ZONES } from "../src/game/data/zones.ts";

const db = await openDb();
const call = (fn, args) => db.rpc(fn, args);

async function player() {
  const secret = "test-secret-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const id = await call("vm_register", { p_secret: secret });
  return { p_player: id, p_secret: secret };
}

// ------------------------------------------------------------------ Phase B helpers
/** A player with a character standing in a world of their own. */
async function setup(name = "T") {
  const p = await player();
  const c = await call("vm_create_character", { ...p, p_name: name, p_look: {} });
  const w = await call("vm_create_world", { ...p, p_name: name + "'s world" });
  const entered = await call("vm_enter", { ...p, p_world: w.id, p_char: c.id });
  return { p, c, w, entered, args: { ...p, p_world: w.id, p_char: c.id } };
}
/** Another player's character joining a world. */
async function joiner(w, name) {
  const p = await player();
  const c = await call("vm_create_character", { ...p, p_name: name, p_look: {} });
  const joined = await call("vm_join", { ...p, p_code: w.code, p_char: c.id });
  return { p, c, joined, args: { ...p, p_world: w.id, p_char: c.id } };
}
/** Stand at zone-local (x, z), as if a heartbeat had just saved it. */
async function place(charId, worldId, zone, x, z, { ago = 0 } = {}) {
  await db.exec(`update vm_members set zone = '${zone}', dungeon = ${zone === "castle"}, x = ${ZONES[zone].ox + x}, z = ${z},
    pos_at = now() - interval '${ago} seconds', last_seen = now() where character_id = '${charId}' and world_id = '${worldId}'`);
}
async function give(charId, def, n = 1, equip = false) {
  await db.pg.query("select vm_add_item($1::uuid, $2, $3)", [charId, def, n]);
  if (equip) await db.pg.query("select vm_equip_def($1::uuid, $2)", [charId, def]);
}
async function setXp(charId, xp) {
  await db.exec(`update vm_characters set xp = ${xp} where id = '${charId}'`);
  await db.pg.query("select vm_sync_stats($1::uuid)", [charId]);
}
/** Stand by a foe's ground and claim it, as the player who killed it would. */
async function loot(s, key) {
  const m = MOB_SPAWNS.find((x) => x[0] === key);
  await place(s.c.id, s.w.id, m[4], m[2], m[3]);
  return call("vm_loot", { ...s.args, p_mob: key });
}
const count = (items, def) => items.filter((s) => s.def === def).reduce((a, s) => a + s.count, 0);
const one = async (sql, params = []) => (await db.pg.query(sql, params)).rows[0];
const me = (s) => call("vm_character", { ...s.p, p_char: s.c.id });
/** Let the next boss swing through the throttles. */
const cool = (charId) => db.exec(`update vm_boss_hits set at = at - interval '2 seconds' where character_id = '${charId}'`);

test("death and world reentry retain backpack stacks and equipped gear", async () => {
  const s = await setup("Still Breathing");
  await give(s.c.id, "mat_wood", 3);
  await give(s.c.id, "wpn_stone_knife", 1, true);
  const before = (await me(s)).items;
  assert.ok(before.some(({ def, count, equipped }) => def === "mat_wood" && count === 3 && !equipped));
  assert.ok(before.some(({ def, equipped }) => def === "wpn_stone_knife" && equipped));
  assert.ok(before.some(({ def, equipped }) => def === "arm_cloth" && equipped));

  const wake = await call("vm_died", s.args);
  assert.equal(wake.deaths, s.c.deaths + 1);
  assert.deepEqual(wake.items, before, "death keeps backpack stacks and equipped gear");
  const reentered = await call("vm_enter", s.args);
  assert.deepEqual(reentered.character.items, before, "reentry returns the same inventory");
});

test("terrain yields pass 20 occupied backpack stacks and survive death, reentry and snapshot reload", async (t) => {
  const s = await setup("Stone Carrier");
  const stack = ITEMS.mat_stone.stack;
  const filled = 20 * stack;
  await give(s.c.id, "mat_stone", filled);
  await give(s.c.id, "wpn_copper_pick", 1, true);
  const before = (await me(s)).items;
  assert.equal(before.filter(({ def, count }) => def === "mat_stone" && count === stack).length, 20);
  const gather = { ...s.args, p_node: "stone_0" };
  await place(s.c.id, s.w.id, "over", 0, 0);
  const gathered = await call("vm_gather", gather);
  assert.equal(gathered.item, "mat_stone");
  assert.equal(gathered.node.left, NODE_DEFS.find(({ id }) => id === gather.p_node).max - 1);
  assert.equal(count(gathered.items, "mat_stone"), filled + 1);
  await assert.rejects(call("vm_gather", gather), /too fast/);
  assert.deepEqual((await me(s)).items, gathered.items);
  const { node } = await one("select nodes -> $2::text as node from vm_worlds where id = $1", [s.w.id, gather.p_node]);
  assert.equal(node.left, gathered.node.left);

  const seam = SEAMS.find(({ ore, zone }) => ore === "stone" && zone === "over");
  await place(s.c.id, s.w.id, seam.zone, seam.x, seam.z);
  const strike = (p_strike) => call("vm_mine", { ...s.args, p_node: seam.id, p_strike });
  const chipped = await strike(randomUUID());
  assert.equal(chipped.node.left, 1);
  assert.deepEqual(chipped.items, gathered.items);
  await db.pg.query("update vm_characters set flags = flags - 'mine_at' where id = $1", [s.c.id]);
  const receipt = randomUUID();
  const [mined, replay] = await Promise.all([strike(receipt), strike(receipt)]);
  assert.equal(mined.node.left, 0);
  assert.deepEqual(mined.drops, seamDrops(seam.ore, ITEMS.wpn_copper_pick.tier));
  assert.equal(count(mined.items, "mat_stone"), filled + 1 + ORES.stone.yield);
  assert.deepEqual(replay.drops, []);
  assert.deepEqual(replay.node, mined.node);
  assert.deepEqual(replay.items, mined.items);
  assert.ok(mined.items.every(({ def }) => Object.hasOwn(ITEMS, def)));
  assert.ok(mined.items.some(({ def, equipped }) => def === "wpn_copper_pick" && equipped));
  assert.ok(mined.items.some(({ def, equipped }) => def === "arm_cloth" && equipped));
  const wake = await call("vm_died", s.args);
  assert.equal(wake.deaths, s.c.deaths + 1);
  assert.deepEqual(wake.items, mined.items);
  assert.deepEqual((await call("vm_enter", s.args)).character.items, mined.items);

  const restored = new PGlite({ loadDataDir: await db.pg.dumpDataDir("gzip") });
  t.after(() => restored.close());
  const { rows: [{ character }] } = await restored.query(
    "select vm_character($1, $2, $3) as character", [s.p.p_player, s.p.p_secret, s.c.id]);
  assert.equal(character.id, s.c.id);
  assert.equal(character.deaths, wake.deaths);
  assert.deepEqual(character.items, mined.items);
});

// ---- MP-06: saved health
const hpBeatArgs = (s, hp) => ({ ...s.args, p_x: 1.5, p_z: -22, p_yaw: 0, p_hp: hp });
const hpAnchor = (s, seconds) => db.pg.query(
  "update vm_characters set last_hp_at = now() + $2 * interval '1 second' where id = $1",
  [s.c.id, seconds],
);

test("MP-06 accepts passive regen at 2 HP/sec and an immediate decrease", async () => {
  const s = await setup("Regen");
  await call("vm_heartbeat", hpBeatArgs(s, 40));
  await hpAnchor(s, -3);
  await call("vm_heartbeat", hpBeatArgs(s, 46));
  assert.equal((await me(s)).hp, 46);
  await call("vm_heartbeat", hpBeatArgs(s, 1));
  assert.equal((await me(s)).hp, 1);
});

test("MP-06 / SEC-10 clamps and logs an edited jump even when position is valid", async () => {
  const s = await setup("Clamped");
  await call("vm_heartbeat", hpBeatArgs(s, 35));
  await hpAnchor(s, 60);
  const args = hpBeatArgs(s, 100);
  const notices = [];
  await db.pg.exec("set client_min_messages = log");
  try {
    const keys = Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join(", ");
    const { rows } = await db.pg.query(`select vm_heartbeat(${keys}) as beat`, Object.values(args),
      { onNotice: (notice) => notices.push(notice.message) });
    assert.equal(rows[0].beat.ok, true);
  } finally {
    await db.pg.exec("reset client_min_messages");
  }
  assert.equal((await me(s)).hp, 35);
  assert.ok(notices.some((m) => m.includes("reported 100, allowed 35")), notices.join("\n"));
});

test("MP-06 counts a consumed bandage once and caps both RPCs at max HP", async () => {
  const s = await setup("Bandage");
  const beat = (hp) => call("vm_heartbeat", hpBeatArgs(s, hp));
  await beat(40);
  await hpAnchor(s, 60);
  await give(s.c.id, "cons_bandage", 2);
  const uid = (await me(s)).items.find((i) => i.def === "cons_bandage").uid;
  const use = () => call("vm_use", { ...s.p, p_char: s.c.id, p_uid: uid });
  const used = await use();
  assert.equal(used.heal, ITEMS.cons_bandage.heal);
  assert.equal(count(used.items, "cons_bandage"), 1);
  assert.equal((await me(s)).hp, 68, "the consume RPC still saves health immediately");
  await beat(68);
  assert.equal((await me(s)).hp, 68, "the next heartbeat can report the consumed heal");
  await beat(96);
  assert.equal((await me(s)).hp, 68, "reporting the same heal again cannot reuse it");
  await hpAnchor(s, -12);
  await beat(90);
  const max = (await me(s)).max_hp;
  await use();
  assert.equal((await me(s)).hp, max);
  await beat(max + 50);
  assert.equal((await me(s)).hp, max);
  await call("vm_died", s.args);
  assert.equal((await me(s)).hp, max, "wake still heals to max");
});

test("MP-06 saves bedroll healing both alone and when the shared clock does not move", async () => {
  const s = await setup("Rested");
  const rest = () => call("vm_rest", s.args);
  await assert.rejects(rest(), /bedroll/);
  const beatAtBed = (hp) => call("vm_heartbeat", { ...hpBeatArgs(s, hp), p_x: -7.4, p_z: -11.9 });
  await beatAtBed(31);
  assert.equal((await me(s)).hp, 31);
  assert.equal((await rest()).slept, true);
  assert.equal((await me(s)).hp, s.c.max_hp);
  const other = await joiner(s.w, "Guest");
  await call("vm_heartbeat", hpBeatArgs(other, 61));
  await beatAtBed(42);
  assert.equal((await me(s)).hp, 42);
  assert.equal((await rest()).slept, false);
  await beatAtBed(s.c.max_hp);
  assert.equal((await me(s)).hp, s.c.max_hp);
  const guest = await call("vm_character", { ...other.p, p_char: other.c.id });
  assert.equal(guest.hp, 61);
});

test("MP-06 a saved bedroll position does not permit healing after leaving", async () => {
  const s = await setup("LeftBedroll");
  const beat = () => call("vm_heartbeat", { ...hpBeatArgs(s, 31), p_x: -7.4, p_z: -11.9 });
  assert.equal((await beat()).ok, true);
  assert.equal((await me(s)).hp, 31);
  await call("vm_leave", s.args);
  await assert.rejects(call("vm_rest", s.args), /not active/i);
  assert.equal((await me(s)).hp, 31);
  assert.equal((await beat()).ok, true);
  await call("vm_rest", s.args);
  assert.equal((await me(s)).hp, s.c.max_hp);
});

test("MP-06 saves a full heal on level-up but not on XP within the same level", async () => {
  const s = await setup("LevelHeal");
  await call("vm_heartbeat", hpBeatArgs(s, 45));
  assert.equal((await loot(s, "w1")).level, 1);
  assert.equal((await me(s)).hp, 45);
  assert.ok((await loot(s, "knm")).level > 1);
  const c = await me(s);
  assert.equal(c.max_hp, statsFor(c.level).maxHp);
  assert.equal(c.hp, c.max_hp, "the XP-awarding RPC saves the same full heal as the client");
});

test("MP-06 migration and schema can rerun without resetting existing saved HP or its anchor", async () => {
  const { buildHp, FILE, HP_FILE } = await import("./migrations/build.mjs");
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const migration = readFileSync(HP_FILE, "utf8");
  assert.equal(migration, buildHp(schema), "run `node server/migrations/build.mjs`");
  const pg = new PGlite();
  try {
    const old = schema
      .replace(/^alter table vm_characters add column if not exists (last_hp_at|hp_heal_overflow) .*;\n/gm, "")
      .replace(/^ +(?:hp|last_hp_at|hp_heal_overflow) = case when max_hp < v_max_hp .*\n/gm, "");
    await pg.exec(old);
    await pg.exec(readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(FILE, "utf8"));
    const q = async (sql, values = []) => (await pg.query(sql, values)).rows[0];
    const secret = "before-hp-bounds-0123456789abcdef";
    const { id: playerId } = await q("select vm_register($1) as id", [secret]);
    const { c } = await q("select vm_create_character($1, $2, 'BeforeHP', '{}') as c", [playerId, secret]);
    const { w } = await q("select vm_create_world($1, $2, 'Before HP') as w", [playerId, secret]);
    const args = [playerId, secret, w.id, c.id];
    await q("select vm_enter($1, $2, $3, $4)", args);
    await q("select vm_heartbeat($1, $2, $3, $4, 1.5, -22, 0, false, 57)", args);
    const saved = () => q("select hp, last_hp_at from vm_characters where id = $1", [c.id]);
    await pg.exec(migration);
    const before = await saved();
    assert.equal(before.hp, 57);
    assert.ok(before.last_hp_at);
    await pg.exec(migration);
    await pg.exec(schema);
    await pg.exec(schema);
    assert.deepEqual(await saved(), before);
    await q("update vm_characters set last_hp_at = now() + interval '1 minute' where id = $1", [c.id]);
    const { beat } = await q("select vm_heartbeat($1, $2, $3, $4, 1.5, -22, 0, false, 100) as beat", args);
    assert.equal(beat.ok, true);
    assert.equal((await saved()).hp, 57);
  } finally {
    await pg.close();
  }
});

test("a code joins a second player into the same persistent world", async () => {
  const a = await player();
  const b = await player();
  const ca = await call("vm_create_character", { ...a, p_name: "Charlie", p_look: { body: 1, skin: 2, hair: 1, hairColor: 3, coat: 2 } });
  const cb = await call("vm_create_character", { ...b, p_name: "Brother<script>", p_look: { body: 9 } });
  assert.equal(cb.name, "Brotherscript");
  assert.equal(cb.look.body, 2);
  assert.equal(ca.weapon, "Fists");
  assert.equal(ca.level, 1);

  const w = await call("vm_create_world", { ...a, p_name: "Charlie's Realm" });
  assert.match(w.code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  const ea = await call("vm_enter", { ...a, p_world: w.id, p_char: ca.id });
  assert.equal(ea.world.code, w.code);
  await assert.rejects(call("vm_enter", { ...b, p_world: w.id, p_char: cb.id }), /code first/);
  await assert.rejects(call("vm_join", { ...b, p_code: "ZZZZZZ", p_char: cb.id }), /No world/);
  const eb = await call("vm_join", { ...b, p_code: w.code.toLowerCase().slice(0, 3) + "-" + w.code.slice(3), p_char: cb.id });
  assert.equal(eb.world.id, w.id);
  assert.equal(eb.world.members.length, 2);

  const pb = await call("vm_profile", b);
  assert.equal(pb.worlds.length, 1);
  assert.equal(pb.worlds[0].players, 2);
  assert.equal(pb.characters[0].place, "Charlie's Realm");

  // a stranger cannot act as someone else
  await assert.rejects(call("vm_profile", { p_player: a.p_player, p_secret: b.p_secret }), /Not signed in/);
  await assert.rejects(call("vm_character", { ...b, p_char: ca.id }), /not yours/);
});

test("worlds hold at most four players", async () => {
  const owner = await player();
  const c0 = await call("vm_create_character", { ...owner, p_name: "Owner", p_look: {} });
  const w = await call("vm_create_world", { ...owner, p_name: "Full" });
  await call("vm_enter", { ...owner, p_world: w.id, p_char: c0.id });
  for (let i = 0; i < 3; i++) {
    const p = await player();
    const c = await call("vm_create_character", { ...p, p_name: "P" + i, p_look: {} });
    await call("vm_join", { ...p, p_code: w.code, p_char: c.id });
  }
  const late = await player();
  const cl = await call("vm_create_character", { ...late, p_name: "Late", p_look: {} });
  await assert.rejects(call("vm_join", { ...late, p_code: w.code, p_char: cl.id }), /four players/);
});

test("gathering, crafting, loot and positions are checked by the server", async () => {
  const a = await player();
  const c = await call("vm_create_character", { ...a, p_name: "Gatherer", p_look: {} });
  const w = await call("vm_create_world", { ...a, p_name: "Rules" });
  await call("vm_enter", { ...a, p_world: w.id, p_char: c.id });
  const args = { ...a, p_world: w.id, p_char: c.id };

  // a new member is nowhere yet: the first heartbeat must be where you start, not anywhere
  let r = await call("vm_heartbeat", { ...args, p_x: 1200, p_z: 100, p_yaw: 0, p_zone: "castle", p_hp: 90, p_play: 1 });
  assert.equal(r.ok, false);
  r = await call("vm_heartbeat", { ...args, p_x: 1.5, p_z: -22, p_yaw: 0, p_zone: "over", p_hp: 90, p_play: 1 });
  assert.equal(r.ok, true);

  r = await call("vm_gather", { ...args, p_node: "flint_0" });
  assert.equal(r.item, "mat_flint");
  await assert.rejects(call("vm_gather", { ...args, p_node: "flint_0" }), /too fast/);
  await db.exec(`update vm_characters set flags = flags - 'gather_at' where id = '${c.id}'`);
  r = await call("vm_gather", { ...args, p_node: "flint_0" });
  await db.exec(`update vm_characters set flags = flags - 'gather_at' where id = '${c.id}'`);
  r = await call("vm_gather", { ...args, p_node: "flint_0" });
  assert.equal(r.node.left, 0);
  await db.exec(`update vm_characters set flags = flags - 'gather_at' where id = '${c.id}'`);
  await assert.rejects(call("vm_gather", { ...args, p_node: "flint_0" }), /spent/);
  await db.exec(`update vm_characters set flags = flags - 'gather_at' where id = '${c.id}'`);
  await assert.rejects(call("vm_gather", { ...args, p_node: "copper_0" }), /tier/);
  await assert.rejects(call("vm_gather", { ...args, p_node: "iron_0" }), /sealed/);

  await assert.rejects(call("vm_craft", { ...args, p_recipe: "recipe_stone_pick", p_station: "bench" }), /station|materials/);
  await db.exec(`update vm_characters set flags = flags - 'gather_at' where id = '${c.id}'`);
  r = await call("vm_gather", { ...args, p_node: "wood_0" });
  r = await call("vm_craft", { ...args, p_recipe: "recipe_stone_knife", p_station: "hand" });
  assert.equal(r.made, "wpn_stone_knife");
  assert.ok(r.items.some((s) => s.def === "wpn_stone_knife" && s.equipped));
  assert.equal(r.items.find((s) => s.def === "mat_flint").count, 1);
  assert.ok(!r.items.some((s) => s.def === "mat_wood"));
  await assert.rejects(call("vm_craft", { ...args, p_recipe: "recipe_stone_knife", p_station: "hand" }), /materials/);

  // a foe dies once: the second claim gets nothing; and only someone near it can claim it
  const w1 = MOB_SPAWNS.find((m) => m[0] === "w1");
  await assert.rejects(call("vm_loot", { ...args, p_mob: MOB_SPAWNS.find((m) => m[4] === "keep")[0] }), /not near you/);
  await place(c.id, w.id, "over", w1[2] + 120, w1[3]);
  await assert.rejects(call("vm_loot", { ...args, p_mob: "w1" }), /not near you/);
  await place(c.id, w.id, "over", w1[2] + 3, w1[3]);
  const first = await call("vm_loot", { ...args, p_mob: "w1" });
  assert.equal(first.dup, false);
  assert.ok(first.drops.some((d) => d.item === "mat_bone"));
  const second = await call("vm_loot", { ...args, p_mob: "w1" });
  assert.equal(second.dup, true);
  assert.equal(second.drops.length, 0);

  // teleporting is refused, walking is kept
  await place(c.id, w.id, "over", 1, -1, { ago: 1 });
  r = await call("vm_heartbeat", { ...args, p_x: 1, p_z: 2, p_yaw: 0, p_dungeon: false, p_hp: 90, p_play: 5 });
  assert.equal(r.ok, true);
  r = await call("vm_heartbeat", { ...args, p_x: 500, p_z: 500, p_yaw: 0, p_dungeon: false, p_hp: 90, p_play: 5 });
  assert.equal(r.ok, false);

  // caches open once per character per world (Phase B: and only when you stand by them)
  await assert.rejects(call("vm_member_flag", { ...args, p_flag: "chest" }), /Too far/);
  await db.exec(`update vm_members set pos_at = now() - interval '3 seconds' where character_id = '${c.id}'`);
  assert.equal((await call("vm_heartbeat", { ...args, p_x: -7, p_z: -13, p_yaw: 0, p_dungeon: false, p_hp: 90, p_play: 5 })).ok, true);
  r = await call("vm_member_flag", { ...args, p_flag: "chest" });
  assert.equal(r.drops.length, 3);
  r = await call("vm_member_flag", { ...args, p_flag: "chest" });
  assert.equal(r.drops.length, 0);
  await assert.rejects(call("vm_world_flag", { ...args, p_flag: "gate" }), /does not answer/);
});

test("Cookie has one health pool and pays each fighter exactly once", async () => {
  const a = await player();
  const b = await player();
  const ca = await call("vm_create_character", { ...a, p_name: "A", p_look: {} });
  const cb = await call("vm_create_character", { ...b, p_name: "B", p_look: {} });
  const w = await call("vm_create_world", { ...a, p_name: "Boss" });
  await call("vm_enter", { ...a, p_world: w.id, p_char: ca.id });
  await call("vm_join", { ...b, p_code: w.code, p_char: cb.id });
  assert.equal(w.cookie, false);

  // nobody can hit Cookie from outside the courtyard
  await assert.rejects(call("vm_boss_hit", { ...a, p_world: w.id, p_char: ca.id, p_heavy: true, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false }), /not within reach/);
  // waking from a fall does not let you choose the courtyard
  await call("vm_died", { ...a, p_world: w.id, p_char: ca.id });
  const woke = await call("vm_heartbeat", { ...a, p_world: w.id, p_char: ca.id, p_x: 1200, p_z: 100, p_yaw: 0, p_dungeon: true, p_hp: 100, p_play: 1 });
  assert.equal(woke.ok, false);
  for (const id of [ca.id, cb.id]) await place(id, w.id, "castle", 0, 100);
  // Ember fire needs Ember
  await assert.rejects(call("vm_boss_hit", { ...a, p_world: w.id, p_char: ca.id, p_heavy: false, p_fire: true, p_behind: false, p_perched: false, p_dizzy: false }), /Ember/);
  let hp = bossHp(BOSSES.cookie, 2);
  let turn = 0;
  let last;
  while (hp > 0 && turn < 400) {
    const who = turn % 2 ? { ...b, p_char: cb.id } : { ...a, p_char: ca.id };
    await db.exec(`delete from vm_boss_hits where character_id = '${who.p_char}'`).catch(() => {});
    last = await call("vm_boss_hit", { ...who, p_world: w.id, p_heavy: true, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false });
    assert.ok(last.hp <= hp);
    hp = last.hp;
    turn++;
  }
  assert.equal(last.dead, true);
  assert.equal(last.granted, true);
  const again = await call("vm_boss_hit", { ...a, p_world: w.id, p_char: ca.id, p_heavy: true, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false });
  assert.equal(again.dead, true);
  assert.equal(again.dealt, 0);

  for (const [who, id] of [[a, ca.id], [b, cb.id]]) {
    const c = await call("vm_character", { ...who, p_char: id });
    for (const def of ["wpn_cookie_blade", "wpn_cookie_pick", "key_cookie_core"]) {
      assert.equal(c.items.filter((s) => s.def === def).length, 1, def + " exactly once");
    }
    assert.equal(c.flags.cookie, true);
  }
  // the world remembers: the gate can now open, iron can be mined
  const flags = await call("vm_world_flag", { ...a, p_world: w.id, p_char: ca.id, p_flag: "gate" });
  assert.equal(flags.gate, true);
  await place(ca.id, w.id, "over", 0, 0);
  const r = await call("vm_gather", { ...a, p_world: w.id, p_char: ca.id, p_node: "iron_0" });
  assert.equal(r.item, "mat_iron");
});

test("an old local save imports once", async () => {
  const a = await player();
  const payload = {
    source: "slot0:Old Hero", name: "Old Hero", look: { body: 0, skin: 3, hair: 2, hairColor: 1, coat: 4 }, kills: 12, deaths: 3, time: 900,
    flags: { talked: true, ember: true, cookie: true },
    items: [{ def: "wpn_copper_sword", count: 1 }, { def: "mat_wood", count: 70 }, { def: "wpn_cookie_blade", count: 1 }, { def: "key_cookie_core", count: 1 },
      { def: "wpn_iron_sword", count: 1 }, { def: "mat_iron", count: 50 }, { def: "nope", count: 1 }],
  };
  const c1 = await call("vm_import_character", { ...a, p_payload: payload });
  const c2 = await call("vm_import_character", { ...a, p_payload: payload });
  assert.equal(c1.id, c2.id);
  assert.equal(c1.weapon, "Copper Sword");
  assert.equal(c1.mana_max, 0, "Ember is learned again in the world");
  for (const def of ["wpn_cookie_blade", "key_cookie_core", "wpn_iron_sword", "mat_iron"]) assert.ok(!c1.items.some((s) => s.def === def), def + " is not importable");
  assert.equal(c1.items.find((s) => s.def === "mat_wood").count, 20, "stacks are capped");
  assert.notEqual(c1.flags.cookie, true);
  const prof = await call("vm_profile", a);
  assert.equal(prof.characters.length, 1);
  // unsourced or odd payloads are refused; at most three imports per player, even after deleting
  await assert.rejects(call("vm_import_character", { ...a, p_payload: { name: "X" } }), /cannot be imported/);
  await call("vm_import_character", { ...a, p_payload: { ...payload, source: "slot1:B" } });
  await call("vm_import_character", { ...a, p_payload: { ...payload, source: "slot2:C" } });
  await call("vm_delete_character", { ...a, p_char: c1.id });
  await assert.rejects(call("vm_import_character", { ...a, p_payload: { ...payload, source: "slot0:Again" } }), /already brought/);
});

test("GP-mining: equipped picks work in reach, and per-character strikes pay once and regrow", async () => {
  const a = await setup("Quarrier");
  const b = await joiner(a.w, "Other Quarrier");
  const seam = SEAMS.find((s) => s.zone === "over" && s.ore === "copper");
  const other = SEAMS.find((s) => s.zone === "over" && s.ore === "stone");
  const ore = ORES[seam.ore];
  const mine = (s, p_strike = randomUUID(), p_node = seam.id) => call("vm_mine", { ...s.args, p_node, p_strike });
  const ready = () => db.pg.query("update vm_characters set flags = flags - 'mine_at' where id = $1", [a.c.id]);
  await assert.rejects(call("vm_gather", { ...a.args, p_node: seam.id }), /Nothing to gather/);
  assert.deepEqual((await mine(a, null, null)).nodes, []);
  await assert.rejects(mine(a), /Too far/);
  await place(a.c.id, a.w.id, seam.zone, seam.x, seam.z, { ago: 20 });
  await assert.rejects(mine(a), /Too far/);
  await place(a.c.id, a.w.id, seam.zone, seam.x + 4, seam.z);
  await assert.rejects(mine(a), /Too far/);
  await place(a.c.id, a.w.id, seam.zone, seam.x, seam.z);
  await give(a.c.id, "wpn_stone_pick");
  await assert.rejects(mine(a), /stronger pick/);
  await give(a.c.id, "wpn_stone_pick", 1, true);
  const first = randomUUID();
  let r = await mine(a, first);
  assert.equal(r.node.left, ore.hits - 1);
  assert.equal(r.node.regrow_at, null, "a partial crack persists until the seam is depleted");
  assert.deepEqual(r.drops, []);
  assert.equal(count(r.items, ore.item), 0);
  assert.equal((await mine(a, first)).node.left, ore.hits - 1, "immediate replay is a read, not a second strike");
  await assert.rejects(mine(a, first, other.id), /already used/);
  await assert.rejects(mine(a), /too fast/);
  assert.deepEqual((await mine(b, null, null)).nodes, []);
  const resumed = await call("vm_enter", { ...a.args });
  assert.equal(resumed.character.id, a.c.id);
  assert.equal((await mine(a, null, null)).nodes[0].left, ore.hits - 1);

  await give(a.c.id, "wpn_copper_pick", 1, true);
  await ready();
  r = await mine(a);
  assert.equal(r.node.left, ore.hits - 3, "a stronger pick chips two hits");
  assert.deepEqual(r.drops, []);
  await ready();
  const final = randomUUID();
  r = await mine(a, final);
  assert.equal(r.node.left, 0);
  assert.deepEqual(r.drops, seamDrops(seam.ore, 3));
  assert.equal(count(r.items, ore.item), ore.yield);
  const replay = await mine(a, final);
  assert.deepEqual(replay.drops, []);
  assert.equal(count(replay.items, ore.item), ore.yield);
  await ready();
  const spent = randomUUID();
  assert.equal((await mine(a, spent)).node.left, 0);
  await db.pg.query("update vm_mine_state set regrow_at = now() - interval '1 second' where character_id = $1", [a.c.id]);
  assert.equal((await mine(a, final)).node.left, ore.hits, "a replay after regrowth cannot strike the new seam");
  assert.equal((await mine(a, spent)).node.left, ore.hits, "a spent response is also idempotent");
  await ready();
  assert.equal((await mine(a)).node.left, ore.hits - 2);
});

test("GP-mining: the migration can be run twice and restores only the mining feature", async () => {
  const sql = readFileSync(new URL("./migrations/GP-mining.sql", import.meta.url), "utf8");
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const block = schema.split("-- GP-mining begin\n")[1].split("\n-- GP-mining end")[0];
  const mineDefinition = /create or replace function vm_mine\([\s\S]*?\$\$;/;
  const historicalMine = sql.match(mineDefinition)?.[0];
  assert.ok(historicalMine && mineDefinition.test(block) && sql.includes(block.replace(mineDefinition, () => historicalMine)),
    "the rest of the historical mining block still matches schema.sql");
  const pg = new PGlite();
  try {
    await pg.exec(schema.replace(block, ""));
    await assert.rejects(pg.query("select vm_mine(null, null, null, null, null, null)"), /does not exist/);
    await pg.exec(sql);
    await pg.exec(sql);
    const { rows } = await pg.query("select id, x, z, tier, hits, drops from vm_mine_defs order by id");
    // the cave seams came later, with CAVES-01.sql (checked in caves01.test.mjs); this rollout carries the rest
    const shipped = SEAMS.filter((s) => !s.zone.startsWith("cave_"));
    assert.equal(rows.length, shipped.length);
    for (const s of shipped) {
      const row = rows.find((r) => r.id === s.id);
      const d = ORES[s.ore];
      assert.ok(Math.abs(row.x - (ZONES[s.zone].ox + s.x)) < 0.002);
      assert.deepEqual([row.z, row.tier, row.hits, row.drops], [s.z, d.tier, d.hits, seamDrops(s.ore, d.tier)]);
    }
    assert.equal((await pg.query("select count(*)::int as n from vm_portals")).rows[0].n, 2);
    assert.equal((await pg.query("select count(*)::int as n from vm_zones where id = 'mine'")).rows[0].n, 1);
  } finally {
    await pg.close();
  }
});

test("the SQL grants exactly the client API", async () => {
  const { REALM_API } = await import("../src/net/api.ts");
  const rows = (await db.pg.query(`select distinct p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'vm\\_%' and has_function_privilege('public', p.oid, 'execute') is not null`)).rows;
  const all = rows.map((r) => r.proname);
  const src = (await import("node:fs")).readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const granted = JSON.parse("[" + /api text\[\] := array\[([^\]]*)\]/.exec(src)[1].replace(/'/g, '"') + "]");
  assert.deepEqual([...granted].sort(), [...REALM_API].sort());
  for (const f of REALM_API) assert.ok(all.includes(f), f + " exists");
});

test("seats free up when players leave, are removed, or delete their character", async () => {
  const owner = await player();
  const co = await call("vm_create_character", { ...owner, p_name: "Owner", p_look: {} });
  const w = await call("vm_create_world", { ...owner, p_name: "Seats" });
  await call("vm_enter", { ...owner, p_world: w.id, p_char: co.id });
  const guests = [];
  for (let i = 0; i < 4; i++) {
    const p = await player();
    const c = await call("vm_create_character", { ...p, p_name: "G" + i, p_look: {} });
    guests.push({ p, c });
  }
  for (const g of guests.slice(0, 3)) await call("vm_join", { ...g.p, p_code: w.code, p_char: g.c.id });
  await assert.rejects(call("vm_join", { ...guests[3].p, p_code: w.code, p_char: guests[3].c.id }), /four players/);
  // one leaves: the fourth gets in; the leaver's world disappears from their list
  const after = await call("vm_leave_world", { ...guests[0].p, p_world: w.id });
  assert.equal(after.worlds.length, 0);
  await call("vm_join", { ...guests[3].p, p_code: w.code, p_char: guests[3].c.id });
  await assert.rejects(call("vm_enter", { ...guests[0].p, p_world: w.id, p_char: guests[0].c.id }), /code first/);
  // the owner removes one; a deleted character frees its seat too
  await assert.rejects(call("vm_kick", { ...guests[1].p, p_world: w.id, p_name: "G2" }), /maker/);
  await call("vm_kick", { ...owner, p_world: w.id, p_name: "G1" });
  await call("vm_delete_character", { ...guests[2].p, p_char: guests[2].c.id });
  const card = (await call("vm_profile", owner)).worlds[0];
  assert.equal(card.players, 2, "owner and G3");
  // the leaver can come back with the code
  await call("vm_join", { ...guests[0].p, p_code: w.code, p_char: guests[0].c.id });
});

test("changing zone needs a door", async () => {
  const a = await player();
  const c = await call("vm_create_character", { ...a, p_name: "Walker", p_look: {} });
  const w = await call("vm_create_world", { ...a, p_name: "Doors" });
  await call("vm_enter", { ...a, p_world: w.id, p_char: c.id });
  const beat = (x, z, d) => call("vm_heartbeat", { ...a, p_world: w.id, p_char: c.id, p_x: x, p_z: z, p_yaw: 0, p_dungeon: d, p_hp: 100, p_play: 1 });
  assert.equal((await beat(0, 0, false)).ok, true);
  assert.equal((await beat(1200, 100, true)).ok, false, "no stepping from Hearthfen into the courtyard");
  assert.equal((await beat(1, 6, false)).ok, true);
  await db.exec(`update vm_members set x = 0, z = 162, pos_at = now() - interval '1 second' where character_id = '${c.id}'`);
  assert.equal((await beat(1200, 2.2, true)).ok, true, "through the castle door");
});

test("the bedroll moves the clock on only when you are alone", async () => {
  const a = await player();
  const b = await player();
  const ca = await call("vm_create_character", { ...a, p_name: "Sleeper", p_look: {} });
  const cb = await call("vm_create_character", { ...b, p_name: "Awake", p_look: {} });
  const w = await call("vm_create_world", { ...a, p_name: "Night" });
  await call("vm_enter", { ...a, p_world: w.id, p_char: ca.id });
  const rest = () => call("vm_rest", { ...a, p_world: w.id, p_char: ca.id });
  await assert.rejects(rest(), /bedroll/, "nobody has a position yet");
  await call("vm_heartbeat", { ...a, p_world: w.id, p_char: ca.id, p_x: -7, p_z: -11, p_yaw: 0, p_dungeon: false, p_hp: 100, p_play: 1 });
  await db.exec(`update vm_worlds set hour = 22, day = 3 where id = '${w.id}'`);
  const r = await rest();
  assert.equal(r.slept, true);
  assert.ok(Math.abs(r.hour - 6.6) < 0.05);
  assert.equal(r.day, 4);
  await call("vm_join", { ...b, p_code: w.code, p_char: cb.id });
  await db.exec(`update vm_worlds set hour = 23 where id = '${w.id}'`);
  const r2 = await rest();
  assert.equal(r2.slept, false, "a friend is here: the clock is shared");
  assert.ok(r2.hour >= 23);
});

test("a maker can delete a world; a guest can leave one", async () => {
  const a = await player();
  const b = await player();
  const ca = await call("vm_create_character", { ...a, p_name: "Maker", p_look: {} });
  const cb = await call("vm_create_character", { ...b, p_name: "Guest", p_look: {} });
  const ws = [];
  for (let i = 0; i < 6; i++) ws.push(await call("vm_create_world", { ...a, p_name: "W" + i }));
  await assert.rejects(call("vm_create_world", { ...a, p_name: "Seventh" }), /six worlds/);
  await call("vm_join", { ...b, p_code: ws[0].code, p_char: cb.id });
  await assert.rejects(call("vm_delete_world", { ...b, p_world: ws[0].id }), /maker/);
  const pa = await call("vm_delete_world", { ...a, p_world: ws[0].id });
  assert.equal(pa.worlds.length, 5);
  assert.equal((await call("vm_profile", b)).worlds.length, 0, "gone for the guest too");
  await assert.rejects(call("vm_join", { ...b, p_code: ws[0].code, p_char: cb.id }), /No world/);
  await assert.rejects(call("vm_enter", { ...a, p_world: ws[0].id, p_char: ca.id }), /gone/);
  await call("vm_create_world", { ...a, p_name: "Room again" });
  await call("vm_join", { ...b, p_code: ws[1].code, p_char: cb.id });
  const pb = await call("vm_leave_world", { ...b, p_world: ws[1].id });
  assert.equal(pb.worlds.length, 0);
  await assert.rejects(call("vm_leave_world", { ...a, p_world: ws[1].id }), /stays in your list/);
});

// ================================================================== Phase B

test("B1 content is seeded from the shared data, in world coordinates", async () => {
  const defs = (await db.pg.query("select id, defence, rarity, value, family from vm_item_defs")).rows;
  for (const d of Object.values(ITEMS)) {
    const r = defs.find((x) => x.id === d.id);
    assert.ok(r, d.id + " is seeded");
    assert.deepEqual([r.defence, r.rarity, r.value, r.family], [d.defence, d.rarity, d.value, d.family], d.id);
  }
  assert.equal((await one("select n from vm_recipes where id = 'recipe_stone_knife'")).n, 1, "recipes make one unless told");
  for (const s of STATIONS) {
    const r = await one("select kind, zone, x, z, r from vm_stations where id = $1", [s.id]);
    assert.deepEqual([r.kind, r.zone, r.x, r.z, r.r].map((v) => (typeof v === "number" ? Math.round(v * 10) / 10 : v)), [s.kind, s.zone, ZONES[s.zone].ox + s.x, s.z, s.r], s.id);
  }
  for (const p of PORTALS) {
    const r = await one("select from_zone, to_zone, x, z, tx, tz, flag from vm_portals where id = $1", [p.id]);
    assert.deepEqual([r.from_zone, r.to_zone, r.x, r.z, r.tx, r.tz, r.flag], [p.from, p.to, ZONES[p.from].ox + p.x, p.z, ZONES[p.to].ox + p.tx, p.tz, p.flag ?? null], p.id);
  }
  for (const s of SHRINES) {
    const r = await one("select zone, x, z from vm_shrines where id = $1", [s.id]);
    assert.deepEqual([r.zone, Math.round(r.x * 10) / 10, Math.round(r.z * 10) / 10], [s.zone, ZONES[s.zone].ox + s.x, s.z], s.id);
  }
  for (const b of Object.values(BOSSES)) {
    const r = await one("select zone, x, z, reach, hp, scale, xp, crowns, rewards, flag from vm_bosses where id = $1", [b.id]);
    assert.deepEqual([r.zone, r.x, r.z, r.reach, r.hp, r.scale, r.xp, r.crowns, r.rewards, r.flag],
      [b.zone, ZONES[b.zone].ox + b.x, b.z, b.reach, b.hp, b.scale, b.xp, b.crowns, b.rewards, b.flag], b.id);
  }
  for (const [kind, xp] of Object.entries(MOB_XP)) assert.equal((await one("select xp from vm_mob_kinds where kind = $1", [kind])).xp, xp, kind);
  for (const q of QUESTS) assert.deepEqual((await one("select def from vm_quests where id = $1", [q.id])).def, JSON.parse(JSON.stringify(q)), q.id);
  const rules = (await db.pg.query("select flag, needs_mob, needs_flag from vm_world_flag_rules")).rows;
  for (const f of WORLD_FLAGS) assert.deepEqual(rules.find((r) => r.flag === f.flag), { flag: f.flag, needs_mob: f.needsMob ?? null, needs_flag: f.needsFlag ?? null });
  const stock = await one("select price from vm_shop_stock where shop = 'hv_holt' and item = 'wpn_steel_sword'");
  assert.equal(stock.price, 320, "a listed price wins");
  assert.equal((await one("select price from vm_shop_stock where shop = 'hv_holt' and item = 'wpn_iron_sword'")).price, ITEMS.wpn_iron_sword.value, "else the item's value");
  assert.deepEqual((await one("select value from vm_config where key = 'level_xp'")).value, LEVEL_XP);
  assert.equal((await one("select value from vm_config where key = 'cookie_hp'")).value, BOSSES.cookie.hp, "cookie_hp is kept");
});

test("B2 crafting needs a station of the recipe's kind nearby, in the same zone", async () => {
  const s = await setup("Smith");
  const craft = (recipe, station = "bench") => call("vm_craft", { ...s.args, p_recipe: recipe, p_station: station });
  await give(s.c.id, "mat_flint", 9);
  await give(s.c.id, "mat_wood", 6);
  await give(s.c.id, "mat_fibre", 3);
  const bench = STATIONS.find((x) => x.id === "hf_bench");
  await assert.rejects(craft("recipe_stone_pick"), /station/, "no saved position yet");
  // out of reach (r + 8), or the right spot in the wrong zone
  await place(s.c.id, s.w.id, "over", bench.x + bench.r + 8.6, bench.z);
  await assert.rejects(craft("recipe_stone_pick"), /station/);
  await place(s.c.id, s.w.id, "castle", bench.x, bench.z);
  await assert.rejects(craft("recipe_stone_pick"), /station/);
  let me1 = await me(s);
  assert.equal(count(me1.items, "mat_flint"), 9, "a refused craft takes nothing");
  // within the bench's reach plus the slack; p_station is only a hint
  await place(s.c.id, s.w.id, "over", bench.x + bench.r + 7.5, bench.z);
  let r = await craft("recipe_stone_pick", "forge");
  assert.equal(r.made, "wpn_stone_pick");
  assert.equal(count(r.items, "mat_flint"), 6);
  // a bench recipe at a forge (Holt's, across town from the armourer's bench) is refused: the kind matters, not the hint
  const holtForge = STATIONS.find((x) => x.id === "hv_forge");
  await place(s.c.id, s.w.id, "kingdom", holtForge.x, holtForge.z);
  await assert.rejects(craft("recipe_stone_pick", "bench"), /station/);
  // Holt's smithy for steel; any forge for forge work
  await setXp(s.c.id, LEVEL_XP[6 - 1]); // steel unlocks at level 6
  await give(s.c.id, "mat_iron", 5);
  await give(s.c.id, "mat_coal", 1);
  const maraForge = STATIONS.find((x) => x.id === "hf_forge");
  await place(s.c.id, s.w.id, "over", maraForge.x, maraForge.z);
  await assert.rejects(craft("recipe_steel", "blacksmith"), /station/, "Hearthfen has no blacksmith");
  const smith = STATIONS.find((x) => x.id === "hv_smith");
  await place(s.c.id, s.w.id, "kingdom", smith.x, smith.z);
  r = await craft("recipe_steel", "blacksmith");
  assert.equal(count(r.items, "mat_steel"), 1);
  await place(s.c.id, s.w.id, "kingdom", holtForge.x, holtForge.z);
  r = await craft("recipe_iron_pick", "forge");
  assert.equal(r.made, "wpn_iron_pick");
  // a recipe can make several
  await db.exec(`insert into vm_recipes (id, out_item, station, n) values ('test_three_bandages', 'cons_bandage', 'hand', 3) on conflict (id) do update set n = 3;
                 insert into vm_recipe_inputs (recipe, item, n) values ('test_three_bandages', 'mat_fibre', 1) on conflict do nothing`);
  r = await craft("test_three_bandages", "hand");
  assert.equal(r.n, 3);
  assert.equal(count(r.items, "cons_bandage"), 3);
});

test("GP-new-items: the realm crafts and equips a Steel Pike at Holt's Smithy", async () => {
  const s = await setup("Pikemaker");
  // the pike unlocks at level 7 (GP-craft-level)
  await setXp(s.c.id, LEVEL_XP[6]);
  const smith = STATIONS.find((x) => x.id === "hv_smith");
  await place(s.c.id, s.w.id, smith.zone, smith.x, smith.z);
  await give(s.c.id, "mat_steel", 3);
  await give(s.c.id, "mat_wood", 4);
  const craft = () => call("vm_craft", { ...s.args, p_recipe: "recipe_steel_spear", p_station: "blacksmith" });
  await assert.rejects(craft(), /materials/);
  assert.equal(count((await me(s)).items, "mat_steel"), 3);
  await give(s.c.id, "mat_leather", 1);
  const result = await craft();
  assert.equal(result.made, "wpn_steel_spear");
  assert.equal(result.n, 1);
  assert.equal(result.items.find((i) => i.def === result.made)?.equipped, true);
  assert.equal(count(result.items, "mat_steel"), 0);
  assert.equal(count(result.items, "mat_wood"), 1);
  assert.equal(count(result.items, "mat_leather"), 0);
});

test("B3 zones change only through an open door near where you last stood", async () => {
  const s = await setup("Traveller");
  assert.equal(s.entered.member.zone, "over");
  const beat = (zone, x, z, extra = {}) =>
    call("vm_heartbeat", { ...s.args, p_x: ZONES[zone].ox + x, p_z: z, p_yaw: 0, p_hp: 100, p_play: 1, p_zone: zone, ...extra });
  const portal = (id) => PORTALS.find((p) => p.id === id);
  const member = () => one("select zone, dungeon, x, z from vm_members where character_id = $1", [s.c.id]);
  // no saved position yet (first entry): only at a place you could wake, never deep in a zone
  let r = await beat("hunt", 0, -100);
  assert.equal(r.ok, false);
  const kennelDoor = portal("hunt_kennel");
  assert.equal((await beat("hunt", kennelDoor.x, kennelDoor.z - 2)).ok, false, "the kennel door, but nobody opened the way to Blackwood");
  await db.exec(`update vm_worlds set flags = flags || '{"gate": true}' where id = '${s.w.id}'`);
  r = await beat("hunt", kennelDoor.x, kennelDoor.z - 2);
  assert.equal(r.ok, true, "the kennel door once the road is open");
  assert.equal(r.zone, "hunt");
  await db.exec(`update vm_worlds set flags = flags - 'gate' where id = '${s.w.id}'`);
  // no stepping into another zone away from a door
  r = await beat("kingdom", 60, 152);
  assert.equal(r.ok, false);
  assert.equal(r.zone, "hunt");
  // through the door, from where you stood by it
  const hk = portal("hunt_kingdom");
  await place(s.c.id, s.w.id, "hunt", hk.x, hk.z + 5, { ago: 1 });
  r = await beat("kingdom", hk.tx, hk.tz);
  assert.equal(r.ok, true);
  assert.equal((await member()).zone, "kingdom");
  // the door must be near the LAST SAVED position: r + 12 + 9.5 * min(seconds since, 6)
  const ko = portal("kingdom_over");
  await place(s.c.id, s.w.id, "kingdom", ko.x + ko.r + 12 + 20, ko.z);
  assert.equal((await beat("over", ko.tx, ko.tz)).ok, false);
  await place(s.c.id, s.w.id, "kingdom", ko.x + ko.r + 12 + 20, ko.z, { ago: 10 });
  assert.equal((await beat("over", ko.tx, ko.tz)).ok, true, "an older save allows a longer walk to the door");
  // a shut door stays shut: the Kingsroad barricade opens with the Green Gate
  const ok = portal("over_kingdom");
  await place(s.c.id, s.w.id, "over", ok.x - 2, ok.z, { ago: 1 });
  assert.equal((await beat("kingdom", ok.tx, ok.tz)).ok, false);
  await db.exec(`update vm_worlds set flags = flags || '{"gate": true}' where id = '${s.w.id}'`);
  assert.equal((await beat("kingdom", ok.tx, ok.tz)).ok, true);
  // a door to somewhere else does not count (the castle door does not lead to the kingdom)
  const oc = portal("over_castle");
  await place(s.c.id, s.w.id, "over", oc.x, oc.z, { ago: 1 });
  assert.equal((await beat("kingdom", 0, 0)).ok, false);
  // within a zone, the speed check
  await place(s.c.id, s.w.id, "over", 0, 0);
  assert.equal((await beat("over", 3, 0)).ok, true);
  assert.equal((await beat("over", 150, 0)).ok, false);
  // a position must lie in the zone it claims, and the zone must exist
  assert.equal((await beat("over", 1200, 100)).ok, false, "castle coordinates are not the overworld");
  r = await call("vm_heartbeat", { ...s.args, p_x: 0, p_z: 0, p_yaw: 0, p_hp: 100, p_play: 1, p_zone: "moon" });
  assert.equal(r.ok, false);
  // dying clears the position: you wake at a shrine, a dungeon's front door or the bedroll,
  // and the old dungeon column follows the zone
  await call("vm_died", s.args);
  assert.equal((await beat("castle", 0, 4)).ok, false, "not inside the castle");
  assert.equal((await beat("over", 60, 60)).ok, false, "not in the middle of the forest");
  const oc2 = portal("over_castle");
  assert.equal((await beat("over", oc2.x, oc2.z - 2.5)).ok, true, "at the castle's front door");
  await place(s.c.id, s.w.id, "over", oc2.x, oc2.z, { ago: 1 });
  assert.equal((await beat("castle", oc2.tx, oc2.tz)).ok, true);
  let m = await member();
  assert.equal(m.zone, "castle");
  assert.equal(m.dungeon, true);
  // older clients send p_dungeon and no p_zone
  r = await call("vm_heartbeat", { ...s.args, p_x: 1201, p_z: 5, p_yaw: 0, p_dungeon: true, p_hp: 100, p_play: 1 });
  assert.equal(r.ok, true);
  assert.equal(r.zone, "castle");
  // entering reports the zone
  const again = await call("vm_enter", { ...s.p, p_world: s.w.id, p_char: s.c.id });
  assert.equal(again.member.zone, "castle");
  assert.equal(again.member.dungeon, true);
  // back out of the castle door; the dungeon column follows
  const co = portal("castle_over");
  await place(s.c.id, s.w.id, "castle", co.x, co.z, { ago: 1 });
  assert.equal((await beat("over", co.tx, co.tz)).ok, true);
  m = await member();
  assert.equal(m.dungeon, false);
});

test("B4 experience: each kill pays its worth once, and levels raise health and breath", async () => {
  const s = await setup("Learner");
  let c = await me(s);
  assert.deepEqual([c.xp, c.level, c.xp_lo, c.xp_hi, c.crowns], [0, 1, 0, LEVEL_XP[1], 0]);
  assert.deepEqual(c.kill_counts, {});
  assert.deepEqual(c.quests, {});
  let r = await loot(s, "w1");
  assert.equal(r.dup, false);
  assert.equal(r.xp_gained, MOB_XP.wolf);
  assert.equal(r.level, 1);
  r = await loot(s, "w1");
  assert.equal(r.dup, true);
  assert.equal(r.xp_gained, 0, "a dead foe pays nothing twice");
  c = await me(s);
  assert.equal(c.xp, MOB_XP.wolf);
  assert.deepEqual(c.kill_counts, { wolf: 1 });
  // Ember: breath by level
  await give(s.c.id, "wpn_iron_spear");
  c = await call("vm_char_flag", { ...s.p, p_char: s.c.id, p_flag: "ember" });
  assert.equal(c.mana_max, statsFor(1).mana);
  // the kennelmaster is worth a level, never comes back, and crowns are ordinary drops
  r = await loot(s, "knm");
  const xp = MOB_XP.wolf + MOB_XP.kennelmaster;
  assert.equal(r.level, levelOf(xp));
  assert.ok(r.drops.some((d) => d.item === "coin_crown"));
  assert.equal(r.crowns, count(r.items, "coin_crown"));
  c = await me(s);
  assert.deepEqual([c.xp, c.level, c.xp_lo, c.xp_hi], [xp, levelOf(xp), LEVEL_XP[levelOf(xp) - 1], LEVEL_XP[levelOf(xp)]]);
  assert.equal(c.max_hp, statsFor(c.level).maxHp);
  assert.equal(c.mana_max, statsFor(c.level).mana);
  assert.equal(c.crowns, count(c.items, "coin_crown"));
  assert.deepEqual(c.kill_counts, { wolf: 1, kennelmaster: 1 });
  const dead = (await one("select dead_mobs from vm_worlds where id = $1", [s.w.id])).dead_mobs;
  assert.equal(dead.knm, null, "the kennelmaster stays dead");
  assert.equal(typeof dead.w1, "string", "wolves come back");
  // who comes back is decided by the zone (indoor or not) and the kind
  const spawns = (await db.pg.query("select key, zone, respawns from vm_mob_spawns")).rows;
  for (const [key, kind, , , zone] of MOB_SPAWNS) {
    const row = spawns.find((x) => x.key === key);
    assert.equal(row.zone, zone, key);
    assert.equal(row.respawns, !ZONES[zone].indoor && kind !== "soldier" && kind !== "kennelmaster", key);
  }
  // the server's level table agrees with the client's
  for (const t of LEVEL_XP) {
    for (const v of [t - 1, t, t + 1]) if (v >= 0) assert.equal((await one("select vm_level_of($1) as l", [v])).l, levelOf(v), "xp " + v);
  }
  // the cap
  await setXp(s.c.id, LEVEL_XP[LEVEL_XP.length - 1] + 5000);
  c = await me(s);
  assert.equal(c.level, LEVEL_CAP);
  assert.equal(c.xp_lo, c.xp_hi);
  assert.equal(c.max_hp, statsFor(LEVEL_CAP).maxHp);
  assert.equal(c.mana_max, statsFor(LEVEL_CAP).mana);
});

test("B5 bosses: the arena, damage by level, health by fighters, rewards once to fighters and witnesses", async () => {
  const boe = BOSSES.boe;
  const a = await setup("Hunter");
  for (const b of Object.values(BOSSES)) assert.deepEqual(a.entered.world.boss[b.id], { hp: b.hp, max: b.hp, dead: false, fight: 1 }, b.id);
  const b = await joiner(a.w, "Witness");
  const c = await joiner(a.w, "Wanderer");
  const d = await joiner(a.w, "Bystander");
  assert.equal(d.joined.member.zone, "over", "joining reports the zone");
  const hit = (who, o = {}) =>
    call("vm_boss_hit", { ...who.args, p_heavy: false, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false, p_boss: "boe", ...o });
  const at = (who, dx, dz) => place(who.c.id, a.w.id, "kennel", boe.x + dx, boe.z + dz);
  // only from the arena: the right spot in the wrong zone, out of reach, or a stale save are refused
  await place(a.c.id, a.w.id, "castle", boe.x, boe.z);
  await assert.rejects(hit(a), /not within reach/);
  await at(a, 0, -boe.reach - 1);
  await assert.rejects(hit(a), /not within reach/);
  await at(a, 0, -boe.reach + 1);
  await db.exec(`update vm_members set last_seen = now() - interval '30 seconds' where character_id = '${a.c.id}'`);
  await assert.rejects(hit(a), /not within reach/);
  await at(a, 3, 0);
  await assert.rejects(hit(a, { p_boss: "nobody" }), /Unknown foe/);
  // Ember is priced by level, throttled, and the Black Knight's set adds 15%
  await assert.rejects(hit(a, { p_fire: true }), /Ember/);
  await db.exec(`update vm_characters set mana_max = 30 where id = '${a.c.id}'`);
  let r = await hit(a, { p_fire: true });
  assert.equal(r.boss, "boe");
  assert.equal(r.dealt, 21);
  assert.equal(r.hp, boe.hp - 21);
  r = await hit(a, { p_fire: true });
  assert.equal(r.throttled, true);
  assert.equal(r.dealt, 0);
  await cool(a.c.id);
  await setXp(a.c.id, LEVEL_XP[10]);
  r = await hit(a, { p_fire: true });
  assert.equal(r.dealt, Math.round(21 * statsFor(11).power));
  for (const slot of ["head", "chest", "hands", "legs", "feet"]) await give(a.c.id, "arm_bk_" + slot, 1, true);
  await cool(a.c.id);
  r = await hit(a, { p_fire: true });
  assert.equal(r.dealt, Math.round(21 * statsFor(11).power * 1.15));
  await cool(a.c.id);
  r = await hit(a, { p_fire: true, p_dizzy: true });
  assert.equal(r.dealt, Math.round(21 * statsFor(11).power * 1.3 * 1.15), "a dizzy foe takes 30% more");
  // a weapon swing: fists, by level and set, within the random spread
  await cool(a.c.id);
  r = await hit(a);
  const base = ITEMS.wpn_fists.damage * statsFor(11).power * 1.15;
  assert.ok(r.dealt >= Math.floor(base * 0.92) && r.dealt <= Math.ceil(base * 1.08), "fists dealt " + r.dealt);
  // a fight still being fought is not reset
  let boss = await call("vm_boss_reset", { ...a.args, p_boss: "boe" });
  assert.equal(boss.boe.fight, 1);
  // once quiet, it restarts sized to the fighters standing in the arena: four here...
  await at(b, 5, 5);
  await at(c, -2, 0);
  await at(d, 0, 8);
  await db.exec(`update vm_boss_hits set at = at - interval '20 seconds' where world_id = '${a.w.id}'`);
  boss = await call("vm_boss_reset", { ...a.args, p_boss: "boe" });
  assert.deepEqual(noRoster(boss.boe), { hp: bossHp(boe, 4), max: bossHp(boe, 4), dead: false, fight: 2 });
  // ...then two (c and d walk off); and an empty arena counts as one
  await at(c, 0, -80);
  await at(d, 0, -60);
  boss = await call("vm_boss_reset", { ...a.args, p_boss: "boe" });
  assert.deepEqual(noRoster(boss.boe), { hp: bossHp(boe, 2), max: bossHp(boe, 2), dead: false, fight: 3 });
  boss = await call("vm_boss_reset", { ...a.args });
  assert.deepEqual(noRoster(boss.cookie), { hp: bossHp(BOSSES.cookie, 1), max: bossHp(BOSSES.cookie, 1), dead: false, fight: 2 }, "p_boss defaults to Cookie");
  // fight 3: c lands a blow and walks away; d never swings and stands far off; b watches from the arena
  await at(c, -2, 0);
  r = await hit(c);
  assert.ok(r.dealt > 0);
  await at(c, 0, -80);
  const before = { a: await me(a), b: await me(b), c: await me(c), d: await me(d) };
  await db.exec(`update vm_worlds set boss = jsonb_set(boss, '{boe,hp}', '2') where id = '${a.w.id}'`);
  await cool(a.c.id);
  r = await hit(a);
  assert.equal(r.dead, true);
  assert.equal(r.granted, true);
  assert.equal(r.character.flags.boe, true);
  const flags = (await one("select flags from vm_worlds where id = $1", [a.w.id])).flags;
  assert.equal(flags[boe.flag], true);
  for (const who of ["a", "b", "c"]) {
    const s = { a, b, c }[who];
    const now = await me(s);
    for (const [item, n] of boe.rewards) assert.equal(count(now.items, item), count(before[who].items, item) + n, who + " " + item);
    assert.equal(now.crowns, before[who].crowns + boe.crowns, who + " crowns");
    assert.equal(now.xp, before[who].xp + boe.xp, who + " xp");
    assert.equal(now.flags.boe, true, who + " flag");
    assert.equal(now.max_hp, statsFor(now.level).maxHp, who + " health follows the level");
    assert.equal(now.mana_max, who === "a" ? statsFor(now.level).mana : 0, who + " breath only with Ember");
  }
  const dn = await me(d);
  assert.deepEqual([dn.xp, dn.crowns, count(dn.items, "wpn_smacko"), dn.flags.boe], [0, 0, 0, undefined], "far off and never swung: nothing");
  // exactly once: the dead stay dead, and even a new fight pays nobody twice
  r = await hit(b);
  assert.equal(r.dead, true);
  assert.equal(r.dealt, 0);
  boss = await call("vm_boss_reset", { ...a.args, p_boss: "boe" });
  assert.equal(boss.boe.dead, true);
  const paid = { a: await me(a), b: await me(b) };
  await db.exec(`update vm_worlds set boss = jsonb_set(boss, '{boe}', '{"hp": 1, "max": 520, "dead": false, "fight": 9}') where id = '${a.w.id}'`);
  await cool(a.c.id);
  r = await hit(a);
  assert.equal(r.dead, true);
  for (const who of ["a", "b"]) {
    const now = await me({ a, b }[who]);
    assert.deepEqual([now.xp, now.crowns, now.items.length, count(now.items, "mat_boe_fang")],
      [paid[who].xp, paid[who].crowns, paid[who].items.length, count(paid[who].items, "mat_boe_fang")], who + " paid once");
  }
  assert.equal((await one("select count(*)::int as n from vm_grants where world_id = $1 and boss = 'boe'", [a.w.id])).n, 3);
});

test("B6 shops: buy at the counter for crowns, sell from an exact stack, nothing free and nothing twice", async () => {
  const s = await setup("Shopper");
  const corrin = { zone: "over", x: 4.6, z: -4.2 };
  const buy = (item, n, shop = "hf_corrin") => call("vm_buy", { ...s.args, p_shop: shop, p_item: item, p_n: n });
  const sell = (uid, n, shop = "hf_corrin") => call("vm_sell", { ...s.args, p_shop: shop, p_uid: uid, p_n: n });
  await assert.rejects(buy("cons_bandage", 1), /counter/, "no saved position");
  await place(s.c.id, s.w.id, "over", corrin.x + 14.5, corrin.z);
  await assert.rejects(buy("cons_bandage", 1), /counter/);
  await place(s.c.id, s.w.id, "castle", corrin.x, corrin.z);
  await assert.rejects(buy("cons_bandage", 1), /counter/, "same spot, wrong zone");
  await place(s.c.id, s.w.id, "over", corrin.x + 13.5, corrin.z);
  await assert.rejects(buy("cons_bandage", 1), /cannot afford/);
  let c = await me(s);
  assert.equal(count(c.items, "cons_bandage"), 0, "no crowns, no bandage");
  await give(s.c.id, "coin_crown", 100);
  let r = await buy("cons_bandage", 3);
  assert.equal(r.crowns, 100 - 3 * ITEMS.cons_bandage.value);
  assert.equal(count(r.items, "cons_bandage"), 3);
  await assert.rejects(buy("cons_bandage", 0), /between 1 and 20/);
  await assert.rejects(buy("cons_bandage", 21), /between 1 and 20/);
  await assert.rejects(buy("mat_iron", 1), /Not for sale/);
  await assert.rejects(buy("cons_bandage", 1, "nowhere"), /No such shop/);
  // short by a crown buys nothing
  await assert.rejects(buy("wpn_stone_pick", 20), /cannot afford/);
  c = await me(s);
  assert.equal(c.crowns, 82);
  assert.equal(count(c.items, "wpn_stone_pick"), 0);
  // a listed price beats the item's value
  await place(s.c.id, s.w.id, "kingdom", -6, 6);
  r = await buy("mat_wheat", 5, "hv_market");
  assert.equal(r.crowns, 82 - 10);
  // selling: 30% of value (rounded down), from the stack named
  await place(s.c.id, s.w.id, "over", corrin.x, corrin.z);
  const bandage = r.items.find((x) => x.def === "cons_bandage");
  r = await sell(bandage.uid, 1);
  assert.equal(r.crowns, 72 + Math.floor(ITEMS.cons_bandage.value * 0.3));
  assert.equal(r.items.find((x) => x.uid === bandage.uid).count, 2);
  await assert.rejects(sell(bandage.uid, 3), /that many/);
  await assert.rejects(sell(bandage.uid, 0), /that many/);
  await assert.rejects(sell("nope", 1), /do not have that/);
  const cloth = r.items.find((x) => x.def === "arm_cloth");
  await assert.rejects(sell(cloth.uid, 1), /Not worth a crown/, "nothing worth less than a crown is bought (no free crowns)");
  // not soulbound, not keys, not coin, and not at a shop that does not buy
  await give(s.c.id, "wpn_cookie_blade");
  await give(s.c.id, "key_red_collar");
  c = await me(s);
  for (const def of ["wpn_cookie_blade", "key_red_collar", "coin_crown"]) {
    await assert.rejects(sell(c.items.find((x) => x.def === def).uid, 1), /will not buy/, def);
  }
  await place(s.c.id, s.w.id, "kingdom", 18, 16);
  await assert.rejects(sell(bandage.uid, 1, "hv_ox"), /do not buy/);
  // two stacks of iron: selling from the second leaves the first alone; the emptied stack is gone
  await place(s.c.id, s.w.id, "over", corrin.x, corrin.z);
  await give(s.c.id, "mat_iron", 120);
  c = await me(s);
  const irons = c.items.filter((x) => x.def === "mat_iron");
  assert.deepEqual(irons.map((x) => x.count), [99, 21]);
  const crowns0 = c.crowns;
  r = await sell(irons[1].uid, 21);
  const each = Math.floor(ITEMS.mat_iron.value * 0.3);
  assert.equal(r.crowns, crowns0 + 21 * each);
  assert.deepEqual(r.items.filter((x) => x.def === "mat_iron").map((x) => [x.uid, x.count]), [[irons[0].uid, 99]]);
  // a double tap sells once
  const twice = await Promise.allSettled([sell(irons[0].uid, 99), sell(irons[0].uid, 99)]);
  assert.deepEqual(twice.map((t) => t.status).sort(), ["fulfilled", "rejected"]);
  c = await me(s);
  assert.equal(c.crowns, crowns0 + (21 + 99) * each);
  assert.equal(count(c.items, "mat_iron"), 0);
  // selling the weapon in your hand leaves you with fists
  await give(s.c.id, "wpn_iron_sword", 1, true);
  c = await me(s);
  assert.equal(c.weapon, "Iron Sword");
  r = await sell(c.items.find((x) => x.def === "wpn_iron_sword").uid, 1);
  assert.equal(r.crowns, c.crowns + Math.floor(ITEMS.wpn_iron_sword.value * 0.3));
  assert.equal((await me(s)).weapon, "Fists");
});

test("B7 quests: start rules, steps checked by the server, rewards paid exactly once", async () => {
  const s = await setup("Quester");
  const quest = (id, op) => call("vm_quest", { ...s.args, p_quest: id, p_op: op });
  const charFlag = (f) => call("vm_char_flag", { ...s.p, p_char: s.c.id, p_flag: f });
  await assert.rejects(quest("q_nope", "start"), /Unknown quest/);
  await assert.rejects(quest("q_bell", "dance"), /Unknown quest action/);
  await assert.rejects(quest("q_bell", "step"), /do not have that quest/);
  await assert.rejects(quest("q_cookie", "start"), /another quest comes first/);
  // the Bell Rang: cflag, have (any edge), cflag
  let r = await quest("q_bell", "start");
  assert.deepEqual(r.quests.q_bell, { s: 0, b: 0, done: false });
  await assert.rejects(quest("q_bell", "start"), /already have/);
  await assert.rejects(quest("q_bell", "step"), (e) => e.message === "not yet");
  await charFlag("talked");
  r = await quest("q_bell", "step");
  assert.equal(r.step, 1);
  await assert.rejects(quest("q_bell", "step"), /not yet/);
  await give(s.c.id, "wpn_iron_axe");
  r = await quest("q_bell", "step");
  assert.equal(r.step, 2);
  assert.equal(count(r.items, "wpn_iron_axe"), 1, "'have' takes nothing");
  await assert.rejects(quest("q_bell", "step"), /not yet/);
  await charFlag("ember");
  const pre = await me(s);
  r = await quest("q_bell", "step");
  const bell = QUESTS.find((q) => q.id === "q_bell").rewards;
  assert.equal(r.done, true);
  assert.equal(r.xp, pre.xp + bell.xp);
  assert.equal(r.xp_gained, bell.xp);
  assert.equal(r.crowns, pre.crowns + bell.crowns);
  assert.equal(r.level, levelOf(r.xp));
  await assert.rejects(quest("q_bell", "step"), /done/);
  await assert.rejects(quest("q_bell", "start"), /already have/);
  assert.equal((await me(s)).xp, r.xp, "paid once");
  // Wolves at Dusk: kills count from the moment the step begins
  await loot(s, "w1");
  r = await quest("q_wolves", "start");
  assert.equal(r.quests.q_wolves.b, 1);
  await assert.rejects(quest("q_wolves", "step"), /not yet/);
  for (const k of ["w2", "w3", "w4", "w5"]) await loot(s, k);
  await assert.rejects(quest("q_wolves", "step"), /not yet/, "four is not five");
  await loot(s, "w6");
  r = await quest("q_wolves", "step");
  assert.equal(r.step, 1);
  const leather = count(r.items, "mat_leather");
  await place(s.c.id, s.w.id, "over", -1.8, 27.5);
  r = await quest("q_wolves", "step");
  assert.equal(r.done, true);
  assert.equal(count(r.items, "mat_leather"), leather + 2);
  // Smoke and Bees: 'give' takes the items, and only when all are there
  r = await quest("q_penn", "start");
  await give(s.c.id, "mat_fibre", 3);
  await assert.rejects(quest("q_penn", "step"), /not yet/);
  assert.equal(count((await me(s)).items, "mat_fibre"), 3);
  await give(s.c.id, "mat_fibre", 1);
  r = await quest("q_penn", "step");
  assert.equal(r.done, true);
  assert.equal(count(r.items, "mat_fibre"), 0);
  // Caller Cookie: reach (a zone), flags, then the boss; a veteran's later step carries them past the rest
  r = await quest("q_cookie", "start");
  await assert.rejects(quest("q_cookie", "step"), /not yet/, "not in the castle");
  await place(s.c.id, s.w.id, "castle", 0, 10);
  r = await quest("q_cookie", "step");
  assert.equal(r.step, 1);
  await assert.rejects(quest("q_cookie", "step"), /not yet/);
  await call("vm_world_flag", { ...s.args, p_flag: "slab" });
  r = await quest("q_cookie", "step");
  assert.equal(r.step, 2);
  await assert.rejects(quest("q_cookie", "step"), /not yet/, "the rocking horse still rocks");
  await db.exec(`insert into vm_grants (world_id, boss, character_id) values ('${s.w.id}', 'cookie', '${s.c.id}')`);
  r = await quest("q_cookie", "step");
  assert.equal(r.step, 3, "already paid for Cookie here: the horse no longer matters");
  r = await quest("q_cookie", "step");
  assert.equal(r.done, true);
});

test("B8 quests: reach with a radius, level steps, skip-ahead, start flags, double taps", async () => {
  const s = await setup("Wayfarer");
  const quest = (id, op) => call("vm_quest", { ...s.args, p_quest: id, p_op: op });
  const define = (id, steps, extra = {}) =>
    db.pg.query("insert into vm_quests (id, def) values ($1, $2::jsonb) on conflict (id) do update set def = excluded.def",
      [id, JSON.stringify({ id, name: id, requires: [], level: 1, steps, rewards: { xp: 0, crowns: 0, items: [] }, ...extra })]);
  // reach within r + 8 of a point in the zone (the beacon on the Kingdom's hill)
  const beacon = QUESTS.find((q) => q.id === "q_patrol").steps[0];
  await define("t_reach", [beacon]);
  await quest("t_reach", "start");
  await place(s.c.id, s.w.id, "kingdom", beacon.x + beacon.r + 8.5, beacon.z);
  await assert.rejects(quest("t_reach", "step"), /not yet/);
  await place(s.c.id, s.w.id, "hunt", beacon.x, beacon.z);
  await assert.rejects(quest("t_reach", "step"), /not yet/, "the right spot in the wrong zone");
  await place(s.c.id, s.w.id, "kingdom", beacon.x + beacon.r + 7.5, beacon.z);
  assert.equal((await quest("t_reach", "step")).done, true);
  // level, and a later level step lets you past an earlier one
  await define("t_level", [{ k: "kill", kind: "wolf", n: 99 }, { k: "level", n: 3 }], { rewards: { xp: 5, crowns: 0, items: [] } });
  await quest("t_level", "start");
  await assert.rejects(quest("t_level", "step"), /not yet/);
  await setXp(s.c.id, LEVEL_XP[2]);
  assert.equal((await quest("t_level", "step")).step, 1, "level 3 skips the 99 wolves");
  const done = await quest("t_level", "step");
  assert.equal(done.done, true);
  assert.equal(done.xp, LEVEL_XP[2] + 5);
  // a '|' list wants n of any ONE of its items (as the client judges it); a 'give' passed by skip-ahead takes nothing
  await define("t_give", [{ k: "give", item: "mat_bone|mat_leather", n: 3 }, { k: "give", item: "mat_stone", n: 1 }, { k: "cflag", flag: "voss" }]);
  await give(s.c.id, "mat_bone", 2);
  await give(s.c.id, "mat_leather", 2);
  await give(s.c.id, "mat_stone", 2);
  await quest("t_give", "start");
  await assert.rejects(quest("t_give", "step"), /not yet/, "two bone and two leather are not three of either");
  await give(s.c.id, "mat_leather", 3);
  let r = await quest("t_give", "step");
  assert.deepEqual([count(r.items, "mat_bone"), count(r.items, "mat_leather")], [2, 2]);
  await call("vm_char_flag", { ...s.p, p_char: s.c.id, p_flag: "voss" });
  r = await quest("t_give", "step");
  assert.equal(count(r.items, "mat_stone"), 2, "skipped, not taken");
  // a start flag: the Castellan's writ opens the causeway (which nobody can open by hand)
  await assert.rejects(call("vm_world_flag", { ...s.args, p_flag: "causeway" }), /not yours/);
  await db.exec(`update vm_characters set quests = quests || '{"q_collar": {"s": 5, "b": 0, "done": true}}' where id = '${s.c.id}'`);
  await assert.rejects(quest("q_causeway", "start"), /another quest comes first/);
  await db.exec(`update vm_characters set quests = quests || '{"q_oath": {"s": 2, "b": 0, "done": true}}' where id = '${s.c.id}'`);
  await setXp(s.c.id, LEVEL_XP[6]);
  r = await quest("q_causeway", "start"); // the main road advises level 8 and does not refuse (CP-08)
  assert.equal(r.warn, true);
  assert.equal(r.quests.q_causeway.s, 0);
  assert.equal((await one("select flags from vm_worlds where id = $1", [s.w.id])).flags.causeway, true);
  // the kill baseline is taken when a kill step begins, not when the quest starts
  await place(s.c.id, s.w.id, "mire", 0, 140);
  await quest("q_causeway", "step");
  await place(s.c.id, s.w.id, "mire", -46.6, 64);
  await quest("q_causeway", "step");
  await give(s.c.id, "herb_rotcap", 3);
  await loot(s, "md1");
  r = await quest("q_causeway", "step");
  assert.equal(r.quests.q_causeway.s, 3);
  assert.equal(r.quests.q_causeway.b, 1, "the drowned laid to rest before this step do not count");
  // a double tap on the last step pays once
  await define("t_tap", [{ k: "talk", npc: "x" }], { rewards: { xp: 0, crowns: 50, items: [["mat_bone", 2]] } });
  await quest("t_tap", "start");
  const c0 = await me(s);
  const taps = await Promise.allSettled([quest("t_tap", "step"), quest("t_tap", "step")]);
  assert.deepEqual(taps.map((t) => t.status).sort(), ["fulfilled", "rejected"]);
  const c1 = await me(s);
  assert.equal(c1.crowns, c0.crowns + 50);
  assert.equal(count(c1.items, "mat_bone"), count(c0.items, "mat_bone") + 2);
});

test("B8b quests: a talk step needs standing by the NPC", async () => {
  const s = await setup("Listener");
  const quest = (op) => call("vm_quest", { ...s.args, p_quest: "t_talk", p_op: op });
  const define = (npc) => db.pg.query("insert into vm_quests (id, def) values ('t_talk', $1::jsonb) on conflict (id) do update set def = excluded.def",
    [JSON.stringify({ id: "t_talk", name: "t_talk", requires: [], level: 1, steps: [{ k: "talk", npc }], rewards: { xp: 0, crowns: 0, items: [] } })]);
  await define("sera");
  await quest("start");
  await place(s.c.id, s.w.id, "over", 40, 60);
  await assert.rejects(quest("step"), /not yet/, "far away");
  await place(s.c.id, s.w.id, "kingdom", -1.8, 27.5);
  await assert.rejects(quest("step"), /not yet/, "the right spot in the wrong zone");
  await place(s.c.id, s.w.id, "over", -1.8, 27.5);
  await db.exec(`update vm_members set last_seen = now() - interval '5 minutes' where character_id = '${s.c.id}'`);
  await assert.rejects(quest("step"), /not yet/, "a stale position");
  // mid-leg between Edda's stops (10.8,17.2) and (-1.4,-3.2): 11.9 from both, on the path
  await define("v2");
  await db.exec(`update vm_characters set quests = quests - 't_talk' where id = '${s.c.id}'`);
  await quest("start");
  await place(s.c.id, s.w.id, "over", 4.7, 7);
  assert.equal((await quest("step")).done, true);
  await define("sera");
  await db.exec(`update vm_characters set quests = quests - 't_talk' where id = '${s.c.id}'`);
  for (const [x, z] of [[-1.8, 27.5], [-8.5, 20.5]]) {
    await quest("start");
    await place(s.c.id, s.w.id, "over", x, z);
    assert.equal((await quest("step")).done, true);
    await db.exec(`update vm_characters set quests = quests - 't_talk' where id = '${s.c.id}'`);
  }
  await define("x");
  await quest("start");
  await place(s.c.id, s.w.id, "over", 40, 60);
  assert.equal((await quest("step")).done, true, "an NPC with no patrol is not checked");
});

test("shrine rest heals on every visit, for known and newly found shrines, and needs standing by it", async () => {
  const s = await setup("Pilgrim2");
  const rest = (id) => call("vm_shrine_rest", { ...s.args, p_shrine: id });
  const max = s.c.max_hp;
  const hv = SHRINES.find((x) => x.id === "harrenvale");
  const beatAt = (zone, x, z, hp) => call("vm_heartbeat", { ...s.args, p_x: ZONES[zone].ox + x, p_z: z, p_yaw: 0, p_hp: hp, p_play: 1, p_zone: zone });
  await assert.rejects(rest("nowhere"), /Unknown shrine/);
  await assert.rejects(rest("harrenvale"), /Too far/, "no saved position");
  await place(s.c.id, s.w.id, "over", hv.x, hv.z);
  await assert.rejects(rest("harrenvale"), /Too far/, "right spot, wrong zone");
  await place(s.c.id, s.w.id, "kingdom", hv.x + 20, hv.z);
  await assert.rejects(rest("harrenvale"), /Too far/);
  // newly found: not yet flagged, still heals, and the discovery flag still lands
  await place(s.c.id, s.w.id, "kingdom", hv.x + 3, hv.z);
  await db.exec(`update vm_characters set hp = 20, last_hp_at = clock_timestamp() where id = '${s.c.id}'`);
  assert.equal((await rest("harrenvale")).hp, max);
  assert.equal((await me(s)).hp, max);
  assert.equal((await call("vm_member_flag", { ...s.args, p_flag: "sh_harrenvale" })).flags.sh_harrenvale, true);
  assert.equal((await beatAt("kingdom", hv.x + 3, hv.z, max)).ok, true);
  assert.equal((await me(s)).hp, max, "the next heartbeat keeps the heal");
  // known shrine, repeat visits heal again
  for (const hp of [35, 12]) {
    await db.exec(`update vm_characters set hp = ${hp}, last_hp_at = clock_timestamp() where id = '${s.c.id}'`);
    await rest("harrenvale");
    assert.equal((await me(s)).hp, max);
  }
  // the Hearthfen shrine is known to everyone
  const hf = SHRINES.find((x) => x.id === "hearthfen");
  await place(s.c.id, s.w.id, "over", hf.x, hf.z);
  await db.exec(`update vm_characters set hp = 50, last_hp_at = clock_timestamp() where id = '${s.c.id}'`);
  await rest("hearthfen");
  assert.equal((await me(s)).hp, max);
  // a stale member cannot rest
  await place(s.c.id, s.w.id, "over", hf.x, hf.z, {});
  await db.exec(`update vm_members set last_seen = now() - interval '5 minutes' where character_id = '${s.c.id}'`);
  await assert.rejects(rest("hearthfen"), /not active/i);
});

test("B9 shrines are found by standing at them; travel runs between found shrines", async () => {
  const s = await setup("Pilgrim");
  const shrine = (id) => SHRINES.find((x) => x.id === id);
  const travel = (id) => call("vm_travel", { ...s.args, p_shrine: id });
  const flag = (f) => call("vm_member_flag", { ...s.args, p_flag: f });
  await assert.rejects(travel("harrenvale"), /not found that shrine/);
  await assert.rejects(travel("hearthfen"), /Travel from a shrine/, "no saved position");
  await assert.rejects(travel("nowhere"), /Unknown shrine/);
  // found by standing there, in its zone
  const hv = shrine("harrenvale");
  await assert.rejects(flag("sh_harrenvale"), /Too far/);
  await place(s.c.id, s.w.id, "over", hv.x, hv.z);
  await assert.rejects(flag("sh_harrenvale"), /Too far/, "same spot, wrong zone");
  await place(s.c.id, s.w.id, "kingdom", hv.x + 13, hv.z);
  let r = await flag("sh_harrenvale");
  assert.equal(r.flags.sh_harrenvale, true);
  await assert.rejects(flag("sh_atlantis"), /Unknown flag/);
  // Hearthfen is known to everyone; travel from a found shrine, arriving 1.5 m in front of the target
  r = await travel("hearthfen");
  const hf = shrine("hearthfen");
  assert.equal(r.zone, "over");
  assert.ok(Math.abs(r.x - hf.x) < 1e-3 && Math.abs(r.z - (hf.z + 1.5)) < 1e-3);
  const m = await one("select zone, dungeon, x, z, extract(epoch from now() - pos_at) as age from vm_members where character_id = $1", [s.c.id]);
  assert.deepEqual([m.zone, m.dungeon], ["over", false]);
  assert.ok(Number(m.age) < 1);
  // the next heartbeat walks on from there
  r = await call("vm_heartbeat", { ...s.args, p_x: hf.x + 1, p_z: hf.z + 2, p_yaw: 0, p_hp: 100, p_play: 1, p_zone: "over" });
  assert.equal(r.ok, true);
  r = await travel("harrenvale");
  assert.deepEqual([r.zone, Math.round(r.x * 10) / 10, Math.round(r.z * 10) / 10], ["kingdom", ZONES.kingdom.ox + hv.x, hv.z + 1.5]);
  // not from open country, nor from a shrine you have not found
  await place(s.c.id, s.w.id, "kingdom", 60, 60);
  await assert.rejects(travel("hearthfen"), /Travel from a shrine/);
  const lodge = shrine("lodge");
  await place(s.c.id, s.w.id, "hunt", lodge.x, lodge.z);
  await assert.rejects(travel("hearthfen"), /Travel from a shrine/);
  await assert.rejects(travel("lodge"), /not found that shrine/);
});

test("B10 caches open once, where they stand; legacy member flags still work", async () => {
  const s = await setup("Looter");
  const flag = (f) => call("vm_member_flag", { ...s.args, p_flag: f });
  await assert.rejects(flag("chest"), /Too far/);
  await place(s.c.id, s.w.id, "over", -7.9 + 10, -15.6);
  let r = await flag("chest");
  assert.equal(r.drops.length, 3);
  r = await flag("chest");
  assert.equal(r.drops.length, 0, "once per character per world");
  // a kingdom cache, with crowns in it
  await place(s.c.id, s.w.id, "over", -96, -58);
  await assert.rejects(flag("mill_loft"), /Too far/, "same spot, wrong zone");
  await place(s.c.id, s.w.id, "kingdom", -96, -58);
  // GP-heal: two bandages from the chest and three loaves here are five; the loft waits, with its crowns, until they fit
  await assert.rejects(flag("mill_loft"), /only 4 healing items/);
  assert.equal((await me(s)).crowns, 0);
  await db.exec(`update vm_items set count = 1 where character_id = '${s.c.id}' and def = 'cons_bandage'`);
  r = await flag("mill_loft");
  assert.equal(count(r.items, "coin_crown"), 40);
  assert.equal((await me(s)).crowns, 40);
  await flag("mill_loft");
  assert.equal((await me(s)).crowns, 40);
  // legacy marks need no position
  await db.exec(`update vm_members set x = null, z = null where character_id = '${s.c.id}'`);
  r = await flag("shrine");
  assert.equal(r.flags.shrine, true);
  r = await flag("entered");
  assert.equal(r.flags.entered, true);
  await assert.rejects(flag("nope"), /Unknown flag/);
});

test("B11 world flags follow their rules", async () => {
  const s = await setup("Opener");
  const flag = (f) => call("vm_world_flag", { ...s.args, p_flag: f });
  assert.equal((await flag("slab")).slab, true);
  await assert.rejects(flag("nursery"), /will not budge/);
  await loot(s, "dh");
  assert.equal((await flag("nursery")).nursery, true);
  await assert.rejects(flag("gate"), /does not answer/);
  await assert.rejects(flag("kennel_gate"), /will not budge/);
  await loot(s, "knm");
  assert.equal((await flag("kennel_gate")).kennel_gate, true);
  await assert.rejects(flag("crypt"), /does not answer/);
  await assert.rejects(flag("armoury"), /will not budge/);
  await loot(s, "kk1");
  assert.equal((await flag("armoury")).armoury, true);
  assert.equal((await flag("crypt")).crypt, true);
  assert.equal((await flag("kennel_plates")).kennel_plates, true);
  for (const f of ["cookie", "boe", "finlay", "causeway"]) await assert.rejects(flag(f), /not yours/, f);
  await assert.rejects(flag("anything"), /Unknown flag/);
  // a foe that has since come back still counts (any expiry)
  const t = await setup("Late");
  await db.exec(`update vm_worlds set dead_mobs = '{"dh": "2000-01-01T00:00:00Z"}' where id = '${t.w.id}'`);
  assert.equal((await call("vm_world_flag", { ...t.args, p_flag: "nursery" })).nursery, true);
});

test("B12 the local dev server still serves the realm and /dev/give", async () => {
  const port = 21000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ["--experimental-strip-types", new URL("./dev-server.mjs", import.meta.url).pathname, "--port", String(port)],
    { stdio: ["ignore", "pipe", "pipe"] });
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("the dev server did not start")), 60000);
      child.stdout.on("data", (d) => {
        if (String(d).includes("local realm on")) {
          clearTimeout(t);
          resolve();
        }
      });
      child.on("exit", (code) => reject(new Error("the dev server exited with " + code)));
    });
    const post = async (path, body) => {
      const res = await fetch(`http://127.0.0.1:${port}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return { status: res.status, text: await res.text() };
    };
    const rpc = async (fn, args) => JSON.parse((await post("/rpc/" + fn, args)).text);
    const secret = "dev-server-secret-0123456789abcdef";
    const id = (await rpc("vm_register", { p_secret: secret })).data;
    const ch = (await rpc("vm_create_character", { p_player: id, p_secret: secret, p_name: "Dev", p_look: {} })).data;
    assert.equal((await post("/dev/give", { char: ch.id, def: "coin_crown", n: 75 })).status, 200);
    assert.equal((await post("/dev/give", { char: ch.id, def: "wpn_iron_sword", equip: true })).status, 200);
    const after = (await rpc("vm_character", { p_player: id, p_secret: secret, p_char: ch.id })).data;
    assert.equal(after.crowns, 75);
    assert.equal(after.weapon, "Iron Sword");
    const err = await rpc("vm_travel", { p_player: id, p_secret: secret, p_world: ch.id, p_char: ch.id, p_shrine: "hearthfen" });
    assert.match(err.error, /Not in this world/, "the new API is served");
    // /dev/place puts a saved position (world coordinates, with its zone) where a test wants it
    const me2 = { p_player: id, p_secret: secret };
    const w = (await rpc("vm_create_world", { ...me2, p_name: "Dev" })).data;
    await rpc("vm_enter", { ...me2, p_world: w.id, p_char: ch.id });
    assert.equal((await post("/dev/place", { char: ch.id, x: ZONES.kingdom.ox - 18, z: 14, zone: "kingdom" })).status, 200);
    const bought = (await rpc("vm_buy", { ...me2, p_world: w.id, p_char: ch.id, p_shop: "hv_holt", p_item: "mat_iron", p_n: 2 })).data;
    assert.equal(bought.crowns, 75 - 2 * 14);
  } finally {
    child.kill();
  }
});

test("B13 an old local save cannot bring crowns or repeat a stack past the cap", async () => {
  const a = await player();
  const items = [{ def: "coin_crown", count: 20 }, ...Array.from({ length: 30 }, () => ({ def: "mat_copper", count: 20 }))];
  const c = await call("vm_import_character", { ...a, p_payload: { source: "slot0:Smuggler", name: "Smuggler", items } });
  assert.equal(c.crowns, 0);
  assert.equal(count(c.items, "mat_copper"), 20, "twenty in all, however often the save lists it");
  assert.equal(c.xp, 0, "experience is earned in a world");
});

test("B14 an older realm database is migrated in place, and the schema re-applies cleanly", async () => {
  const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
  const pg = new PGlite();
  const rpc = async (fn, args = {}) => {
    const names = Object.keys(args);
    const sql = `select ${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
    const res = await pg.query(sql, names.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k])));
    return res.rows[0]?.r ?? null;
  };
  const row = async (sql, params) => (await pg.query(sql, params)).rows[0];
  // ---- the previous release, with players in it
  await pg.exec(read("./fixtures/v1-schema.sql"));
  await pg.exec(read("./fixtures/v1-seed.sql"));
  const A = { p_secret: "migrate-secret-aaaaaaaaaaaaaaaaaaaa" };
  A.p_player = await rpc("vm_register", A);
  const B = { p_secret: "migrate-secret-bbbbbbbbbbbbbbbbbbbb" };
  B.p_player = await rpc("vm_register", B);
  const ca = await rpc("vm_create_character", { ...A, p_name: "Veteran", p_look: {} });
  const cb = await rpc("vm_create_character", { ...B, p_name: "Friend", p_look: {} });
  const w = await rpc("vm_create_world", { ...A, p_name: "Old Realm" });
  await rpc("vm_enter", { ...A, p_world: w.id, p_char: ca.id });
  await rpc("vm_join", { ...B, p_code: w.code, p_char: cb.id });
  await rpc("vm_heartbeat", { ...A, p_world: w.id, p_char: ca.id, p_x: 1200, p_z: 100, p_yaw: 0, p_dungeon: true, p_hp: 100, p_play: 1 });
  await rpc("vm_heartbeat", { ...B, p_world: w.id, p_char: cb.id, p_x: 0, p_z: 0, p_yaw: 0, p_dungeon: false, p_hp: 100, p_play: 1 });
  await rpc("vm_loot", { ...A, p_world: w.id, p_char: ca.id, p_mob: "w1" });
  for (const k of ["w2", "w3", "w4"]) await rpc("vm_loot", { ...B, p_world: w.id, p_char: cb.id, p_mob: k });
  await pg.query("insert into vm_grants (world_id, boss, character_id) values ($1, 'cookie', $2), ($1, 'cookie', $3)", [w.id, ca.id, cb.id]);
  await pg.query("update vm_characters set mana_max = 30 where id = $1", [ca.id]);
  const itemsA = (await rpc("vm_character", { ...A, p_char: ca.id })).items;
  // ---- upgrade: schema, then seed (the order every path applies them in)
  await pg.exec(read("./schema.sql"));
  await pg.exec(read("./seed.sql"));
  assert.equal((await row("select zone from vm_members where character_id = $1", [ca.id])).zone, "castle");
  assert.equal((await row("select zone from vm_members where character_id = $1", [cb.id])).zone, "over");
  const xpA = 1 * 12 + 400;
  const xpB = 3 * 12 + 400;
  let ra = await row("select xp, kill_counts, quests from vm_characters where id = $1", [ca.id]);
  assert.deepEqual([ra.xp, ra.kill_counts, ra.quests], [xpA, {}, {}]);
  assert.equal((await row("select xp from vm_characters where id = $1", [cb.id])).xp, xpB);
  // old calls keep working: a heartbeat without p_zone, a boss hit without p_boss
  const hb = await rpc("vm_heartbeat", { ...A, p_world: w.id, p_char: ca.id, p_x: 1201, p_z: 101, p_yaw: 0, p_dungeon: true, p_hp: 100, p_play: 1 });
  assert.deepEqual([hb.ok, hb.zone], [true, "castle"]);
  // entering syncs health and breath with the level, and gives the old world its new bosses
  const e = await rpc("vm_enter", { ...A, p_world: w.id, p_char: ca.id });
  assert.equal(e.member.zone, "castle");
  assert.deepEqual([e.character.level, e.character.max_hp, e.character.mana_max], [levelOf(xpA), statsFor(levelOf(xpA)).maxHp, statsFor(levelOf(xpA)).mana]);
  assert.deepEqual(e.character.items.map(({ mod, ...s }) => s), itemsA, "the bag is untouched");
  assert.ok(e.character.items.every((s) => s.mod === null), "no modifiers on old items");
  for (const b of Object.values(BOSSES)) assert.ok(e.world.boss[b.id], b.id);
  const bh = await rpc("vm_boss_hit", { ...A, p_world: w.id, p_char: ca.id, p_heavy: true, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false });
  assert.equal(bh.boss, "cookie");
  assert.ok(bh.dealt > 0);
  assert.equal((await row("select max_hp from vm_characters where id = $1", [cb.id])).max_hp, 100, "not synced until the level table was seeded");
  // ---- apply again: experience is not paid twice, stats catch up, nothing is left with two signatures
  await pg.query("update vm_characters set kills = 50 where id = $1", [ca.id]);
  await pg.exec(read("./schema.sql"));
  await pg.exec(read("./seed.sql"));
  ra = await row("select xp from vm_characters where id = $1", [ca.id]);
  assert.equal(ra.xp, xpA);
  assert.equal((await row("select max_hp from vm_characters where id = $1", [cb.id])).max_hp, statsFor(levelOf(xpB)).maxHp);
  const dup = (await pg.query(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'vm\\_%' group by proname having count(*) > 1`)).rows;
  assert.deepEqual(dup, []);
  await pg.close();
});

test("review fixes: far nodes, forged imports and a second soulbound craft are refused", async () => {
  const s = await setup("Careful");
  // a Mire herb cannot be picked from Hearthfen; standing by it, it can
  const herb = NODE_DEFS.find((n) => n.zone === "mire" && n.x !== undefined && n.tier < 2 && !n.seal);
  await place(s.c.id, s.w.id, "over", 0, 0);
  await assert.rejects(call("vm_gather", { ...s.args, p_node: herb.id }), /Too far/);
  await place(s.c.id, s.w.id, "mire", herb.x + 1, herb.z);
  const g = await call("vm_gather", { ...s.args, p_node: herb.id });
  assert.equal(g.item, herb.item);
  // an "old save" can only bring what the first release could hold, one of each piece of gear
  const p = await player();
  const forged = await call("vm_import_character", { ...p, p_payload: { source: "slot0:x", name: "Forger", look: {},
    items: [{ def: "cons_greater_draught", count: 20 }, { def: "arm_leather_chest", count: 5 }, { def: "wpn_copper_sword", count: 9 }, { def: "mat_wood", count: 50 }] } });
  assert.equal(count(forged.items, "cons_greater_draught"), 0);
  assert.equal(count(forged.items, "arm_leather_chest"), 0);
  assert.equal(count(forged.items, "wpn_copper_sword"), 1);
  assert.equal(count(forged.items, "mat_wood"), 20);
  // a soulbound item you already own is not crafted again (and nothing is taken)
  const smith = STATIONS.find((x) => x.kind === "blacksmith");
  await place(s.c.id, s.w.id, smith.zone, smith.x, smith.z);
  await setXp(s.c.id, LEVEL_XP[7 - 1]); // the Fangbreaker unlocks at level 7
  await give(s.c.id, "wpn_fangbreaker");
  await give(s.c.id, "mat_boe_fang", 1);
  await give(s.c.id, "mat_steel", 2);
  await give(s.c.id, "mat_wood", 2);
  await assert.rejects(call("vm_craft", { ...s.args, p_recipe: "recipe_fangbreaker", p_station: "blacksmith" }), /already have one/);
  const c = await me(s);
  assert.equal(count(c.items, "mat_boe_fang"), 1);
});

test("MAGE-01 staffs: the realm knows all five, the ash staff is crafted at a bench at level 3, the grave staff at the lectern at 15", async () => {
  for (const id of ["wpn_ash_staff", "wpn_oak_staff", "wpn_ironwood_staff", "wpn_amethyst_staff", "wpn_grave_staff"]) {
    const d = await one("select kind, slot, family from vm_item_defs where id = $1", [id]);
    assert.deepEqual([d.kind, d.slot, d.family], ["weapon", "main", "staff"], id);
  }
  const s = await setup("Hedgemage");
  const bench = STATIONS.find((x) => x.kind === "bench");
  await place(s.c.id, s.w.id, bench.zone, bench.x, bench.z);
  const craft = (recipe, station) => call("vm_craft", { ...s.args, p_recipe: recipe, p_station: station });
  await give(s.c.id, "mat_wood", 4);
  await give(s.c.id, "mat_flint", 1);
  await assert.rejects(craft("recipe_ash_staff", "bench"), /level/);
  await setXp(s.c.id, LEVEL_XP[3 - 1]);
  await craft("recipe_ash_staff", "bench");
  let c = await me(s);
  assert.equal(count(c.items, "wpn_ash_staff"), 1);
  assert.equal(count(c.items, "mat_flint"), 0);
  // the top of the road wants the lectern, not a bench
  for (const [id, n] of [["mat_grave_iron", 3], ["gem_ruby", 1], ["mat_ember_shard", 4], ["mat_grave_dust", 3]]) await give(s.c.id, id, n);
  await setXp(s.c.id, LEVEL_XP[15 - 1]);
  await assert.rejects(craft("recipe_grave_staff", "bench"), /station/);
  const lectern = STATIONS.find((x) => x.kind === "enchanter");
  await place(s.c.id, s.w.id, lectern.zone, lectern.x, lectern.z);
  await craft("recipe_grave_staff", "enchanter");
  c = await me(s);
  assert.equal(count(c.items, "wpn_grave_staff"), 1);
  assert.equal(count(c.items, "gem_ruby"), 0);
});

test("boss-unique drops: Bram's heartwood and the Grave King's marrow are seeded as boss rewards and craft the unique axes, server-checked", async () => {
  // the server's boss rows carry exactly what the client shows (the seed is generated from the same table)
  for (const [id, drop] of [["bram", "mat_bram_heartwood"], ["grave_king", "mat_king_marrow"]]) {
    const row = await one("select rewards from vm_bosses where id = $1", [id]);
    assert.deepEqual(row.rewards, BOSSES[id].rewards, id + " seeded rewards match the client");
    assert.ok(row.rewards.some(([it, n]) => it === drop && n === 1), id + " drops " + drop);
    assert.equal((await one("select kind, rarity from vm_item_defs where id = $1", [drop])).rarity, "unique");
  }
  const s = await setup("Axewright");
  const smith = STATIONS.find((x) => x.kind === "blacksmith");
  await place(s.c.id, s.w.id, smith.zone, smith.x, smith.z);
  const craft = (recipe) => call("vm_craft", { ...s.args, p_recipe: recipe, p_station: "blacksmith" });
  // no drop, no axe: the materials are what the server checks
  await give(s.c.id, "mat_iron", 2);
  await give(s.c.id, "mat_wood", 2);
  await setXp(s.c.id, LEVEL_XP[5 - 1]);
  await assert.rejects(craft("recipe_heartwood_axe"), /materials/);
  await give(s.c.id, "mat_bram_heartwood", 1);
  await craft("recipe_heartwood_axe");
  let c = await me(s);
  assert.equal(count(c.items, "wpn_heartwood_axe"), 1);
  assert.equal(count(c.items, "mat_bram_heartwood"), 0, "the heartwood is spent");
  // soulbound: a second one is refused and nothing is taken
  await give(s.c.id, "mat_bram_heartwood", 1);
  await give(s.c.id, "mat_iron", 2);
  await give(s.c.id, "mat_wood", 2);
  await assert.rejects(craft("recipe_heartwood_axe"), /already have one/);
  assert.equal(count((await me(s)).items, "mat_bram_heartwood"), 1);
  // the Crownbreaker needs the king's level as well as his marrow
  await give(s.c.id, "mat_king_marrow", 1);
  await give(s.c.id, "mat_black_iron", 3);
  await give(s.c.id, "mat_grave_dust", 2);
  await assert.rejects(craft("recipe_crownbreaker_axe"), /level/);
  await setXp(s.c.id, LEVEL_XP[14 - 1]);
  await craft("recipe_crownbreaker_axe");
  c = await me(s);
  assert.equal(count(c.items, "wpn_crownbreaker_axe"), 1);
  assert.equal(count(c.items, "mat_king_marrow"), 0);
  assert.ok(ITEMS.wpn_crownbreaker_axe.damage < ITEMS.wpn_grave_blade.damage, "below the king's own blade");
});

test("modifiers: the enchanter sets one for its price; uniques and the wrong kind refuse; a boss feels a keen edge", async () => {
  const s = await setup("Enchanter");
  const lectern = STATIONS.find((x) => x.kind === "enchanter");
  await give(s.c.id, "wpn_iron_sword", 1, true);
  await give(s.c.id, "wpn_cookie_blade");
  let c = await me(s);
  const sword = c.items.find((x) => x.def === "wpn_iron_sword");
  const enchant = (uid, mod) => call("vm_enchant", { ...s.args, p_uid: uid, p_mod: mod });
  await place(s.c.id, s.w.id, "over", 0, 0);
  await assert.rejects(enchant(sword.uid, "keen"), /station/);
  await place(s.c.id, s.w.id, lectern.zone, lectern.x, lectern.z);
  await assert.rejects(enchant(sword.uid, "keen"), /materials/);
  await give(s.c.id, "mat_ember_shard", 1);
  await give(s.c.id, "mat_steel", 1);
  let r = await enchant(sword.uid, "keen");
  assert.equal(r.items.find((x) => x.uid === sword.uid).mod, "keen");
  assert.equal(count(r.items, "mat_ember_shard"), 0);
  await assert.rejects(enchant(sword.uid, "sturdy"), /will not take/, "armour modifiers do not go on swords");
  await assert.rejects(enchant(c.items.find((x) => x.def === "wpn_cookie_blade").uid, "keen"), /will not take/, "uniques keep their own rule");
  await assert.rejects(enchant(sword.uid, "nonsense"), /Unknown modifier/);
});

// ------------------------------------------------------------------ MP-T3: every party size, against today's SQL
/** A boss as the client sees it, without the diagnostic roster captured at reset (#59). */
function noRoster({ roster, ...boss }) {
  return boss;
}

/** A fresh world with `n` characters standing in Boe's arena, saved a moment ago. */
async function party(n) {
  const boe = BOSSES.boe;
  const lead = await setup("Lead" + n);
  const all = [lead];
  for (let i = 1; i < n; i++) all.push(await joiner(lead.w, "Mate" + n + i));
  const spots = [[3, 0], [5, 5], [-2, 0], [0, 8]];
  for (let i = 0; i < n; i++) await place(all[i].c.id, lead.w.id, "kennel", boe.x + spots[i][0], boe.z + spots[i][1]);
  return { lead, all };
}

for (const n of [1, 2, 3, 4]) {
  test(`MP-T3 vm_boss_reset sizes the pool for ${n} fighter${n > 1 ? "s" : ""}`, async () => {
    const boe = BOSSES.boe;
    const { lead, all } = await party(n);
    const boss = await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
    // each fighter past the first adds `scale` of the base (not times n)
    const want = Math.round(boe.hp * (1 + boe.scale * (n - 1)));
    assert.equal(want, [720, 1152, 1584, 2016][n - 1], "the multiplier itself: 1, 1.6, 2.2, 2.8");
    assert.equal(bossHp(boe, n), want, "the client's bossHp agrees with the table");
    assert.deepEqual(noRoster(boss.boe), { hp: want, max: want, dead: false, fight: 2 });
    // the roster records exactly who was counted for the pool
    const spots = [[3, 0], [5, 5], [-2, 0], [0, 8]];
    const roster = boss.boe.roster;
    assert.equal(roster.length, n, "one roster entry per counted fighter");
    assert.deepEqual(roster.map((r) => r.character), all.map((w) => w.c.id).sort(), "the party's characters");
    for (const [i, who] of all.entries()) {
      const r = roster.find((e) => e.character === who.c.id);
      assert.deepEqual([r.zone, r.x, r.z], ["kennel", ZONES.kennel.ox + boe.x + spots[i][0], boe.z + spots[i][1]], "fighter " + (i + 1));
      assert.ok(r.last_seen, "last_seen is captured");
    }
    if (n === 1) assert.equal(boss.boe.max, boe.hp, "the solo pool is the base health exactly");
    // the other bosses are untouched by Boe's reset
    assert.deepEqual(noRoster(boss.cookie), { hp: BOSSES.cookie.hp, max: BOSSES.cookie.hp, dead: false, fight: 1 });
  });

  test(`MP-T3 vm_boss_hit prices each blow the same with ${n} fighter${n > 1 ? "s" : ""}`, async () => {
    const boe = BOSSES.boe;
    const { lead, all } = await party(n);
    const max = (await call("vm_boss_reset", { ...lead.args, p_boss: "boe" })).boe.max;
    const hit = (who, o = {}) =>
      call("vm_boss_hit", { ...who.args, p_heavy: false, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false, p_boss: "boe", ...o });
    const fists = ITEMS.wpn_fists.damage;
    const within = (dealt, base, what) => assert.ok(dealt >= Math.floor(base * 0.92) && dealt <= Math.ceil(base * 1.08), `${what} dealt ${dealt}, base ${base}`);
    let pool = max;
    for (const [i, who] of all.entries()) {
      // a light blow, a heavy one (x1.6), a heavy one from behind (x1.6 x1.3), and Ember (21, no spread): none of them depends on n
      let r = await hit(who);
      within(r.dealt, fists, `fighter ${i + 1} of ${n} light`);
      assert.equal(r.max, max, "a blow does not change the pool's size");
      pool -= r.dealt;
      assert.equal(r.hp, pool);
      r = await hit(who);
      assert.deepEqual([r.throttled, r.dealt, r.hp], [true, 0, pool], "a second blow inside 250 ms is not priced");
      await cool(who.c.id);
      r = await hit(who, { p_heavy: true });
      within(r.dealt, fists * 1.6, `fighter ${i + 1} of ${n} heavy`);
      pool -= r.dealt;
      await cool(who.c.id);
      r = await hit(who, { p_heavy: true, p_behind: true });
      within(r.dealt, fists * 1.6 * 1.3, `fighter ${i + 1} of ${n} heavy from behind`);
      pool -= r.dealt;
      await db.exec(`update vm_characters set mana_max = 30 where id = '${who.c.id}'`);
      await cool(who.c.id);
      r = await hit(who, { p_fire: true });
      assert.equal(r.dealt, 21, `Ember is 21 at level 1 with ${n} fighters`);
      pool -= r.dealt;
      assert.equal(r.hp, pool);
    }
    // the pool is the sum of the priced blows, and every fighter's blows are on the fight's record
    const rec = await one("select coalesce(sum(dmg), 0)::int as dmg, count(distinct character_id)::int as who from vm_boss_hits where world_id = $1 and boss = 'boe' and fight = 2", [lead.w.id]);
    assert.equal(rec.dmg, max - pool);
    assert.equal(rec.who, n);
    assert.equal((await one("select (boss->'boe'->>'hp')::int as hp from vm_worlds where id = $1", [lead.w.id])).hp, pool);
  });
}

test("MP-T3 a fifth body in the arena does not grow the pool past four, and one who stopped reporting does not count", async () => {
  const boe = BOSSES.boe;
  const { lead, all } = await party(4);
  // a seat frees up, a fifth character takes it, and the one who left is still standing there in the table
  await call("vm_leave_world", { ...all[3].p, p_world: lead.w.id });
  const fifth = await joiner(lead.w, "Fifth");
  await place(fifth.c.id, lead.w.id, "kennel", boe.x - 4, boe.z + 4);
  let boss = await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
  assert.equal(boss.boe.max, bossHp(boe, 4));
  assert.equal(boss.boe.roster.length, 4);
  // 21 s without a heartbeat: no longer a fighter
  await db.exec(`update vm_members set last_seen = now() - interval '21 seconds' where character_id = '${all[1].c.id}'`);
  boss = await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
  assert.deepEqual(noRoster(boss.boe), { hp: bossHp(boe, 3), max: bossHp(boe, 3), dead: false, fight: 3 });
  assert.equal(boss.boe.max, 1584);
  assert.equal(boss.boe.roster.length, 3, "the roster matches the counted pool");
  assert.ok(!boss.boe.roster.some((r) => r.character === all[1].c.id), "the stale member is not on the roster");
  assert.ok(!boss.boe.roster.some((r) => r.character === all[3].c.id), "the member who left is not on the roster");
});

test("MP-T3 movement: a 9 m/s roll for 0.46 s is accepted; a jump no legs could make is not", async () => {
  const s = await setup("Roller");
  const beat = (x, z) => call("vm_heartbeat", { ...s.args, p_x: x, p_z: z, p_yaw: 0, p_zone: "over", p_hp: 100, p_play: 1 });
  const where = () => one("select x, z from vm_members where character_id = $1", [s.c.id]);
  await place(s.c.id, s.w.id, "over", 1.5, -22, { ago: 0.46 });
  // 9 m/s for 0.46 s is 4.14 m
  const roll = 9 * 0.46;
  let r = await beat(1.5 + roll, -22);
  assert.equal(r.ok, true, "the roll is saved");
  assert.ok(Math.abs((await where()).x - (1.5 + roll)) < 0.01);
  // back-to-back rolls with a heartbeat after each (the worst honest case) are saved too
  for (let i = 2; i <= 4; i++) {
    await db.exec(`update vm_members set pos_at = now() - interval '0.46 seconds' where character_id = '${s.c.id}'`);
    r = await beat(1.5 + roll * i, -22);
    assert.equal(r.ok, true, "roll " + i);
  }
  // today's bound is 9.5 m/s x elapsed + 8 m: 0.46 s allows 12.37 m, so 60 m is refused and the old position stays
  const at = await where();
  await db.exec(`update vm_members set pos_at = now() - interval '0.46 seconds' where character_id = '${s.c.id}'`);
  r = await beat(at.x, at.z + 60);
  assert.equal(r.ok, false);
  assert.deepEqual(await where(), at);
});
// ---- GP-quests: shared party missions
const WOLVES = QUESTS.find((q) => q.id === "q_wolves");
const bellDone = (s) => db.exec(`update vm_characters set quests = quests || '{"q_bell":{"s":3,"b":0,"done":true}}'::jsonb where id = '${s.c.id}'`);
const questOf = async (s, id) => (await me(s)).quests?.[id];
const q = (s, id, op) => call("vm_quest", { ...s.args, p_quest: id, p_op: op });
const seen = (s, w) => place(s.c.id, w.id, "over", 0, 0);
async function duo(name) {
  const a = await setup(name + "A");
  const b = { ...(await joiner(a.w, name + "B")), w: a.w };
  await bellDone(a);
  await bellDone(b);
  await seen(a, a.w);
  await seen(b, a.w);
  return { a, b };
}

test("GP-quests: the data marks party missions, and none of them asks anything personal", () => {
  const shared = QUESTS.filter((x) => x.shared);
  assert.ok(shared.length >= 5);
  for (const x of shared) {
    assert.equal(x.main, false, x.id + ": the main road stays each player's own");
    assert.ok(x.steps.every((st) => !["give", "have", "cflag"].includes(st.k)), x.id);
  }
});

test("Act I: Edda's mission starts for both players and pays both once after the camp is clear", async () => {
  const { a, b } = await duo("StiltCamp");
  const mission = QUESTS.find((x) => x.id === "q_stilt_camp");
  const { id, rewards } = mission;
  for (const s of [a, b]) await setXp(s.c.id, LEVEL_XP[mission.level - 1]);
  assert.equal((await q(a, id, "start")).party, 1);
  assert.deepEqual(await questOf(b, id), { s: 0, b: 0, done: false });
  await assert.rejects(q(b, id, "step"), /not yet/i);
  const camp = mission.steps[0];
  await place(b.c.id, a.w.id, camp.zone, camp.x, camp.z);
  assert.equal((await q(b, id, "step")).party, 1);
  assert.equal((await questOf(a, id)).s, 1);
  for (const [killer, other, key] of [[a, b, "g1"], [b, a, "g2"]]) {
    const [, , x, z, zone] = MOB_SPAWNS.find((s) => s[0] === key);
    await place(other.c.id, a.w.id, zone, x, z);
    assert.equal((await loot(killer, key)).shared, 1);
    if (key === "g1") await assert.rejects(q(b, id, "step"), /not yet/i);
  }
  assert.equal((await q(b, id, "step")).step, 2);
  assert.equal((await questOf(a, id)).s, 2);
  const before = await Promise.all([me(a), me(b)]);
  await db.pg.query("update vm_characters set quests = jsonb_set(quests, array[$1, 'at'], '0') where id = $2", [id, a.c.id]);
  await place(a.c.id, a.w.id, "over", 15.5, 14.6);
  assert.equal((await q(a, id, "step")).done, true);
  await assert.rejects(q(b, id, "step"), /done/i);
  for (const [i, s] of [a, b].entries()) {
    const after = await me(s);
    assert.equal(after.quests[id].done, true);
    assert.equal(after.xp - before[i].xp, rewards.xp);
    assert.equal(after.crowns - before[i].crowns, rewards.crowns);
    for (const [item, n] of rewards.items) assert.equal(count(after.items, item) - count(before[i].items, item), n);
  }
});

test("GP-quests: one player takes a party mission and the eligible party has it; a second take is refused", async () => {
  const { a, b } = await duo("Take");
  const r = await q(a, "q_wolves", "start");
  assert.equal(r.party, 1);
  assert.deepEqual(await questOf(b, "q_wolves"), { s: 0, b: 0, done: false });
  await assert.rejects(q(b, "q_wolves", "start"), /already have/);
  // a personal quest is not handed round
  const r2 = await q(a, "q_mara", "start").catch(() => null);
  if (r2) assert.equal(await questOf(b, "q_mara"), undefined);
});

test("GP-quests: a member who has not earned it, or is away, is not given it", async () => {
  const a = await setup("EligA");
  const b = { ...(await joiner(a.w, "EligB")), w: a.w };
  const c = { ...(await joiner(a.w, "EligC")), w: a.w };
  await bellDone(a);
  await bellDone(c);
  for (const s of [a, b, c]) await seen(s, a.w);
  await db.exec(`update vm_members set last_seen = now() - interval '5 minutes' where character_id = '${c.c.id}'`);
  const r = await q(a, "q_wolves", "start");
  assert.equal(r.party, 0);
  assert.equal(await questOf(b, "q_wolves"), undefined, "the quest before it is not done");
  assert.equal(await questOf(c, "q_wolves"), undefined, "not here");
  // back again: the sync gives the mission, once
  await seen(c, a.w);
  const s1 = await call("vm_quest_sync", c.args);
  assert.deepEqual(s1.got, ["q_wolves"]);
  assert.equal(s1.character.quests.q_wolves.s, 0);
  assert.deepEqual((await call("vm_quest_sync", c.args)).got, []);
  assert.deepEqual((await call("vm_quest_sync", b.args)).got, [], "still not eligible");
});

test("GP-quests: both players' kills count for both, the step passes for both, and each is paid once", async () => {
  const { a, b } = await duo("Kill");
  await q(a, "q_wolves", "start");
  const keys = MOB_SPAWNS.filter((m) => m[1] === "wolf").map((m) => m[0]).slice(0, 5);
  assert.equal(keys.length, 5);
  for (let i = 0; i < 5; i++) {
    const [killer, other] = i % 2 ? [b, a] : [a, b];
    const m = MOB_SPAWNS.find((x) => x[0] === keys[i]);
    await place(other.c.id, a.w.id, m[4], m[2], m[3]);
    const r = await loot({ ...killer, w: a.w }, keys[i]);
    assert.equal(r.shared, 1, "the other member is credited");
    assert.equal((await loot({ ...killer, w: a.w }, keys[i])).dup, true, "a second claim of one corpse is a duplicate");
  }
  for (const s of [a, b]) assert.equal((await me(s)).kill_counts.wolf, 5);
  const before = { a: await me(a), b: await me(b) };
  let r = await q(a, "q_wolves", "step");
  assert.equal(r.step, 1);
  assert.equal(r.party, 1);
  assert.equal((await questOf(b, "q_wolves")).s, 1);
  await assert.rejects(q(b, "q_wolves", "start"), /already have/);
  // a request already on its way when the party passed the kill step must not pass the talk unseen
  await assert.rejects(q(b, "q_wolves", "step"), /not yet/i);
  assert.equal((await questOf(a, "q_wolves")).done, false);
  await db.exec(`update vm_characters set quests = jsonb_set(quests, '{q_wolves,at}', '0') where id = '${b.c.id}'`);
  // both report the talk at once: one passes it for the party, the other finds it done
  for (const s of [a, b]) await place(s.c.id, a.w.id, "over", -1.8, 27.5);
  const both = await Promise.allSettled([q(a, "q_wolves", "step"), q(b, "q_wolves", "step")]);
  assert.equal(both.filter((x) => x.status === "fulfilled").length, 1);
  assert.match(both.find((x) => x.status === "rejected").reason.message, /done/);
  for (const [k, s] of [["a", a], ["b", b]]) {
    const now = await me(s);
    assert.equal(now.quests.q_wolves.done, true);
    assert.equal(now.xp, before[k].xp + WOLVES.rewards.xp, k + " is paid once");
    assert.equal(now.crowns, before[k].crowns + WOLVES.rewards.crowns);
  }
  await assert.rejects(q(a, "q_wolves", "step"), /done/);
  assert.equal((await me(b)).xp, before.b.xp + WOLVES.rewards.xp, "no second payment");
});

test("GP-quests: kills are not credited across lands, to those without the mission, or for personal quests", async () => {
  const { a, b } = await duo("Far");
  const key = MOB_SPAWNS.find((m) => m[1] === "wolf")[0];
  // nobody holds the mission yet
  const m = MOB_SPAWNS.find((x) => x[0] === key);
  await place(b.c.id, a.w.id, m[4], m[2], m[3]);
  assert.equal((await loot(a, key)).shared, 0);
  await q(a, "q_wolves", "start");
  await place(b.c.id, a.w.id, "kingdom", 0, 0);
  const key2 = MOB_SPAWNS.filter((x) => x[1] === "wolf")[1][0];
  assert.equal((await loot(a, key2)).shared, 0, "another land");
  // the main road is each player's own: another's claim never counts towards it
  const mainKill = QUESTS.find((x) => x.main && x.steps.some((st) => st.k === "kill"));
  const si = mainKill.steps.findIndex((st) => st.k === "kill");
  const kind = mainKill.steps[si].kind;
  const mk = MOB_SPAWNS.find((x) => x[1] === kind);
  await db.exec(`update vm_characters set quests = quests || '{"${mainKill.id}":{"s":${si},"b":0,"done":false}}'::jsonb where id = '${b.c.id}'`);
  await place(b.c.id, a.w.id, mk[4], mk[2], mk[3]);
  assert.equal((await loot(a, mk[0])).shared, 0, "main road");
  assert.equal((await me(b)).kill_counts?.wolf ?? 0, 0);
});

test("GP-quests: a member who left the party is not carried, and catches up from their own record", async () => {
  const { a, b } = await duo("Left");
  await q(a, "q_wolves", "start");
  await call("vm_leave", b.args).catch(() => db.exec(`update vm_members set left_at = now() where character_id = '${b.c.id}'`));
  await db.exec(`update vm_members set last_seen = now() - interval '5 minutes' where character_id = '${b.c.id}'`);
  await db.exec(`update vm_characters set kill_counts = '{"wolf": 5}'::jsonb where id = '${a.c.id}'`);
  const r = await q(a, "q_wolves", "step");
  assert.equal(r.party, 0);
  assert.deepEqual(await questOf(b, "q_wolves"), { s: 0, b: 0, done: false }, "kept as it was");
});

test("GP-quests: a late joiner receives the mission at the party's step", async () => {
  const a = await setup("LateA");
  await bellDone(a);
  await seen(a, a.w);
  await q(a, "q_wolves", "start");
  await db.exec(`update vm_characters set kill_counts = '{"wolf": 5}'::jsonb where id = '${a.c.id}'`);
  await q(a, "q_wolves", "step");
  const b = { ...(await joiner(a.w, "LateB")), w: a.w };
  await bellDone(b);
  await seen(b, a.w);
  await seen(a, a.w);
  const s = await call("vm_quest_sync", b.args);
  assert.deepEqual(s.got, ["q_wolves"]);
  assert.equal(s.character.quests.q_wolves.s, 1);
  const pre = await me(b);
  await place(a.c.id, a.w.id, "over", -1.8, 27.5);
  const r = await q(a, "q_wolves", "step");
  assert.equal(r.done, true);
  assert.equal(r.party, 1);
  assert.equal((await me(b)).xp, pre.xp + WOLVES.rewards.xp);
  await assert.rejects(call("vm_quest_sync", { ...b.args, p_secret: "wrong-secret-wrong-secret-0000" }));
});

test("Harrenvale: a party clears A Fair Toll and earns one reward per member", async () => {
  const { a, b } = await duo("FairToll");
  const id = "q_wenna_road";
  await assert.rejects(q(a, id, "start"), /another quest comes first/);
  for (const s of [a, b]) {
    await db.pg.query("update vm_characters set quests = quests || $2::jsonb where id = $1",
      [s.c.id, JSON.stringify({ q_gate: { s: 3, b: 0, done: true } })]);
    await setXp(s.c.id, LEVEL_XP[4]);
    await place(s.c.id, a.w.id, "kingdom", -92, 22);
  }
  assert.equal((await q(a, id, "start")).party, 1);
  assert.deepEqual(await questOf(b, id), { s: 0, b: 0, done: false });
  await place(a.c.id, a.w.id, "kingdom", -38.4, 4.4);
  assert.equal((await q(a, id, "step")).step, 1);
  assert.equal((await questOf(b, id)).s, 1);
  await assert.rejects(q(a, id, "step"), /not yet/i);
  assert.equal((await loot(a, "kb6")).shared, 1);
  await assert.rejects(q(a, id, "step"), /not yet/i);
  assert.equal((await loot(b, "kb7")).shared, 1);
  assert.equal((await q(a, id, "step")).step, 2);
  const before = await Promise.all([me(a), me(b)]);
  await place(a.c.id, a.w.id, "kingdom", -8.6, 8.6);
  const result = await q(a, id, "step");
  assert.equal(result.done, true);
  assert.equal(result.party, 1);
  await assert.rejects(q(a, id, "step"), /done/);
  for (const [i, s] of [a, b].entries()) {
    const after = await me(s);
    assert.equal(after.quests[id].done, true);
    assert.equal(after.xp, before[i].xp + 140);
    assert.equal(after.crowns, before[i].crowns + 45);
    assert.equal(count(after.items, "cons_bread"), count(before[i].items, "cons_bread") + 2);
  }
});

test("GP-quests: the owner's migration matches schema.sql and can be run twice", async () => {
  const { readFileSync } = await import("node:fs");
  const mig = readFileSync(new URL("./migrations/GP-shared_quests.sql", import.meta.url), "utf8");
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const fns = mig.match(/create or replace function [\s\S]*?\n(?:end )?\$\$;/g);
  assert.equal(fns.length, 6);
  for (const f of fns) assert.ok(schema.includes(f), f.slice(0, 60));
  await db.exec(`update vm_quests set def = def - 'shared' where id in ('q_wolves', 'q_oath', 'q_patrol', 'q_hounds', 'q_witches')`);
  await db.exec(mig);
  await db.exec(mig);
  const rows = (await db.pg.query(`select id from vm_quests where (def->>'shared')::boolean order by id`)).rows.map((r) => r.id);
  assert.deepEqual(rows, QUESTS.filter((x) => x.shared).map((x) => x.id).sort());
});

test("Chapter II: two players take Maren's Name from Holt, lay her row to rest and are each paid once", async () => {
  const mission = QUESTS.find((x) => x.id === "q_marens_name");
  const holt = ["kingdom", -16.38, 15.99];
  const { a, b } = await duo("Maren");
  for (const s of [a, b]) {
    await setXp(s.c.id, LEVEL_XP[mission.level - 1]);
    await place(s.c.id, a.w.id, ...holt);
  }
  await assert.rejects(q(a, mission.id, "start"), /another quest comes first/);
  for (const s of [a, b]) {
    await db.pg.query("update vm_characters set quests = quests || '{\"q_keep\":{\"s\":4,\"b\":0,\"done\":true}}'::jsonb where id = $1", [s.c.id]);
  }
  assert.equal((await q(a, mission.id, "start")).party, 1);
  assert.equal((await questOf(b, mission.id)).s, 0);
  await assert.rejects(q(a, mission.id, "step"), /not yet/i);
  await place(a.c.id, a.w.id, "waste", -28, -112);
  assert.equal((await q(a, mission.id, "step")).step, 1);
  assert.equal((await questOf(b, mission.id)).s, 1);
  await assert.rejects(q(a, mission.id, "step"), /not yet/i);
  for (const [killer, mate, key] of [[a, b, "ws1"], [b, a, "ws2"]]) {
    const [, kind, x, z, zone] = MOB_SPAWNS.find((m) => m[0] === key);
    assert.equal(kind, "skeleton");
    await place(mate.c.id, a.w.id, zone, x, z);
    assert.equal((await loot(killer, key)).shared, 1);
  }
  assert.equal((await q(a, mission.id, "step")).step, 2);
  assert.equal((await questOf(b, mission.id)).s, 2);
  // the last step is Holt's: told from the Wasteland it is refused, told at his forge it pays
  await assert.rejects(q(a, mission.id, "step"), /not yet/i);
  await place(a.c.id, a.w.id, ...holt);
  const before = await Promise.all([me(a), me(b)]);
  assert.equal((await q(a, mission.id, "step")).done, true);
  for (const [i, s] of [a, b].entries()) {
    assert.equal((await questOf(s, mission.id)).done, true);
    const after = await me(s);
    assert.equal(after.xp - before[i].xp, mission.rewards.xp);
    assert.equal(count(after.items, "coin_crown") - count(before[i].items, "coin_crown"), mission.rewards.crowns);
    assert.equal(count(after.items, "mat_grave_iron") - count(before[i].items, "mat_grave_iron"), 2);
  }
  await assert.rejects(q(a, mission.id, "step"), /quest is done/);
});

test("Chapter II: two players take and complete The Last Drummer and are each paid once", async () => {
  const mission = QUESTS.find((x) => x.id === "q_last_drummer");
  const { a, b } = await duo("Drummer");
  for (const s of [a, b]) {
    await setXp(s.c.id, LEVEL_XP[mission.level - 1]);
    await place(s.c.id, a.w.id, "waste", -26, -96);
  }
  await assert.rejects(q(a, mission.id, "start"), /another quest comes first/);
  for (const s of [a, b]) {
    await db.pg.query("update vm_characters set quests = quests || '{\"q_keep\":{\"s\":4,\"b\":0,\"done\":true}}'::jsonb where id = $1", [s.c.id]);
  }
  assert.equal((await q(a, mission.id, "start")).party, 1);
  assert.equal((await questOf(b, mission.id)).s, 0);
  await assert.rejects(q(a, mission.id, "step"), /not yet/i);
  await place(a.c.id, a.w.id, "waste", -72, -6);
  assert.equal((await q(a, mission.id, "step")).step, 1);
  assert.equal((await questOf(b, mission.id)).s, 1);
  await assert.rejects(q(a, mission.id, "step"), /not yet/i);
  for (const [killer, mate, key] of [[a, b, "wg1"], [b, a, "wg2"]]) {
    const [, , x, z, zone] = MOB_SPAWNS.find((m) => m[0] === key);
    await place(mate.c.id, a.w.id, zone, x, z);
    assert.equal((await loot(killer, key)).shared, 1);
  }
  assert.equal((await q(a, mission.id, "step")).step, 2);
  assert.equal((await questOf(b, mission.id)).s, 2);
  await place(a.c.id, a.w.id, "waste", -26, -96);
  const before = await Promise.all([me(a), me(b)]);
  assert.equal((await q(a, mission.id, "step")).done, true);
  for (const [i, s] of [a, b].entries()) {
    assert.equal((await questOf(s, mission.id)).done, true);
    const after = await me(s);
    assert.equal(after.xp - before[i].xp, mission.rewards.xp);
    assert.equal(count(after.items, "coin_crown") - count(before[i].items, "coin_crown"), mission.rewards.crowns);
    assert.equal(count(after.items, "cons_last_rites") - count(before[i].items, "cons_last_rites"), 1);
  }
  await assert.rejects(q(a, mission.id, "step"), /quest is done/);
});
test("GP-bosses: the owner's migration gives the realm the health in bosses.ts, and runs twice", async () => {
  const sql = readFileSync(new URL("./migrations/GP-boss_hp.sql", import.meta.url), "utf8");
  await db.pg.exec("update vm_bosses set hp = 1");
  await db.pg.exec(sql);
  await db.pg.exec(sql);
  // the migration names the five bosses of its day; a later boss (Stevie) arrives with its own health
  for (const b of Object.values(BOSSES).filter((b) => sql.includes(`'${b.id}'`))) {
    const row = await one("select hp from vm_bosses where id = $1", [b.id]);
    assert.equal(Number(row.hp), b.hp, b.id);
  }
  const cfg = await one("select value from vm_config where key = 'cookie_hp'");
  assert.equal(cfg.value, BOSSES.cookie.hp);
});
// ------------------------------------------------------------------ GP-heal: four healing items in all
// the client counts PLAY_ITEMS (content.ts), so the realm does too once GP-homesteads seeds them
const HEALS = Object.values(PLAY_ITEMS).filter((d) => d.kind === "consumable" && d.heal > 0).map((d) => d.id);
const heals = (items) => items.filter((s) => HEALS.includes(s.def)).reduce((a, s) => a + s.count, 0);
const put = (charId, def, n) => db.pg.query("select vm_put_item($1::uuid, $2, $3)", [charId, def, n]);

test("GP-heal: the SQL and the client agree on which items heal and on the limit", async () => {
  const rows = (await db.pg.query("select id from vm_item_defs where vm_is_heal(id) order by id")).rows.map((r) => r.id);
  assert.deepEqual(rows, [...HEALS].sort());
  assert.ok(HEALS.includes("cons_bandage") && HEALS.includes("cons_draught") && HEALS.includes("cons_stew"));
  const { HEAL_CAP } = await import("../src/game/rules.ts");
  assert.equal((await db.pg.query("select vm_heal_cap() as n")).rows[0].n, HEAL_CAP);
  assert.equal(HEAL_CAP, 4);
});

test("GP-heal: giving stops at four across every kind; nothing else is limited", async () => {
  const s = await setup("Healer");
  const add = async (def, n) => (await db.pg.query("select vm_add_item($1::uuid, $2, $3) as n", [s.c.id, def, n])).rows[0].n;
  assert.equal(await add("cons_bandage", 3), 3);
  assert.equal(await add("cons_draught", 2), 1, "only one more fits");
  assert.equal(await add("cons_stew", 1), 0);
  assert.equal(await add("cons_bandage", 1), 0, "an open stack is not topped up either");
  assert.equal(await add("mat_fibre", 15), 15);
  let c = await me(s);
  assert.equal(heals(c.items), 4);
  assert.equal(count(c.items, "mat_fibre"), 15);
  // using one makes room for exactly one
  await db.exec(`update vm_characters set hp = 1 where id = '${s.c.id}'`);
  const uid = c.items.find((i) => i.def === "cons_bandage").uid;
  await call("vm_use", { ...s.p, p_char: s.c.id, p_uid: uid });
  assert.equal(await add("cons_greater_draught", 3), 1);
  c = await me(s);
  assert.equal(heals(c.items), 4);
});

test("GP-heal: buying, trading and crafting are refused with a full pouch and cost nothing", async () => {
  const s = await setup("Full");
  await give(s.c.id, "cons_draught", 3);
  await give(s.c.id, "coin_crown", 500);
  await give(s.c.id, "mat_fibre", 6);
  await place(s.c.id, s.w.id, "over", 4.6, -4.2);
  const buy = (item, n) => call("vm_buy", { ...s.args, p_shop: "hf_corrin", p_item: item, p_n: n });
  await assert.rejects(buy("cons_bandage", 2), /only 4 healing items/, "two do not fit, so none are sold");
  let c = await me(s);
  assert.equal(count(c.items, "coin_crown"), 500, "no crowns taken");
  let r = await buy("cons_bandage", 1);
  assert.equal(heals(r.items), 4);
  await assert.rejects(buy("cons_bandage", 1), /only 4 healing items/);
  await assert.rejects(call("vm_craft", { ...s.args, p_recipe: "recipe_bandage", p_station: "hand" }), /only 4 healing items/);
  c = await me(s);
  assert.equal(count(c.items, "mat_fibre"), 6, "materials kept");
  assert.equal(count(c.items, "coin_crown"), 500 - ITEMS.cons_bandage.value);
  for (const t of (await db.pg.query("select id from vm_trades where vm_is_heal(get_item)")).rows) {
    const gives = (await db.pg.query("select item, n from vm_trade_inputs where trade = $1", [t.id])).rows;
    for (const g of gives) if (!HEALS.includes(g.item)) await give(s.c.id, g.item, g.n);
    await assert.rejects(call("vm_trade", { ...s.args, p_trade: t.id }), /only 4 healing items/, t.id);
    c = await me(s);
    for (const g of gives) if (!HEALS.includes(g.item)) assert.ok(count(c.items, g.item) >= g.n, t.id + ": what was offered is kept");
  }
  // a draught brewed from a draught takes no new room, so it is allowed with a full pouch
  await give(s.c.id, "herb_widowsveil", 2);
  await db.exec(`update vm_members set zone = st.zone, x = st.x, z = st.z, pos_at = now() from (select zone, x, z from vm_stations where kind = 'alchemist' limit 1) st where character_id = '${s.c.id}'`);
  await setXp(s.c.id, LEVEL_XP[8 - 1]); // the greater draught unlocks at level 8
  r = await call("vm_craft", { ...s.args, p_recipe: "recipe_greater_draught", p_station: "alchemist" });
  assert.equal(count(r.items, "cons_greater_draught"), 1);
  assert.equal(heals(r.items), 4);
  await place(s.c.id, s.w.id, "over", 4.6, -4.2);
  // other goods still sell
  r = await buy("mat_fibre", 2);
  assert.equal(count(r.items, "mat_fibre"), 8);
});

test("GP-heal: loot gives what fits and says how much was left; a cache waits until its healing items fit", async () => {
  const s = await setup("Picker");
  await give(s.c.id, "cons_draught", 3);
  // the rocking horse always drops two bandages
  let r = await loot(s, "dh");
  assert.deepEqual(r.drops.filter((d) => d.item === "cons_bandage"), [{ item: "cons_bandage", n: 1 }]);
  assert.equal(r.full, 1);
  assert.equal(heals(r.items), 4);
  assert.ok(r.drops.some((d) => d.item === "coin_crown"), "the rest of the drop is paid");
  // a cache with bandages in it: opened once, nothing over the limit
  const flag = (f) => call("vm_member_flag", { ...s.args, p_flag: f });
  const withHeal = (await db.pg.query("select c.cache, c.n, p.zone, p.x, p.z from vm_caches c join vm_cache_spots p on p.cache = c.cache where vm_is_heal(c.item) limit 1")).rows[0];
  assert.ok(withHeal, "a cache holds a healing item");
  await db.exec(`update vm_members set zone = '${withHeal.zone}', x = ${withHeal.x}, z = ${withHeal.z}, pos_at = now() where character_id = '${s.c.id}'`);
  // it stays shut while its healing items do not fit, so nothing in it is lost
  await assert.rejects(flag(withHeal.cache), /only 4 healing items/);
  let c = await me(s);
  assert.equal(heals(c.items), 4);
  await db.exec(`delete from vm_items where character_id = '${s.c.id}' and def = 'cons_draught'`);
  r = await flag(withHeal.cache);
  assert.equal(r.full, 0);
  assert.equal(r.drops.length, (await db.pg.query("select count(*)::int as n from vm_caches where cache = $1", [withHeal.cache])).rows[0].n, "everything in it, once it fits");
  r = await flag(withHeal.cache);
  assert.equal(r.drops.length, 0, "and only once");
});

test("GP-heal: a character already over the limit keeps everything, through leaving and entering again", async () => {
  const s = await setup("Hoarder");
  await put(s.c.id, "cons_bandage", 10);
  await put(s.c.id, "cons_draught", 5);
  let c = await me(s);
  assert.equal(heals(c.items), 15);
  assert.equal((await db.pg.query("select vm_add_item($1::uuid, 'cons_bread', 1) as n", [s.c.id])).rows[0].n, 0);
  await call("vm_leave", s.args);
  await call("vm_enter", s.args);
  c = await me(s);
  assert.equal(heals(c.items), 15, "nothing is taken away");
  // they can still be used, and room opens only under four
  await db.exec(`update vm_characters set hp = 1 where id = '${s.c.id}'`);
  await call("vm_use", { ...s.p, p_char: s.c.id, p_uid: c.items.find((i) => i.def === "cons_bandage").uid });
  c = await me(s);
  assert.equal(heals(c.items), 14);
  assert.equal((await db.pg.query("select vm_room_for($1::uuid, 'cons_bandage') as n", [s.c.id])).rows[0].n, 0);
});

test("GP-heal: two players in one world are counted apart; only the import of an old save bypasses the limit", async () => {
  const a = await setup("One");
  const b = await joiner(a.w, "Two");
  await give(a.c.id, "cons_draught", 4);
  await give(b.c.id, "cons_bandage", 1);
  assert.equal((await db.pg.query("select vm_room_for($1::uuid, 'cons_bandage') as n", [a.c.id])).rows[0].n, 0);
  assert.equal((await db.pg.query("select vm_room_for($1::uuid, 'cons_bandage') as n", [b.c.id])).rows[0].n, 3);
  // quest, bounty and boss rewards all give through vm_add_item: nothing but the import calls the unlimited vm_put_item
  const src = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const puts = [...src.matchAll(/perform vm_put_item\(/g)].length;
  assert.equal(puts, 1, "only the import of an old save bypasses the limit");
});

test("GP-heal: the owner's migration is the schema's own functions and runs twice", async () => {
  const sql = readFileSync(new URL("./migrations/GP-heal_cap.sql", import.meta.url), "utf8");
  const src = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  for (const m of sql.matchAll(/create or replace function (vm_\w+)\([\s\S]*?\$\$[\s\S]*?\$\$;\n/g)) {
    // superseded by later migrations: vm_loot by GP-shared_quests.sql, vm_craft by GP-craft_level.sql (each checked against schema.sql there)
    if (m[1] !== "vm_loot" && m[1] !== "vm_craft") assert.ok(src.includes(m[0]), m[1] + " differs from schema.sql");
  }
  await db.pg.exec(sql);
  await db.pg.exec(sql);
  const s = await setup("After");
  assert.equal((await db.pg.query("select vm_add_item($1::uuid, 'cons_bandage', 9) as n", [s.c.id])).rows[0].n, 4);
  // the owner runs the later migrations after this one: put today's vm_craft back for the tests that follow
  await db.pg.exec(readFileSync(new URL("./migrations/GP-craft_level.sql", import.meta.url), "utf8"));
  await db.pg.exec(readFileSync(new URL("./migrations/GP-maker_hands.sql", import.meta.url), "utf8"));
});

test("migration API arrays match schema.sql", () => {
  const readApi = (sql) => {
    const match = sql.match(/api text\[\]\s*:=\s*array\[([\s\S]*?)\]/);
    return match && [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  };
  const api = readApi(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  assert.ok(api);
  for (const name of readdirSync(new URL("./migrations/", import.meta.url)).filter((n) => n.endsWith(".sql"))) {
    const migration = readApi(readFileSync(new URL(`./migrations/${name}`, import.meta.url), "utf8"));
    if (migration) assert.deepEqual(migration, api, `${name} API list differs from schema.sql`);
  }
});

// ---- MP-05: realm-issued peer sessions
test("MP-05 enter and join issue current, world-scoped peer sessions visible only to members", async () => {
  const a = await setup("SessionOwner");
  const b = await joiner(a.w, "SessionGuest");
  const outsider = await setup("Elsewhere");
  const roster = () => call("vm_peer_sessions", a.args);
  const ids = async () => Object.fromEntries((await roster()).map((s) => [s.ch, s.cid]));
  assert.match(a.entered.session, /^[0-9a-f-]{36}$/);
  assert.match(b.joined.session, /^[0-9a-f-]{36}$/);
  assert.notEqual(a.entered.session, b.joined.session);
  assert.deepEqual(await ids(), { [a.c.id]: a.entered.session, [b.c.id]: b.joined.session });
  assert.ok((await roster()).every((s) => s.ms > 0 && s.ms <= 40000));
  await assert.rejects(call("vm_peer_sessions", { ...outsider.args, p_world: a.w.id }), /Not in this world/);
  await assert.rejects(call("vm_peer_sessions", { ...outsider.args, p_world: a.w.id, p_char: a.c.id }), /not yours/);

  const again = await call("vm_enter", b.args);
  assert.notEqual(again.session, b.joined.session);
  assert.equal((await ids())[b.c.id], again.session);
  await db.pg.query("update vm_members set last_seen = now() - interval '41 seconds' where character_id = $1", [b.c.id]);
  assert.equal((await ids())[b.c.id], undefined);
  await assert.rejects(call("vm_peer_sessions", b.args), /Not in this world/);
  const beat = await call("vm_heartbeat", { ...b.args, p_x: 1.5, p_z: -22, p_yaw: 0 });
  assert.equal(beat.ok, true, "legacy heartbeat arguments still renew membership");
  assert.equal((await ids())[b.c.id], again.session);
  await call("vm_leave", b.args);
  assert.equal((await ids())[b.c.id], undefined);
  await call("vm_enter", b.args);
  await call("vm_kick", { ...a.p, p_world: a.w.id, p_name: b.c.name });
  assert.equal((await ids())[b.c.id], undefined);
});

test("MP-05 migration is idempotent and the deployed functions match fresh schema", async () => {
  const sql = readFileSync(new URL("./migrations/MP-05_peer_sessions.sql", import.meta.url), "utf8");
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const fn = (src, name) => src.match(new RegExp(`^create or replace function ${name}\\([\\s\\S]+?^end \\$\\$;`, "m"))?.[0];
  for (const name of ["vm_enter_internal", "vm_peer_sessions", "vm_claim_runner"]) {
    assert.ok(fn(sql, name), name);
    assert.equal(fn(sql, name), fn(schema, name), name);
  }
  const local = await openDb();
  try {
    await local.exec("drop function vm_peer_sessions(uuid, text, uuid, uuid); alter table vm_members drop column session;");
    await local.exec(sql);
    await local.exec(sql);
    const secret = { p_secret: "migration-test-device-secret" };
    const who = { ...secret, p_player: await local.rpc("vm_register", secret) };
    const world = await local.rpc("vm_create_world", { ...who, p_name: "Migration realm" });
    const char = await local.rpc("vm_create_character", { ...who, p_name: "Migration player", p_look: {} });
    const args = { ...who, p_world: world.id, p_char: char.id };
    const entered = await local.rpc("vm_enter", args);
    assert.equal((await local.rpc("vm_peer_sessions", args))[0].cid, entered.session);
    const claim = (cid) => local.rpc("vm_claim_runner", { ...args, p_zone: "over", p_cid: cid });
    assert.equal((await claim(entered.session)).granted, true);
    const replacement = await local.rpc("vm_enter", args);
    assert.deepEqual(await claim(entered.session), { granted: false, why: "session", lease: null });
    assert.equal((await claim(replacement.session)).lease.cid, replacement.session);
  } finally {
    await local.pg.close();
  }
});

// ---- MP-03: the runner lease
const claim = (s, zone, cid, extra = {}) => call("vm_claim_runner", { ...s.args, p_zone: zone, p_cid: cid, ...extra });
const lapse = (charId) => db.exec(`update vm_members set run_until = now() - interval '1 second' where character_id = '${charId}'`);
const beatAt = (s, zone, x, z) => call("vm_heartbeat", { ...s.args, p_x: ZONES[zone].ox + x, p_z: z, p_yaw: 0, p_hp: 100, p_play: 0, p_zone: zone });

async function leaseParty(n) {
  const a = await setup("Lease" + n);
  const all = [a];
  for (let i = 1; i < n; i++) all.push(await joiner(a.w, "L" + n + i));
  for (const [i, s] of all.entries()) await place(s.c.id, a.w.id, "over", 2 + i, -22);
  return all;
}

test("MP-05 replacing a session releases its runner lease and prevents reacquisition", async () => {
  const [a, b] = await leaseParty(2);
  const previous = a.entered.session;
  assert.equal((await claim(a, "over", previous)).granted, true);
  const replacement = await call("vm_enter", a.args);
  assert.notEqual(previous, replacement.session);
  assert.deepEqual(await claim(a, "over", previous), { granted: false, why: "session", lease: null });
  const next = await claim(b, "over", b.joined.session);
  assert.equal(next.granted, true);
  assert.equal(next.lease.cid, b.joined.session);
  assert.equal((await claim(a, "over", previous)).lease.cid, b.joined.session);
  await claim(b, "over", b.joined.session, { p_release: true });
  assert.equal((await claim(a, "over", replacement.session)).granted, true);
  assert.equal((await claim(a, "over", previous, { p_release: true })).lease.cid, replacement.session);
});

for (const n of [1, 2, 3, 4])
  test(`MP-03 runner lease, ${n} in the zone: one holder, the rest are told who`, async () => {
    const all = await leaseParty(n);
    const answers = await Promise.all(all.map((s, i) => claim(s, "over", "conn-" + i)));
    assert.equal(answers.filter((r) => r.granted).length, 1, "exactly one claim is granted");
    const holder = answers.find((r) => r.granted).lease;
    assert.ok(holder.ms > 5000 && holder.ms <= 6000, "the lease lasts 6 s: " + holder.ms);
    for (const r of answers) assert.deepEqual([r.lease.cid, r.lease.zone, r.lease.ch], [holder.cid, "over", holder.ch]);
    // asking again changes nothing for the others, and renews for the holder
    const again = await Promise.all(all.map((s, i) => claim(s, "over", "conn-" + i)));
    assert.deepEqual(again.map((r) => r.granted), answers.map((r) => r.granted));
    assert.equal((await one(`select count(*)::int n from vm_members where world_id = $1 and run_until > now()`, [all[0].w.id])).n, 1);
  });

test("MP-03 a lapsed lease goes to the next claimant, and never to two", async () => {
  const [a, b, c] = await leaseParty(3);
  assert.equal((await claim(a, "over", "conn-a")).granted, true);
  assert.equal((await claim(b, "over", "conn-b")).granted, false);
  await lapse(a.c.id);
  const [rb, rc] = await Promise.all([claim(b, "over", "conn-b"), claim(c, "over", "conn-c")]);
  assert.equal([rb, rc].filter((r) => r.granted).length, 1);
  assert.equal(rb.lease.cid, rc.lease.cid);
  // the old holder is now refused and told who runs the zone
  const ra = await claim(a, "over", "conn-a");
  assert.equal(ra.granted, false);
  assert.equal(ra.lease.cid, rb.lease.cid);
});

test("MP-03 the heartbeat reports the lease to everyone, does not renew it, and gives it up on leaving the zone", async () => {
  const [a, b] = await leaseParty(2);
  await claim(a, "over", "conn-a");
  await db.exec(`update vm_members set run_until = now() + interval '1 second' where character_id = '${a.c.id}'`);
  let r = await beatAt(a, "over", 2, -22);
  assert.equal(r.ok, true);
  assert.equal(r.lease.cid, "conn-a");
  assert.ok(r.lease.ms <= 1000, "a heartbeat does not renew (it cannot tell a second tab from the holder): " + r.lease.ms);
  assert.ok((await claim(a, "over", "conn-a")).lease.ms > 5000, "the holder's own claim does");
  r = await beatAt(b, "over", 3, -22);
  assert.equal(r.lease.cid, "conn-a", "a follower's heartbeat names the holder");
  assert.ok((await one(`select run_until from vm_members where character_id = $1`, [b.c.id])).run_until === null, "and gives the follower nothing");
  // a closed tab's lease runs out even while another tab of the same character keeps sending heartbeats
  await db.exec(`update vm_members set run_until = now() + interval '3 seconds' where character_id = '${a.c.id}'`);
  await beatAt(a, "over", 2, -22);
  r = await claim(a, "over", "conn-a2");
  assert.deepEqual([r.granted, r.lease.cid], [true, "conn-a2"]);
  // a lapsed lease is not revived by a heartbeat: it has to be claimed again
  await lapse(a.c.id);
  r = await beatAt(a, "over", 2, -22);
  assert.equal(r.lease, null);
  assert.equal((await claim(b, "over", "conn-b")).granted, true);
  // B walks through the forest door into the hunting wood: the lease on the zone left behind is given up
  const door = (await db.pg.query(`select x, z, to_zone from vm_portals where from_zone = 'over' and flag is null limit 1`)).rows[0];
  await db.exec(`update vm_members set x = ${door.x}, z = ${door.z}, zone = 'over', pos_at = now() - interval '1 second' where character_id = '${b.c.id}'`);
  const tz = (await one(`select ox, min_x, max_x, min_z, max_z from vm_zones where id = $1`, [door.to_zone]));
  r = await call("vm_heartbeat", { ...b.args, p_x: tz.ox + (tz.min_x + tz.max_x) / 2, p_z: (tz.min_z + tz.max_z) / 2, p_yaw: 0, p_hp: 100, p_play: 0, p_zone: door.to_zone });
  assert.equal(r.ok, true, "through the door");
  assert.equal((await one(`select run_zone from vm_members where character_id = $1`, [b.c.id])).run_zone, null);
  assert.equal((await claim(a, "over", "conn-a")).granted, true);
});

test("MP-03 a lease is only for the zone the server has you in, only for members, and can be given up", async () => {
  const [a, b] = await leaseParty(2);
  let r = await claim(a, "kennel", "conn-a");
  assert.deepEqual([r.granted, r.why, r.lease], [false, "zone", null]);
  const stranger = await setup("Stranger");
  await assert.rejects(call("vm_claim_runner", { ...stranger.p, p_world: a.w.id, p_char: stranger.c.id, p_zone: "over", p_cid: "conn-x" }), /Not in this world/);
  await assert.rejects(call("vm_claim_runner", { ...a.args, p_secret: "wrong", p_zone: "over", p_cid: "conn-a" }));
  await assert.rejects(claim(a, "over", "x"), /Bad connection id/);
  assert.equal((await claim(a, "over", "conn-a")).granted, true);
  // only the holding connection can release it
  r = await claim(b, "over", "conn-a", { p_release: true });
  assert.equal(r.lease.cid, "conn-a");
  r = await claim(a, "over", "conn-a", { p_release: true });
  assert.equal(r.lease, null);
  assert.equal((await claim(b, "over", "conn-b")).granted, true);
  // the same character on a second connection does not take the lease from a tab that is still renewing it
  r = await claim(b, "over", "conn-b2");
  assert.deepEqual([r.granted, r.lease.cid], [false, "conn-b"]);
  assert.equal((await claim(b, "over", "conn-b")).granted, true);
  // once the first tab has stopped renewing for 2.5 s (it was closed and reopened), the new connection takes it over
  await db.exec(`update vm_members set run_until = run_until - interval '2.6 seconds' where character_id = '${b.c.id}'`);
  r = await claim(b, "over", "conn-b2");
  assert.deepEqual([r.granted, r.lease.cid], [true, "conn-b2"]);
  // leaving the world gives it up
  await call("vm_leave", b.args);
  assert.equal((await claim(a, "over", "conn-a")).granted, true);
});

test("MP-03 an old client's calls are unchanged: the heartbeat takes the same arguments and only gains a `lease` field", async () => {
  const s = await setup("OldClient");
  const r = await call("vm_heartbeat", { ...s.args, p_x: 1.5, p_z: -22, p_yaw: 0, p_dungeon: false, p_hp: 90, p_play: 1 });
  assert.equal(r.ok, true);
  assert.equal(r.lease, null);
  for (const k of ["ok", "zone", "hour", "day", "flags", "boss", "now", "online"]) assert.ok(k in r, k);
});

test("MP-03 the owner's SQL file is cut from schema.sql, brings a realm without the lease up to date, and can be run twice", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const fs = await import("node:fs");
  const { build, FILE } = await import("./migrations/build.mjs");
  const file = fs.readFileSync(FILE, "utf8");
  const schema = fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  assert.equal(file, build(schema), "run `node server/migrations/build.mjs`");
  // a realm as it stands before MP-03: today's schema with every MP-03 statement taken out
  const lines = schema.split("\n");
  const drop = (start, end) => {
    const i = lines.findIndex((l) => l.startsWith(start));
    assert.ok(i >= 0, start);
    let j = i;
    while (!end.test(lines[j])) j++;
    lines.splice(i, j - i + 1);
  };
  for (const c of ["run_zone", "run_cid", "run_until"]) drop(`alter table vm_members add column if not exists ${c} `, /;\s*$/);
  for (const f of ["vm_lease_ms", "vm_lease_of", "vm_claim_runner"]) drop(`create or replace function ${f}(`, /\$\$;\s*$/);
  drop("create or replace function vm_mob_killed(", /\$\$;\s*$/); // MP-12 builds on the lease, so it cannot exist on a realm without it
  drop("create or replace function vm_revive_cancel(", /\$\$;\s*$/); // MP-14's runner cancel reads the lease too
  drop("create or replace function vm_parry(", /\$\$;\s*$/); // MP-32 asks the lease holder too
  drop("  -- MP-05: the replaced session", /;\s*$/);
  drop("  -- MP-03: a lease on a zone this member has left", /^  end if;$/);
  let old = lines.join("\n")
    .replace("    'lease', vm_lease_of(p_world, case when v_ok then v_zone else v_m.zone end),\n", "")
    .replace(", run_zone = null, run_cid = null, run_until = null\n    where world_id = p_world and character_id = p_char;", "\n    where world_id = p_world and character_id = p_char;")
    .replace(",'vm_claim_runner'", "");
  old = old.split("\n").filter((l) => !l.trimStart().startsWith("--")).join("\n");
  assert.deepEqual(old.split("\n").filter((l) => /run_zone|run_cid|run_until|vm_lease|vm_claim_runner/.test(l)), [], "nothing of MP-03 is left in the old realm");
  const pg = new PGlite();
  await pg.exec(old);
  await pg.exec(fs.readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
  const q = async (fn, args) => (await pg.query(`select ${fn}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, Object.values(args).map((v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v)))).rows[0].r;
  // a player and a world made on the old realm
  const secret = "before-the-lease-0123456789abcdef";
  const who = { p_player: await q("vm_register", { p_secret: secret }), p_secret: secret };
  const c = await q("vm_create_character", { ...who, p_name: "Before", p_look: {} });
  const w = await q("vm_create_world", { ...who, p_name: "Before's world" });
  await q("vm_enter", { ...who, p_world: w.id, p_char: c.id });
  const args = { ...who, p_world: w.id, p_char: c.id };
  const beat = () => q("vm_heartbeat", { ...args, p_x: 1.5, p_z: -22, p_yaw: 0, p_hp: 90, p_play: 1, p_zone: "over" });
  assert.equal("lease" in (await beat()), false);
  await assert.rejects(q("vm_claim_runner", { ...args, p_zone: "over", p_cid: "conn-a" }), /does not exist/);
  // the owner runs the file, twice
  await pg.exec(file);
  await pg.exec(file);
  const r = await q("vm_claim_runner", { ...args, p_zone: "over", p_cid: "conn-a" });
  assert.deepEqual([r.granted, r.lease.cid], [true, "conn-a"]);
  const h = await beat();
  assert.equal(h.ok, true);
  assert.equal(h.lease.cid, "conn-a");
  // the character and the world made before are as they were
  const prof = await q("vm_profile", who);
  assert.equal(prof.characters.length, 1);
  assert.equal(prof.characters[0].name, "Before");
  await pg.close();
});

// ---- GP-craft-level: recipes unlock at a character level
test("GP-craft-level: the realm refuses a craft below the recipe's level, takes nothing, and makes it at the level", async () => {
  const s = await setup("Apprentice");
  const steelSword = RECIPES.find((r) => r.id === "recipe_steel_sword");
  assert.equal(steelSword.level, 7);
  assert.equal((await one("select level from vm_recipes where id = 'recipe_steel_sword'")).level, 7, "seeded from items.ts");
  for (const r of RECIPES) assert.equal((await one("select level from vm_recipes where id = $1", [r.id])).level, r.level ?? 1, r.id);
  const smith = STATIONS.find((x) => x.id === "hv_smith");
  await place(s.c.id, s.w.id, "kingdom", smith.x, smith.z);
  await give(s.c.id, "mat_steel", 3);
  await give(s.c.id, "mat_leather", 1);
  const craft = () => call("vm_craft", { ...s.args, p_recipe: "recipe_steel_sword", p_station: "blacksmith" });
  await assert.rejects(craft(), /You need to be level 7 to craft that/);
  await setXp(s.c.id, LEVEL_XP[6 - 1]);
  await assert.rejects(craft(), /You need to be level 7 to craft that/, "one level short is still refused");
  let c = await me(s);
  assert.equal(count(c.items, "mat_steel"), 3, "a refused craft takes nothing");
  assert.equal(count(c.items, "mat_leather"), 1);
  await setXp(s.c.id, LEVEL_XP[7 - 1]);
  const r = await craft();
  assert.equal(r.made, "wpn_steel_sword");
  assert.equal(count(r.items, "mat_steel"), 0);
  // a level-1 recipe still works for a new character, and a recipe without a level is level 1
  const t = await setup("Novice");
  await give(t.c.id, "mat_flint", 2);
  await give(t.c.id, "mat_wood", 1);
  assert.equal((await call("vm_craft", { ...t.args, p_recipe: "recipe_stone_knife", p_station: "hand" })).made, "wpn_stone_knife");
});

test("GP-craft-level: the owner's migration is items.ts's levels, and runs twice", async () => {
  const sql = readFileSync(new URL("./migrations/GP-craft_level.sql", import.meta.url), "utf8");
  const src = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const fns = sql.match(/create or replace function [\s\S]*?\n(?:end )?\$\$;/g);
  assert.equal(fns.length, 1);
  assert.ok(fns[0].startsWith("create or replace function vm_craft("));
  // vm_craft in this file is superseded by GP-maker_hands.sql (J1-1): the current
  // vm_craft lives in schema.sql and GP-maker_hands.sql, and is checked there.
  assert.ok(!src.includes(fns[0]), "GP-craft_level.sql's vm_craft must stay superseded");
  // a realm from before: no level anywhere
  await db.exec("update vm_recipes set level = 1");
  await db.exec(sql);
  await db.exec(sql);
  // the cave recipes and their levels came later, with CAVES-01.sql: a realm runs both, in order
  await db.exec(readFileSync(new URL("./migrations/CAVES-01.sql", import.meta.url), "utf8"));
  for (const r of RECIPES) assert.equal((await one("select level from vm_recipes where id = $1", [r.id])).level, r.level ?? 1, r.id);
});

// ------------------------------------------------------------------ GP-maker (J1-1): the realm keeps the craft count
test("GP-maker: vm_craft counts one craft per call, returns the total, and vm_char_json exposes it", async () => {
  // the GP-craft-level test above put the superseded vm_craft back; restore today's
  await db.pg.exec(readFileSync(new URL("./migrations/GP-maker_hands.sql", import.meta.url), "utf8"));
  const s = await setup("Maker");
  const craft = () => call("vm_craft", { ...s.args, p_recipe: "recipe_stone_knife", p_station: "hand" });
  const craftsOf = async () => one("select crafts, craft_counts from vm_characters where id = $1", [s.c.id]);
  assert.equal((await craftsOf()).crafts, 0);
  assert.deepEqual((await craftsOf()).craft_counts, {});
  await give(s.c.id, "mat_flint", 4);
  await give(s.c.id, "mat_wood", 2);
  const first = await craft();
  assert.equal(first.made, "wpn_stone_knife");
  assert.equal(first.crafts, 1);
  const second = await craft();
  assert.equal(second.crafts, 2);
  const row = await craftsOf();
  assert.equal(row.crafts, 2);
  assert.deepEqual(row.craft_counts, { recipe_stone_knife: 2 });
  assert.equal((await me(s)).crafts, 2, "vm_char_json exposes crafts");
  // using an item does not count as a craft
  await give(s.c.id, "cons_bandage", 1);
  const uid = (await me(s)).items.find((i) => i.def === "cons_bandage").uid;
  await call("vm_use", { ...s.p, p_char: s.c.id, p_uid: uid });
  assert.equal((await craftsOf()).crafts, 2, "vm_use never changes crafts");
});

test("GP-maker: a refused craft leaves the count unchanged", async () => {
  const s = await setup("Refused");
  const craftsOf = async () => (await one("select crafts from vm_characters where id = $1", [s.c.id])).crafts;
  const craft = (recipe, station) => call("vm_craft", { ...s.args, p_recipe: recipe, p_station: station });
  await assert.rejects(craft("recipe_nope", "hand"), /Unknown recipe/);
  assert.equal(await craftsOf(), 0);
  await assert.rejects(craft("recipe_stone_knife", "hand"), /materials/);
  assert.equal(await craftsOf(), 0);
  await give(s.c.id, "mat_steel", 3);
  await give(s.c.id, "mat_leather", 1);
  await assert.rejects(craft("recipe_steel_sword", "blacksmith"), /You need to be level 7/);
  assert.equal(await craftsOf(), 0);
  await setXp(s.c.id, LEVEL_XP[7 - 1]);
  await assert.rejects(craft("recipe_steel_sword", "blacksmith"), /station/, "at the level, still no station in reach");
  assert.equal(await craftsOf(), 0);
  const smith = STATIONS.find((x) => x.id === "hv_smith");
  await place(s.c.id, s.w.id, smith.zone, smith.x, smith.z);
  await give(s.c.id, "wpn_fangbreaker");
  await give(s.c.id, "mat_boe_fang", 1);
  await give(s.c.id, "mat_steel", 2);
  await give(s.c.id, "mat_wood", 2);
  await assert.rejects(craft("recipe_fangbreaker", "blacksmith"), /already have one/);
  assert.equal(await craftsOf(), 0);
  assert.equal((await me(s)).crafts, 0);
});

test("GP-maker: trading, buying and enchanting do not count", async () => {
  const s = await setup("NotCrafting");
  await give(s.c.id, "mat_flint", 2);
  await give(s.c.id, "mat_wood", 1);
  assert.equal((await call("vm_craft", { ...s.args, p_recipe: "recipe_stone_knife", p_station: "hand" })).crafts, 1);
  await give(s.c.id, "mat_bone", 2);
  const traded = await call("vm_trade", { ...s.args, p_trade: "t_bandage" });
  assert.equal(count(traded.items, "cons_bandage"), 1);
  await place(s.c.id, s.w.id, "over", 4.6 + 13.5, -4.2);
  await give(s.c.id, "coin_crown", 100);
  await call("vm_buy", { ...s.args, p_shop: "hf_corrin", p_item: "cons_bandage", p_n: 1 });
  const lectern = STATIONS.find((x) => x.kind === "enchanter");
  await give(s.c.id, "wpn_iron_sword", 1, true);
  await place(s.c.id, s.w.id, lectern.zone, lectern.x, lectern.z);
  await give(s.c.id, "mat_ember_shard", 1);
  await give(s.c.id, "mat_steel", 1);
  const sword = (await me(s)).items.find((x) => x.def === "wpn_iron_sword");
  await call("vm_enchant", { ...s.args, p_uid: sword.uid, p_mod: "keen" });
  assert.equal((await one("select crafts from vm_characters where id = $1", [s.c.id])).crafts, 1);
});

test("GP-maker: vm_import_character starts a character at zero crafts", async () => {
  const p = await player();
  const imported = await call("vm_import_character", { ...p, p_payload: { source: "slot0:Maker", name: "Maker", look: {},
    items: [{ def: "mat_wood", count: 5 }] } });
  assert.equal(imported.crafts, 0, "an imported character starts earning from zero");
});

test("GP-maker: the migration runs twice on a schema without the block and leaves existing crafts alone", async () => {
  const sql = readFileSync(new URL("./migrations/GP-maker_hands.sql", import.meta.url), "utf8");
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const block = schema.split("-- GP-maker begin\n")[1].split("\n-- GP-maker end")[0];
  assert.ok(sql.includes(block));
  // every function the migration carries is the schema's own
  for (const m of sql.matchAll(/create or replace function (vm_\w+)\([\s\S]*?\$\$[\s\S]*?\$\$;\n/g)) {
    assert.ok(schema.includes(m[0]), m[1] + " differs from schema.sql");
  }
  // vm_note_craft is internal: it is not in the client API list
  const api = [...sql.match(/api text\[\]\s*:=\s*array\[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(!api.includes("vm_note_craft"), "vm_note_craft must not be granted to clients");
  const pg = new PGlite();
  try {
    await pg.exec(schema.replace(block, ""));
    await assert.rejects(pg.query("select vm_note_craft('00000000-0000-0000-0000-000000000000'::uuid, 'recipe_stone_knife')"), /does not exist/);
    await pg.exec(sql);
    await pg.exec(sql);
    const cols = (await pg.query("select column_name from information_schema.columns where table_name = 'vm_characters' and column_name in ('crafts', 'craft_counts')")).rows;
    assert.equal(cols.length, 2);
    // a character made before the migration keeps its count across a re-run
    const { rows: [pl] } = await pg.query("select vm_register('maker-secret-that-is-long-enough') as id");
    const { rows: [ch] } = await pg.query("insert into vm_characters (player_id, name, look) values ($1, 'Maker', '{}'::jsonb) returning id", [pl.id]);
    await pg.query("update vm_characters set crafts = 5, craft_counts = '{\"recipe_stone_knife\": 5}'::jsonb where id = $1", [ch.id]);
    await pg.exec(sql);
    const row = (await pg.query("select crafts, craft_counts from vm_characters where id = $1", [ch.id])).rows[0];
    assert.equal(row.crafts, 5);
    assert.deepEqual(row.craft_counts, { recipe_stone_knife: 5 });
    assert.equal((await pg.query("select vm_note_craft($1::uuid, 'recipe_stone_knife') as n", [ch.id])).rows[0].n, 6);
  } finally {
    await pg.close();
  }
});

// ------------------------------------------------------------------ GP-maker (J1-2): the realm adds the verified bonus
const MAKER = MARKS.find((m) => m.id === "maker");
/** The bonus marks.ts gives for a craft count, in whole percent, worked out here from the mark itself. */
const makerPctOf = (n) => { const r = markRank(MAKER, n); return r ? Math.round(MAKER.give[r - 1] * 100) : 0; };
/** What a heal item heals at that bonus, rounded as the realm rounds. */
const makerHealOf = (heal, pct) => Math.round((heal * (100 + pct)) / 100);
const HEAL_ITEMS = Object.values(ITEMS).filter((d) => d.kind === "consumable" && d.heal > 0);
const setCrafts = (charId, n) => db.pg.query("update vm_characters set crafts = $2 where id = $1", [charId, n]);
const setHp = (charId, hp, max) => db.pg.query("update vm_characters set hp = $2, max_hp = coalesce($3, max_hp) where id = $1", [charId, hp, max ?? null]);
const hpRow = (charId) => one("select hp, max_hp, hp_heal_overflow, crafts from vm_characters where id = $1", [charId]);
/** Give one of def and use it, as the client's useItem does. */
async function useOne(s, def) {
  await give(s.c.id, def, 1);
  const uid = (await me(s)).items.find((i) => i.def === def).uid;
  return call("vm_use", { ...s.p, p_char: s.c.id, p_uid: uid });
}

test("GP-maker J1-2: vm_maker_pct follows marks.ts at every count, from the seeded config", async () => {
  const cfg = (await one("select value from vm_config where key = 'mark_maker'")).value;
  assert.deepEqual(cfg, { at: [...MAKER.at], pct: MAKER.give.map((g) => Math.round(g * 100)) });
  for (let n = 0; n <= 100; n++) {
    const p = (await one("select vm_maker_pct($1) as p", [n])).p;
    assert.equal(p, makerPctOf(n), "crafts " + n);
    assert.equal(p, makerPct(n), "the client's makerPct agrees at " + n);
  }
  for (const n of [500, 100000]) assert.equal((await one("select vm_maker_pct($1) as p", [n])).p, 30);
  assert.equal((await one("select vm_maker_pct(null) as p")).p, 0);
  assert.equal((await one("select vm_maker_pct(-5) as p")).p, 0);
  // without the config row there is no bonus, rather than a wrong one
  await db.exec("delete from vm_config where key = 'mark_maker'");
  try {
    assert.equal((await one("select vm_maker_pct(80) as p")).p, 0);
  } finally {
    await db.pg.query("insert into vm_config (key, value) values ('mark_maker', $1::jsonb)", [JSON.stringify(cfg)]);
  }
});

test("GP-maker J1-2: vm_use heals each rank's bonus at the rank boundaries", async () => {
  const s = await setup("MakerRanks");
  for (const [crafts, pct] of [[0, 0], [7, 0], [8, 10], [29, 10], [30, 20], [79, 20], [80, 30], [500, 30]]) {
    assert.equal(makerPctOf(crafts), pct, "marks.ts agrees at " + crafts);
    for (const def of ["cons_bandage", "cons_bread"]) {
      await setCrafts(s.c.id, crafts);
      await setHp(s.c.id, 10);
      const used = await useOne(s, def);
      const heal = makerHealOf(ITEMS[def].heal, pct);
      assert.equal(used.heal, heal, `${def} at ${crafts} crafts`);
      assert.equal(used.base, ITEMS[def].heal);
      assert.equal(used.maker_pct, pct);
      assert.equal((await hpRow(s.c.id)).hp, 10 + heal, `${def} at ${crafts} crafts saves the bonus`);
    }
  }
});

test("GP-maker J1-2: every heal item at every rank heals what the client computes", async () => {
  const s = await setup("MakerParity");
  for (const d of HEAL_ITEMS) {
    for (const crafts of [0, ...MAKER.at]) {
      const pct = makerPctOf(crafts);
      await setCrafts(s.c.id, crafts);
      await setHp(s.c.id, 1, 1000);
      const used = await useOne(s, d.id);
      assert.equal(used.heal, makerHealOf(d.heal, pct), `${d.id} at +${pct}%`);
      assert.equal(used.heal, makerHeal(d.heal, crafts), `the client's makerHeal agrees: ${d.id} at ${crafts} crafts`);
      assert.equal(used.maker_pct, makerPct(crafts));
      assert.equal((await hpRow(s.c.id)).hp, 1 + makerHealOf(d.heal, pct));
    }
  }
});

test("GP-maker J1-2: vm_use takes exactly one, never counts, and takes no rank from the client", async () => {
  const s = await setup("MakerConsume");
  await setCrafts(s.c.id, 30);
  await setHp(s.c.id, 10);
  await give(s.c.id, "cons_bandage", 2);
  const uid = (await me(s)).items.find((i) => i.def === "cons_bandage").uid;
  const use = (extra = {}) => call("vm_use", { ...s.p, p_char: s.c.id, p_uid: uid, ...extra });
  const first = await use();
  assert.equal(count(first.items, "cons_bandage"), 1, "one taken from the stack");
  const second = await use();
  assert.equal(count(second.items, "cons_bandage"), 0, "the last one removes the stack");
  assert.ok(!second.items.some((i) => i.uid === uid));
  const after = await hpRow(s.c.id);
  assert.equal(after.hp, 10 + 2 * makerHealOf(ITEMS.cons_bandage.heal, 20));
  assert.equal(after.crafts, 30, "using never changes the craft count");
  // nothing left: refused, and nothing moves
  await assert.rejects(use(), /You do not have that/);
  assert.deepEqual(await hpRow(s.c.id), after);
  // a rank or count sent by a client is not an argument vm_use has
  await give(s.c.id, "cons_bandage", 1);
  const fresh = (await me(s)).items.find((i) => i.def === "cons_bandage").uid;
  for (const extra of [{ p_rank: 3 }, { p_crafts: 80 }, { p_pct: 30 }]) {
    await assert.rejects(call("vm_use", { ...s.p, p_char: s.c.id, p_uid: fresh, ...extra }), /does not exist/);
  }
  assert.equal((await hpRow(s.c.id)).hp, after.hp, "a refused call heals nothing");
  const sigs = (await db.pg.query("select pg_get_function_identity_arguments(oid) as a from pg_proc where proname = 'vm_use'")).rows.map((r) => r.a);
  assert.deepEqual(sigs, ["p_player uuid, p_secret text, p_char uuid, p_uid text"]);
  const { REALM_API } = await import("../src/net/api.ts");
  assert.ok(!REALM_API.includes("vm_maker_pct"), "vm_maker_pct stays internal");
  // gear is still equipped through vm_use, with no heal and no bonus
  const knife = await useOne(s, "wpn_stone_knife");
  assert.deepEqual([knife.heal, knife.base, knife.maker_pct], [0, 0, 0]);
  assert.ok(knife.items.find((i) => i.def === "wpn_stone_knife").equipped);
});

test("GP-maker J1-2: a heal clipped at max HP keeps its bonus in the overflow", async () => {
  const s = await setup("MakerOverflow");
  await setCrafts(s.c.id, 80);
  const { max_hp: max } = await hpRow(s.c.id);
  await setHp(s.c.id, max - 10);
  const before = (await hpRow(s.c.id)).hp_heal_overflow;
  const heal = makerHealOf(ITEMS.cons_bandage.heal, 30);
  assert.equal((await useOne(s, "cons_bandage")).heal, heal);
  const row = await hpRow(s.c.id);
  assert.equal(row.hp, max);
  assert.ok(Math.abs(row.hp_heal_overflow - (before + heal - 10)) < 1e-9, `overflow ${row.hp_heal_overflow}`);
});

test("GP-maker J1-2 regression: the next heartbeat keeps the verified bonus, and only the verified bonus", async () => {
  const heal = (pct) => makerHealOf(ITEMS.cons_bandage.heal, pct);
  // a rank III maker: what the client shows after the bandage is what the realm keeps
  const a = await setup("MakerBeat");
  await setCrafts(a.c.id, 80);
  await call("vm_heartbeat", hpBeatArgs(a, 50));
  await hpAnchor(a, 60);
  assert.equal((await useOne(a, "cons_bandage")).heal, heal(30));
  const shown = 50 + heal(30);
  assert.equal((await me(a)).hp, shown);
  await call("vm_heartbeat", hpBeatArgs(a, shown));
  assert.equal((await me(a)).hp, shown, "the bonus is no longer clamped away");
  await call("vm_heartbeat", hpBeatArgs(a, shown + 5));
  assert.equal((await me(a)).hp, shown, "nothing beyond the verified bonus");
  // no crafts on the realm: the same report is clamped to the base heal
  const b = await setup("NoMakerBeat");
  await call("vm_heartbeat", hpBeatArgs(b, 50));
  await hpAnchor(b, 60);
  assert.equal((await useOne(b, "cons_bandage")).heal, heal(0));
  await call("vm_heartbeat", hpBeatArgs(b, shown));
  assert.equal((await me(b)).hp, 50 + heal(0), "a client-side rank earns nothing");
});

test("GP-maker J1-2: MP-06 still equals buildHp and runs without GP-maker; GP-maker_hands.sql then adds the bonus", async () => {
  const { buildHp, hpUse, HP_FILE } = await import("./migrations/build.mjs");
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const mp06 = readFileSync(HP_FILE, "utf8");
  assert.equal(mp06, buildHp(schema), "run `node server/migrations/build.mjs`");
  assert.ok(!/vm_maker_pct|crafts/.test(mp06), "MP-06 carries no GP-maker lines");
  assert.throws(() => hpUse(schema.replace(/^ +-- GP-maker:[^\n]*\n/m, "")), /GP-maker/, "the build refuses a vm_use it cannot strip");
  const maker = readFileSync(new URL("./migrations/GP-maker_hands.sql", import.meta.url), "utf8");
  const fn = /create or replace function vm_use\([\s\S]*?\nend \$\$;/.exec(schema)[0];
  assert.ok(maker.includes(fn), "GP-maker_hands.sql carries schema.sql's vm_use");
  assert.match(maker, /\('mark_maker', '\{"at":\[8,30,80\],"pct":\[10,20,30\]\}'::jsonb\)/);
  const block = schema.split("-- GP-maker begin\n")[1].split("\n-- GP-maker end")[0];
  const pg = new PGlite();
  try {
    // a realm from before GP-maker: no columns, no helpers
    await pg.exec(schema.replace(block, ""));
    await pg.exec(readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
    await pg.exec("delete from vm_config where key = 'mark_maker'");
    const q = async (sql, values = []) => (await pg.query(sql, values)).rows[0];
    const secret = "before-maker-0123456789abcdef";
    const { id: playerId } = await q("select vm_register($1) as id", [secret]);
    const { id: charId } = await q("insert into vm_characters (player_id, name, look, hp) values ($1, 'Old', '{}'::jsonb, 10) returning id", [playerId]);
    const use = async () => {
      await q("select vm_add_item($1::uuid, 'cons_bandage', 1)", [charId]);
      const { uid } = await q("select uid from vm_items where character_id = $1 and def = 'cons_bandage'", [charId]);
      return (await q("select vm_use($1, $2, $3, $4) as r", [playerId, secret, charId, uid])).r;
    };
    await assert.rejects(use(), /(crafts|vm_maker_pct).*does not exist/, "schema.sql's own vm_use needs GP-maker");
    await pg.exec(mp06);
    await pg.exec(mp06);
    const base = await use();
    assert.deepEqual([base.heal, base.maker_pct], [ITEMS.cons_bandage.heal, 0], "MP-06 alone heals the base amount");
    assert.equal((await q("select hp from vm_characters where id = $1", [charId])).hp, 10 + ITEMS.cons_bandage.heal);
    // the owner then runs GP-maker_hands.sql (twice), before any new seed.sql
    await pg.exec(maker);
    await pg.exec(maker);
    await q("update vm_characters set crafts = 30, hp = 10 where id = $1", [charId]);
    const bonus = await use();
    assert.deepEqual([bonus.heal, bonus.maker_pct], [makerHealOf(ITEMS.cons_bandage.heal, 20), 20]);
    // re-running MP-06 afterwards puts the base vm_use back: the owner note says to re-run GP-maker_hands.sql
    await pg.exec(mp06);
    assert.equal((await use()).maker_pct, 0);
  } finally {
    await pg.close();
  }
});

// ------------------------------------------------------------------ GP-homesteads (J2-1): homestead content
const homeItemRow = (d) => ({ id: d.id, name: d.name, kind: d.kind, stack: d.stack, damage: d.damage, tier: d.tier, slot: d.slot, moveset: d.moveset,
  heal: d.heal, soulbound: d.soulbound, defence: d.defence, rarity: d.rarity, value: d.value, family: d.family });
const homeItemSql = "select id, name, kind, stack, damage, tier, slot, moveset, heal, soulbound, defence, rarity, value, family from vm_item_defs";
const stationOf = (kind) => Object.entries(BASE_STATIONS).find(([, st]) => st.kind === kind);

const HOME_HELPERS = ["vm_home_edge", "vm_home_inside", "vm_home_key", "vm_home_point", "vm_home_supports"];
/** Checks a database's homestead content against the TypeScript data. */
async function assertHomeContent(pg) {
  const items = new Map((await pg.query(homeItemSql)).rows.map((r) => [r.id, r]));
  for (const d of BASE_ITEMS) {
    const row = items.get(d.id);
    assert.ok(row, d.id + " is seeded");
    // real columns come back as floats: compare at the precision they are stored
    assert.deepEqual({ ...row, damage: Math.fround(row.damage) }, { ...homeItemRow(d), damage: Math.fround(d.damage) }, d.id);
  }
  const pieces = (await pg.query("select * from vm_home_piece_defs order by kind")).rows;
  assert.deepEqual(pieces.map((r) => r.kind), Object.keys(BUILD).sort());
  for (const r of pieces) {
    const d = BUILD[r.kind];
    const st = stationOf(r.kind);
    assert.deepEqual([r.name, r.footprint, r.wall, r.storage, r.cost], [d.name, d.footprint, !!d.wall, d.storage ?? 0, d.cost.map(([i, n]) => [i, n])], r.kind);
    assert.deepEqual([r.station, r.upgrade], st ? [st[0], st[1].upgrade.map(([i, n]) => [i, n])] : [null, null], r.kind + " station");
  }
  assert.equal(pieces.find((r) => r.kind === "bench").station, "base_workbench", "the bench is the home workbench");
  assert.equal(pieces.filter((r) => r.station).length, Object.keys(BASE_STATIONS).length);
  const recipes = (await pg.query("select * from vm_home_recipes order by id")).rows;
  assert.deepEqual(recipes.map((r) => r.id), BASE_RECIPES.map((r) => r.id).sort());
  const inputs = (await pg.query("select recipe, item, n from vm_home_recipe_inputs")).rows;
  assert.equal(inputs.length, BASE_RECIPES.reduce((a, r) => a + r.inputs.length, 0));
  for (const r of BASE_RECIPES) {
    const row = recipes.find((x) => x.id === r.id);
    assert.deepEqual([row.out_item, row.n, row.station, row.station_tier, row.level], [r.out, r.n ?? 1, r.station, r.stationTier, r.level ?? 1], r.id);
    const mine = inputs.filter((x) => x.recipe === r.id).map((x) => [x.item, x.n]).sort();
    assert.deepEqual(mine, r.inputs.map((i) => [i.id, i.n]).sort(), r.id + " inputs");
  }
  const cfg = (await pg.query("select value from vm_config where key = 'homestead'")).rows[0]?.value;
  assert.deepEqual(cfg, { step: PLOT.step, reach: PLOT.reach,
    station_reach: BASE_STATION_REACH, limit: BUILD_LIMIT, chest_stack: 99,
    minX: WORLD_BOUNDS.minX, maxX: WORLD_BOUNDS.maxX, minZ: WORLD_BOUNDS.minZ, maxZ: WORLD_BOUNDS.maxZ, grid_z: GRID_Z });
}

test("GP-homesteads J2-1: the seeded homestead content equals the TypeScript data", async () => {
  await assertHomeContent(db.pg);
  // every playable item is in the realm, town items unchanged
  const ids = new Set((await db.pg.query("select id from vm_item_defs")).rows.map((r) => r.id));
  for (const id of Object.keys(PLAY_ITEMS)) assert.ok(ids.has(id), id);
  for (const d of Object.values(ITEMS)) assert.equal((await one(homeItemSql + " where id = $1", [d.id])).value, d.value, d.id);
  // the two numbers the solo build rules use without naming them
  const save = readFileSync(new URL("../src/net/homestead-save.ts", import.meta.url), "utf8");
  assert.match(save, /WORLD_BOUNDS\.minX/, "world bounds as in homestead-save.ts");
  assert.match(save, /PLOT\.reach/, "plot reach as in homestead-save.ts");
  assert.match(save, /slot\.n >= 99\b/, "99 per chest stack as in homestead-save.ts");
});

test("GP-homesteads J2-1: town crafting never matches a homestead recipe", async () => {
  const s = await setup("Hearth");
  for (const r of BASE_RECIPES) for (const i of r.inputs) await give(s.c.id, i.id, i.n);
  const before = (await me(s)).crafts;
  for (const r of BASE_RECIPES) {
    await assert.rejects(call("vm_craft", { ...s.args, p_recipe: r.id, p_station: r.station }), /Unknown recipe/, r.id);
  }
  assert.equal((await me(s)).crafts, before, "a refused home recipe is not counted");
  assert.equal((await one("select count(*)::int as n from vm_recipes where id like 'recipe\\_home\\_%'")).n, 0, "vm_recipes holds no home recipe");
});

test("GP-homesteads J2-1: the content tables hold their own rules and are closed to clients", async () => {
  await assert.rejects(db.exec("insert into vm_home_recipes (id, out_item, station, station_tier) values ('x_bad', 'mat_coal', 'base_nowhere', 1)"), /foreign key/);
  await assert.rejects(db.exec("insert into vm_home_recipes (id, out_item, station, station_tier) values ('x_bad', 'mat_coal', 'base_forge', 3)"), /check/);
  await assert.rejects(db.exec("insert into vm_home_piece_defs (kind, name, footprint, cost, station) values ('x_bad', 'X', 'prop', '[]', 'base_x')"), /check/);
  await assert.rejects(db.exec("insert into vm_home_piece_defs (kind, name, footprint, cost) values ('x_bad', 'X', 'tower', '[]')"), /check/);
  await assert.rejects(db.exec("insert into vm_home_recipe_inputs (recipe, item, n) values ('recipe_home_charcoal', 'mat_wood', 0)"), /check|duplicate/);
  const rls = (await db.pg.query("select relname, relrowsecurity from pg_class where relname in ('vm_home_piece_defs', 'vm_home_recipes', 'vm_home_recipe_inputs')")).rows;
  assert.equal(rls.length, 3);
  for (const r of rls) assert.equal(r.relrowsecurity, true, r.relname);
  // no client-callable homestead function yet: only J2-2's internal geometry helpers exist
  const fns = (await db.pg.query("select proname from pg_proc where proname like 'vm\\_home%' order by proname")).rows.map((r) => r.proname);
  assert.deepEqual(fns, HOME_HELPERS);
});

test("GP-homesteads J2-1 (Q2-5): a home good sells at its value, and an imported save still brings none", async () => {
  // sold through vm_sell at value x sell_rate, like solo; gen-seed refuses any recipe that would print crowns
  const row = await one("select value, soulbound from vm_item_defs where id = 'mat_bronze_bar'");
  assert.equal(Math.floor(row.value * SELL_RATE), Math.floor(PLAY_ITEMS.mat_bronze_bar.value * SELL_RATE));
  assert.equal(row.soulbound, false);
  const p = await player();
  const imported = await call("vm_import_character", { ...p, p_payload: { source: "slot1:Hearth", name: "Hearth", look: {},
    items: [{ def: "arm_home_buckler", count: 1 }, { def: "mat_bronze_bar", count: 20 }, { def: "mat_wood", count: 3 }] } });
  const defs = (await db.pg.query("select def from vm_items where character_id = $1", [imported.id])).rows.map((r) => r.def);
  assert.ok(defs.includes("mat_wood"));
  assert.ok(!defs.some((d) => BASE_ITEMS.some((b) => b.id === d)), "no homestead item comes in from a device save");
});

test("GP-homesteads J2-1: the migration runs twice on a schema without the block, then the new seed", async () => {
  const sql = readFileSync(new URL("./migrations/GP-homesteads.sql", import.meta.url), "utf8");
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const seed = readFileSync(new URL("./seed.sql", import.meta.url), "utf8");
  const block = schema.split("-- GP-homesteads begin\n")[1].split("\n-- GP-homesteads end")[0];
  assert.ok(sql.includes(block), "the migration carries the schema block verbatim");
  const fns = [...block.matchAll(/create or replace function (vm_\w+)/g)].map((m) => m[1]).sort();
  assert.deepEqual(fns, HOME_HELPERS, "the block adds only the internal geometry helpers");
  const pg = new PGlite();
  try {
    await pg.exec(schema.replace(block, ""));
    await assert.rejects(pg.query("select 1 from vm_home_recipes"), /does not exist/);
    // a realm seeded before the base items holds the town items; one of them must survive untouched
    for (const d of Object.values(ITEMS)) {
      const r = homeItemRow(d);
      await pg.query(`insert into vm_item_defs (${Object.keys(r).join(", ")}) values (${Object.keys(r).map((_, i) => "$" + (i + 1)).join(", ")})`, Object.values(r));
    }
    await pg.exec("update vm_item_defs set value = 1 where id = 'mat_wood'");
    await pg.exec(sql);
    await pg.exec(sql);
    await assertHomeContent(pg);
    assert.equal((await pg.query("select value from vm_item_defs where id = 'mat_wood'")).rows[0].value, 1, "town items are not rewritten");
    assert.equal((await pg.query("select count(*)::int as n from vm_recipes")).rows[0].n, 0, "town recipes are not touched");
    await pg.exec(seed);
    await pg.exec(sql);
    await assertHomeContent(pg);
  } finally {
    await pg.close();
  }
});

// ------------------------------------------------------------------ GP-homesteads (J2-2): plot tables and geometry
// inside() and supports() are private in homestead.ts, so they are read through placementIssue:
// on an empty plot it says "That is beyond the edge of the world." exactly when inside() is false,
// and an inside roof next to one other piece is refused for support exactly when supports() is false.
const insideTs = (p) => placementIssue(emptyHomestead(), p) !== "That is beyond the edge of the world.";
const supportsTs = (w, ri, rj) => placementIssue({ pieces: [w], chests: {}, bed: null }, { kind: "roof", i: ri, j: rj, turn: 0 }) === null;
const EDGE_CELLS = [-1, 0, 1, 9, 10, 11];

test("GP-homesteads J2-2: vm_home_key, vm_home_point and vm_home_inside equal pieceKey, piecePoint and inside", async () => {
  const rows = (await db.pg.query(`select k.kind, i, j, t, vm_home_key(k.kind, i, j, t) as key, (vm_home_point(k.kind, i, j, t)).*, vm_home_inside(k.kind, i, j, t) as inside
    from vm_home_piece_defs k, unnest($1::int[]) i, unnest($1::int[]) j, generate_series(-1, 4) t`, [EDGE_CELLS])).rows;
  assert.equal(rows.length, Object.keys(BUILD).length * EDGE_CELLS.length ** 2 * 6);
  let inside = 0;
  for (const r of rows) {
    const p = { kind: r.kind, i: r.i, j: r.j, turn: r.t };
    const where = `${r.kind} ${r.i},${r.j} turn ${r.t}`;
    const ok = insideTs(p);
    assert.equal(r.inside, ok, "inside " + where);
    if (!ok) continue;
    inside++;
    assert.equal(r.key, pieceKey(p), "key " + where);
    const at = piecePoint(p);
    assert.ok(Math.abs(r.x - (ZONES.over.ox + at.x)) < 1e-9 && Math.abs(r.z - at.z) < 1e-9, "point " + where);
  }
  assert.ok(inside > 0 && inside < rows.length, "both sides of every edge are covered");
  // unknown kinds and missing numbers are never inside, and have no key
  const odd = await one("select vm_home_inside('x_none', 0, 0, 0) as a, vm_home_inside('wall', null, 0, 0) as b, vm_home_key('x_none', 0, 0, 0) as k");
  assert.deepEqual([odd.a, odd.b, odd.k], [false, false, null]);
});

test("GP-homesteads J2-2: vm_home_supports equals supports for every piece around a roof", async () => {
  const cases = [];
  for (const kind of Object.keys(BUILD)) for (let t = 0; t < 4; t++) for (const [ri, rj] of [[0, 0], [4, 5], [9, 9]])
    for (let i = ri - 1; i <= ri + 2; i++) for (let j = rj - 1; j <= rj + 2; j++) cases.push([kind, i, j, t, ri, rj]);
  const col = (k) => cases.map((c) => c[k]);
  const rows = (await db.pg.query(`select k as kind, i, j, t, ri, rj, vm_home_supports(k, i, j, t, ri, rj) as s
    from unnest($1::text[], $2::int[], $3::int[], $4::int[], $5::int[], $6::int[]) as c(k, i, j, t, ri, rj)`, [0, 1, 2, 3, 4, 5].map(col))).rows;
  assert.equal(rows.length, cases.length);
  let held = 0;
  for (const r of rows) {
    const w = { kind: r.kind, i: r.i, j: r.j, turn: r.t };
    if (!insideTs(w) || !insideTs({ kind: "roof", i: r.ri, j: r.rj, turn: 0 }) || pieceKey(w) === pieceKey({ kind: "roof", i: r.ri, j: r.rj, turn: 0 })) continue;
    const ts = supportsTs(w, r.ri, r.rj);
    assert.equal(r.s, ts, `${r.kind} ${r.i},${r.j} turn ${r.t} under roof ${r.ri},${r.rj}`);
    if (ts) held++;
  }
  assert.ok(held > 0, "some walls hold a roof");
  assert.equal((await one("select vm_home_supports('fence', 0, 0, 0, 0, 0) as s")).s, false, "a fence is not a wall");
  assert.equal((await one("select vm_home_supports('x_none', 0, 0, 0, 0, 0) as s")).s, false);
});

test("GP-homesteads J2-2: plot rows keep their own rules, and a whole plot goes with its character", async () => {
  const s = await setup("Plot");
  const c = s.c.id;
  await db.pg.query("insert into vm_home_plots (character_id) values ($1)", [c]);
  const piece = (key, kind, i, j, turn, tier = 1) =>
    db.pg.query("insert into vm_home_pieces (character_id, key, kind, i, j, turn, tier) values ($1, $2, $3, $4, $5, $6, $7)", [c, key, kind, i, j, turn, tier]);
  const stock = (key, item, n) => db.pg.query("insert into vm_home_stock (character_id, piece_key, item, n) values ($1, $2, $3, $4)", [c, key, item, n]);
  await piece("prop:1:1", "chest", 1, 1, 0);
  await piece("prop:2:2", "base_forge", 2, 2, 0, 2);
  await stock("prop:1:1", "mat_wood", 99);
  await assert.rejects(piece("prop:1:1", "chest", 1, 1, 0), /duplicate key/);
  await assert.rejects(piece("prop:3:3", "x_none", 3, 3, 0), /foreign key/);
  await assert.rejects(piece("prop:3:3", "chest", 3, 3, 4), /check/);
  await assert.rejects(piece("prop:3:3", "chest", 3, 3, 0, 3), /check/);
  await assert.rejects(stock("prop:1:1", "mat_stone", 100), /check/);
  await assert.rejects(stock("prop:1:1", "mat_stone", 0), /check/);
  await assert.rejects(stock("prop:1:1", "x_none", 1), /foreign key/);
  await assert.rejects(stock("prop:9:9", "mat_stone", 1), /foreign key/, "stock needs a piece");
  await assert.rejects(stock("prop:1:1", "mat_wood", 1), /duplicate key/, "one stack per item per chest");
  await assert.rejects(db.pg.query("insert into vm_home_pieces (character_id, key, kind, i, j, turn) values ($1, 'prop:0:0', 'chest', 0, 0, 0)",
    ["00000000-0000-0000-0000-000000000000"]), /foreign key/, "pieces need a plot");
  // a chest that still holds a stack cannot be removed; an empty one can
  await assert.rejects(db.pg.query("delete from vm_home_pieces where character_id = $1 and key = 'prop:1:1'", [c]), /foreign key/);
  await db.pg.query("delete from vm_home_pieces where character_id = $1 and key = 'prop:2:2'", [c]);
  // deleting the character takes the plot, its pieces and their stock together
  await piece("prop:2:2", "base_forge", 2, 2, 0);
  await db.pg.query("delete from vm_characters where id = $1", [c]);
  for (const t of ["vm_home_plots", "vm_home_pieces", "vm_home_stock"]) {
    assert.equal((await one(`select count(*)::int as n from ${t} where character_id = $1`, [c])).n, 0, t);
  }
  const rls = (await db.pg.query("select relname, relrowsecurity from pg_class where relname in ('vm_home_plots', 'vm_home_pieces', 'vm_home_stock')")).rows;
  assert.equal(rls.length, 3);
  for (const r of rls) assert.equal(r.relrowsecurity, true, r.relname);
});

test("GP-homesteads J2-2: the geometry helpers stay internal, and a re-run of the migration keeps every plot", async () => {
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const api = JSON.parse("[" + /api text\[\] := array\[([^\]]*)\]/.exec(schema)[1].replace(/'/g, '"') + "]");
  for (const f of HOME_HELPERS) assert.ok(!api.includes(f), f + " is not client API");
  const { REALM_API } = await import("../src/net/api.ts");
  for (const f of HOME_HELPERS) assert.ok(!REALM_API.includes(f), f + " is not in REALM_API");
  await assert.rejects(call("vm_home_key", { p_kind: "wall" }), /Unknown function/);
  const sql = readFileSync(new URL("./migrations/GP-homesteads.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("-- ------------------------------------------------------------------ privileges"), "the migration re-runs the privileges pass");
  const s = await setup("Keeper");
  await db.pg.query("insert into vm_home_plots (character_id, rev) values ($1, 7)", [s.c.id]);
  await db.pg.query("insert into vm_home_pieces (character_id, key, kind, i, j, turn) values ($1, 'prop:4:4', 'chest', 4, 4, 0)", [s.c.id]);
  await db.pg.query("insert into vm_home_stock (character_id, piece_key, item, n) values ($1, 'prop:4:4', 'mat_iron', 12)", [s.c.id]);
  await db.exec(sql);
  await db.exec(sql);
  assert.equal((await one("select rev from vm_home_plots where character_id = $1", [s.c.id])).rev, 7);
  assert.equal((await one("select n from vm_home_stock where character_id = $1 and piece_key = 'prop:4:4' and item = 'mat_iron'", [s.c.id])).n, 12);
  await assertHomeContent(db.pg);
});

// ---- MP-11: who actually fought (vm_mob_engage, vm_engagements, spawn generations)
const spot = (m) => [ZONES[m[4]].ox + m[2], m[3]];
const engage = (s, key, m = MOB_SPAWNS.find((x) => x[0] === key), at = spot(m)) => call("vm_mob_engage", { ...s.args, p_mob: key, p_x: at[0], p_z: at[1] });
const engaged = async (w, key, chars) => Promise.all(chars.map(async (c) => (await one("select vm_engaged($1::uuid, $2, $3::uuid) as e", [w, key, c])).e));
const rows = async (w, key) => (await db.pg.query("select character_id, spawn_gen from vm_engagements where world_id = $1 and mob = $2 order by spawn_gen, character_id", [w, key])).rows;

for (const n of [1, 2, 3, 4]) {
  test(`MP-11 n = ${n}: every character that engages a foe is recorded once for its spawn generation; a bystander is not`, async () => {
    const a = await setup("Eng" + n);
    const party = [a];
    for (let i = 1; i < n; i++) party.push(await joiner(a.w, "Eng" + n + "-" + i));
    const m = MOB_SPAWNS.find((x) => x[0] === "w1");
    for (const s of party) await place(s.c.id, a.w.id, m[4], m[2], m[3]);
    // a fifth member, in another zone, never fights
    const far = await joiner(a.w, "Bystander" + n).catch(() => null);
    if (far) await place(far.c.id, a.w.id, "keep", 0, 0);
    assert.deepEqual(await rows(a.w.id, "w1"), [], "nobody has engaged yet");
    for (const s of party) {
      const r = await engage(s, "w1");
      assert.deepEqual(r, { ok: true, gen: 1, new: true });
    }
    // asking again changes nothing (idempotent): the same rows, not new
    for (const s of party) assert.deepEqual(await engage(s, "w1"), { ok: true, gen: 1, new: false });
    assert.equal((await rows(a.w.id, "w1")).length, n);
    assert.deepEqual(await engaged(a.w.id, "w1", party.map((s) => s.c.id)), party.map(() => true));
    if (far) {
      assert.deepEqual(await engaged(a.w.id, "w1", [far.c.id]), [false], "a player who never fought is not engaged");
      await assert.rejects(engage(far, "w1"), /not near you/, "and cannot engage from another zone");
    }
  });
}

test("MP-11 spawn generations: a death starts the next life; the old life's engagements stop counting and are dropped", async () => {
  const a = await setup("Gen");
  const b = await joiner(a.w, "GenB");
  const m = MOB_SPAWNS.find((x) => x[0] === "w1");
  await place(b.c.id, a.w.id, m[4], m[2], m[3]);
  assert.equal((await one("select vm_spawn_gen($1::uuid, 'w1') as g", [a.w.id])).g, 1, "a fresh world: generation 1");
  await place(a.c.id, a.w.id, m[4], m[2], m[3]);
  assert.deepEqual(await engage(a, "w1"), { ok: true, gen: 1, new: true });
  assert.deepEqual(await engage(b, "w1"), { ok: true, gen: 1, new: true });
  // the foe dies (the existing claim path records it): the next life is generation 2
  const first = await call("vm_loot", { ...a.args, p_mob: "w1" });
  assert.equal(first.dup, false);
  assert.equal((await one("select vm_spawn_gen($1::uuid, 'w1') as g", [a.w.id])).g, 2);
  assert.equal((await one("select mob_gen->>'w1' as g from vm_worlds where id = $1", [a.w.id])).g, "1", "one death so far");
  // engaging a dead foe records nothing
  assert.deepEqual(await engage(b, "w1"), { ok: true, dead: true, gen: 2 });
  assert.deepEqual(await engaged(a.w.id, "w1", [a.c.id, b.c.id]), [false, false], "the dead life's engagements no longer count for the next one");
  // it respawns: only B fights it this time
  await db.exec(`update vm_worlds set dead_mobs = dead_mobs || jsonb_build_object('w1', (now() - interval '1 second')) where id = '${a.w.id}'`);
  assert.equal((await one("select mob_gen->>'w1' as g from vm_worlds where id = $1", [a.w.id])).g, "2", "writing the death time again counts as another death");
  assert.deepEqual(await engage(b, "w1"), { ok: true, gen: 3, new: true });
  assert.deepEqual((await rows(a.w.id, "w1")).map((r) => [r.character_id === b.c.id, r.spawn_gen]), [[true, 3]], "older lives are dropped");
  assert.deepEqual(await engaged(a.w.id, "w1", [a.c.id, b.c.id]), [false, true]);
});

test("MP-11 forgeries are refused or leave no lasting effect (the engagement part of MPT-20)", async () => {
  const a = await setup("Forge");
  const out = await setup("Outsider");
  const m = MOB_SPAWNS.find((x) => x[0] === "w1");
  const [x, z] = spot(m);
  await place(a.c.id, a.w.id, m[4], m[2], m[3]);
  // not a member of this world / not my character
  await assert.rejects(call("vm_mob_engage", { ...out.p, p_world: a.w.id, p_char: out.c.id, p_mob: "w1", p_x: x, p_z: z }), /Not in this world/);
  await assert.rejects(call("vm_mob_engage", { ...out.p, p_world: a.w.id, p_char: a.c.id, p_mob: "w1", p_x: x, p_z: z }));
  // a foe that does not exist
  await assert.rejects(engage(a, "nope", [m[0], m[1], m[2], m[3], m[4]], [x, z]), /Unknown foe/);
  // a claimed point the heartbeat would not accept: 200 m from the last saved position, an instant later
  await assert.rejects(call("vm_mob_engage", { ...a.args, p_mob: "w1", p_x: x + 200, p_z: z }), /not near you/);
  // a point that is reachable but far from the foe's ground
  await place(a.c.id, a.w.id, m[4], m[2] + 150, m[3], { ago: 60 });
  await assert.rejects(call("vm_mob_engage", { ...a.args, p_mob: "w1", p_x: x + 150, p_z: z }), /not near you/);
  // a foe of another zone
  await assert.rejects(engage(a, MOB_SPAWNS.find((q) => q[4] !== m[4])[0]), /not near you/);
  assert.deepEqual(await rows(a.w.id, "w1"), [], "none of it left a row");
  // no way to write or read the table through the client roles' API: it is not a function the client can call
  const { REALM_API } = await import("../src/net/api.ts");
  assert.ok(REALM_API.includes("vm_mob_engage") && !REALM_API.includes("vm_engaged") && !REALM_API.includes("vm_spawn_gen"));
});

test("MP-11 at most four new engagements a second per character; repeats are free", async () => {
  const a = await setup("Rate");
  const m0 = MOB_SPAWNS.find((x) => x[0] === "w1");
  const near = MOB_SPAWNS.filter((q) => q[4] === m0[4]).sort((p, q) => Math.hypot(p[2] - m0[2], p[3] - m0[3]) - Math.hypot(q[2] - m0[2], q[3] - m0[3])).slice(0, 6);
  assert.ok(near.every((q) => Math.hypot(q[2] - m0[2], q[3] - m0[3]) < 60), "six foes within reach of one spot");
  await place(a.c.id, a.w.id, m0[4], m0[2], m0[3]);
  const [px, pz] = spot(m0);
  const outcome = [];
  for (const q of near) outcome.push(await call("vm_mob_engage", { ...a.args, p_mob: q[0], p_x: px, p_z: pz }));
  assert.deepEqual(outcome.map((r) => r.ok), [true, true, true, true, false, false]);
  assert.equal(outcome[4].limited, true);
  // a repeat of one already engaged is not counted
  assert.deepEqual(await call("vm_mob_engage", { ...a.args, p_mob: near[0][0], p_x: px, p_z: pz }), { ok: true, gen: 1, new: false });
  // a second later the rate is open again
  await db.exec(`update vm_members set engage_at = now() - interval '2 seconds' where character_id = '${a.c.id}'`);
  assert.equal((await call("vm_mob_engage", { ...a.args, p_mob: near[4][0], p_x: px, p_z: pz })).ok, true);
  assert.equal((await db.pg.query("select 1 from vm_engagements where world_id = $1 and mob = $2", [a.w.id, near[5][0]])).rows.length, 0, "the limited one was not recorded");
});

test("MP-11 changes nothing for solo or for the claim path (MPT-26): vm_loot pays exactly as before with or without engagements", async () => {
  const solo = await setup("SoloA");
  const withEng = await setup("SoloB");
  const m = MOB_SPAWNS.find((x) => x[0] === "w1");
  await place(withEng.c.id, withEng.w.id, m[4], m[2], m[3]);
  await engage(withEng, "w1");
  await setXp(solo.c.id, 0);
  const a = await loot(solo, "w1");
  const b = await call("vm_loot", { ...withEng.args, p_mob: "w1" });
  assert.equal(b.xp_gained, a.xp_gained);
  assert.equal(b.dup, false);
  assert.equal(a.dup, false);
  assert.equal((await call("vm_loot", { ...withEng.args, p_mob: "w1" })).dup, true, "a second claim is still a duplicate");
  // a foe never engaged is still paid by vm_loot: the reward rules are MP-12's to change
  const c = await loot(solo, "w2");
  assert.equal(c.dup, false);
});

test("MP-11 is additive: the new table and columns load over an older world, and the schema reapplies", async () => {
  const cols = (await db.pg.query("select column_name from information_schema.columns where table_name in ('vm_worlds','vm_members','vm_engagements') and column_name in ('mob_gen','engage_at','engage_n','spawn_gen')")).rows.map((r) => r.column_name).sort();
  assert.deepEqual(cols, ["engage_at", "engage_n", "mob_gen", "spawn_gen"]);
  const sql = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  await db.exec(sql);
  await db.exec(sql);
  assert.equal((await one("select count(*)::int as n from pg_trigger where tgname = 'vm_worlds_mob_gen'")).n, 1);
});

// ---- MP-12: one death per foe, personal rewards (vm_mob_killed, vm_mob_reward)
const spawnOf = (key) => MOB_SPAWNS.find((x) => x[0] === key);
const killedAt = (s, key, at) => call("vm_mob_killed", { ...s.args, p_mob: key, p_x: at[0], p_z: at[1] });
const reward = (s, key) => call("vm_mob_reward", { ...s.args, p_mob: key });
/** A party standing at a foe, everyone engaged, one of them (the first) holding the zone's runner lease. */
async function fightParty(n, key = "w1", tag = "R") {
  const a = await setup(tag + n);
  const party = [a];
  for (let i = 1; i < n; i++) party.push(await joiner(a.w, tag + n + "-" + i));
  const m = spawnOf(key);
  for (const s of party) await place(s.c.id, a.w.id, m[4], m[2], m[3]);
  for (const s of party) assert.equal((await engage(s, key)).ok, true);
  assert.equal((await claim(a, m[4], "runner-" + tag + n)).granted, true);
  return { a, party, m, at: spot(m) };
}
const aged = (w, key, s = 10) => db.exec(`update vm_engagements set first_at = first_at - interval '${s} seconds', last_at = last_at - interval '${s} seconds' where world_id = '${w}' and mob = '${key}'`);
const solo12 = { 1: 12, 2: Math.round(12 / 1.6), 3: Math.round(12 / 2.1), 4: Math.round(12 / 2.6) };

for (const n of [1, 2, 3, 4]) {
  test(`MP-12 n = ${n}: one death, personal XP split by party size, own roll, kill credit for each (MPT-09, MPT-21, SEC-08)`, async () => {
    const { a, party, at } = await fightParty(n);
    // SEC-08: a kill faster than the fighters could manage is refused and logged
    const fast = await killedAt(a, "w1", at);
    assert.deepEqual(fast, { ok: false, why: "too_fast" });
    assert.equal((await one("select count(*)::int as c from vm_kill_log where why = 'too_fast' and world_id = $1", [a.w.id])).c, 1, "logged");
    assert.equal((await one("select dead_mobs ? 'w1' as d from vm_worlds where id = $1", [a.w.id])).d, false, "the foe stands");
    // someone who is not the runner cannot report a kill
    if (n > 1) assert.deepEqual(await killedAt(party[1], "w1", at), { ok: false, why: "lease" });
    await aged(a.w.id, "w1");
    const k = await killedAt(a, "w1", at);
    assert.deepEqual(k, { ok: true, gen: 1, n });
    assert.deepEqual(await killedAt(a, "w1", at), { ok: true, dup: true, gen: 1 }, "reporting it twice is harmless");
    assert.equal((await one("select mob_gen->>'w1' as g from vm_worlds where id = $1", [a.w.id])).g, "1");
    // a bystander in the same zone, 60 m away, never engaged: refused
    const far = await joiner(a.w, "Far" + n).catch(() => null);
    if (far) {
      await place(far.c.id, a.w.id, "over", at[0] - ZONES.over.ox + 60, at[1]);
      assert.deepEqual(await reward(far, "w1"), { ok: false, why: "not_eligible" });
    }
    for (const s of party) {
      const before = await me(s);
      const r = await reward(s, "w1");
      assert.equal(r.ok, true);
      assert.equal(r.xp_gained, solo12[n], `${n} fighters: XP is 12 / xp_split`);
      assert.equal(r.n, n);
      assert.equal((await me(s)).xp, before.xp + solo12[n]);
      assert.equal((await one("select kills, kill_counts->>'wolf' as w from vm_characters where id = $1", [s.c.id])).kills, 1, "kill credit, in full, for each");
      assert.deepEqual(await reward(s, "w1"), r, "a retry gets the stored answer, exactly");
    }
    assert.equal((await one("select count(*)::int as c from vm_rewards where world_id = $1", [a.w.id])).c, n, "each character paid once");
    // vm_loot knows the foe is dead: nobody is paid twice through the old path
    assert.equal((await call("vm_loot", { ...party[0].args, p_mob: "w1" })).dup, true);
  });
}

test("MP-12 MPT-21: three players claim at once, twice each, and again after a reconnect: paid exactly once each", async () => {
  const { a, party, at } = await fightParty(3, "w1", "Race");
  await aged(a.w.id, "w1");
  assert.equal((await killedAt(a, "w1", at)).ok, true);
  const out = await Promise.all(party.flatMap((s) => [reward(s, "w1"), reward(s, "w1")]));
  for (const [i, s] of party.entries()) assert.deepEqual(out[2 * i], out[2 * i + 1], "both claims got the same answer");
  assert.equal((await one("select count(*)::int as c from vm_rewards where world_id = $1", [a.w.id])).c, 3);
  for (const s of party) {
    const again = await call("vm_enter", s.args).then(() => reward(s, "w1"));
    assert.equal(again.xp_gained, solo12[3]);
    assert.equal((await one("select kills from vm_characters where id = $1", [s.c.id])).kills, 1);
  }
  assert.equal((await one("select count(*)::int as c from vm_kills where world_id = $1 and mob = 'w1'", [a.w.id])).c, 1, "the foe was consumed once");
});

test("MP-12 SEC-07: a reward for a foe nobody killed, or only one that fell to vm_loot, is refused", async () => {
  const { a, party, at } = await fightParty(2, "w1", "Sec7");
  assert.deepEqual(await reward(a, "w1"), { ok: false, why: "not_killed" }, "engaged but still standing");
  const never = await joiner(a.w, "NeverFought");
  const m = spawnOf("w1");
  await place(never.c.id, a.w.id, m[4], m[2], m[3]);
  assert.deepEqual(await reward(never, "w1"), { ok: false, why: "not_killed" });
  // the legacy path kills it
  assert.equal((await call("vm_loot", { ...a.args, p_mob: "w1" })).dup, false);
  assert.deepEqual(await reward(a, "w1"), { ok: false, why: "not_killed" }, "vm_loot's death is not a vm_mob_killed death");
  assert.deepEqual(await killedAt(a, "w1", at), { ok: false, why: "dead" });
  await aged(a.w.id, "w1");
  assert.equal((await one("select count(*)::int as c from vm_rewards where world_id = $1", [a.w.id])).c, 0);
});

test("MP-12 vm_mob_killed: lease, engagement, position and foe are all checked", async () => {
  const { a, party, at } = await fightParty(2, "w1", "Kchk");
  await aged(a.w.id, "w1");
  const b = party[1];
  assert.deepEqual(await killedAt(b, "w1", at), { ok: false, why: "lease" }, "not the runner");
  await lapse(a.c.id);
  assert.deepEqual(await killedAt(a, "w1", at), { ok: false, why: "lease" }, "a lapsed lease");
  assert.equal((await claim(a, "over", "runner-again")).granted, true);
  assert.deepEqual(await killedAt(a, "w1", [at[0] + 200, at[1]]), { ok: false, why: "far" });
  await assert.rejects(call("vm_mob_killed", { ...a.args, p_mob: "nope", p_x: 0, p_z: 0 }), /Unknown foe/);
  const out = await setup("Outsider");
  await assert.rejects(call("vm_mob_killed", { ...out.args, p_world: a.w.id, p_mob: "w1", p_x: at[0], p_z: at[1] }), /./, "not a member");
  // nobody engaged w2: its kill is refused
  await place(a.c.id, a.w.id, "over", spawnOf("w2")[2], spawnOf("w2")[3]);
  assert.deepEqual(await killedAt(a, "w2", spot(spawnOf("w2"))), { ok: false, why: "unengaged" });
  assert.equal((await one("select count(*)::int as c from vm_kills where world_id = $1", [a.w.id])).c, 0, "nothing was recorded by any refusal");
});

test("MP-12 eligibility: an assist counts only near the death and only with the pack engaged in the last 20 s", async () => {
  const { a, party, at } = await fightParty(2, "w3", "Assist");
  const helper = await joiner(a.w, "Helper");
  const w4 = spawnOf("w4");
  await place(helper.c.id, a.w.id, w4[4], w4[2], w4[3]);
  assert.equal((await engage(helper, "w4")).ok, true, "the helper fights a packmate, not w3");
  const idle = await joiner(a.w, "Idle");
  await place(idle.c.id, a.w.id, w4[4], w4[2], w4[3]);
  await aged(a.w.id, "w3");
  assert.equal((await killedAt(a, "w3", at)).n, 2, "only the two who fought w3 divide the XP");
  const assist = await reward(helper, "w3");
  assert.equal(assist.ok, true, "within 30 m of the death, having engaged a packmate just now");
  assert.equal(assist.xp_gained, solo12[2]);
  assert.deepEqual(await reward(idle, "w3"), { ok: false, why: "not_eligible" }, "nearby, but never engaged anything");
  // and an assist too far from the death
  await place(helper.c.id, a.w.id, "over", at[0] - ZONES.over.ox + 45, at[1]);
  await db.exec(`delete from vm_rewards where character_id = '${helper.c.id}'`);
  assert.deepEqual(await reward(helper, "w3"), { ok: false, why: "not_eligible" });
});

test("MP-12 the claim window: 30 s after the death an unpaid claim is late; a paid one is still answered", async () => {
  const { a, party, at } = await fightParty(2, "w1", "Late");
  await aged(a.w.id, "w1");
  assert.equal((await killedAt(a, "w1", at)).ok, true);
  const first = await reward(a, "w1");
  await db.exec(`update vm_kills set killed_at = now() - interval '31 seconds' where world_id = '${a.w.id}'`);
  assert.deepEqual(await reward(party[1], "w1"), { ok: false, why: "late" });
  assert.deepEqual(await reward(a, "w1"), first, "a character already paid gets the same answer");
});

test("MP-12 each life of a foe is its own death: the next generation pays again, the last one's rows are dropped", async () => {
  const { a, party, at } = await fightParty(2, "w1", "Lives");
  await aged(a.w.id, "w1");
  assert.equal((await killedAt(a, "w1", at)).gen, 1);
  for (const s of party) assert.equal((await reward(s, "w1")).ok, true);
  await db.exec(`update vm_worlds set dead_mobs = dead_mobs || jsonb_build_object('w1', (now() - interval '1 second')) where id = '${a.w.id}'`);
  // gen 2 is a bump of the death record itself; engage the foe's third life
  for (const s of party) assert.equal((await engage(s, "w1")).gen, 3);
  assert.equal((await one("select count(*)::int as c from vm_kills where world_id = $1", [a.w.id])).c, 1);
  await aged(a.w.id, "w1");
  const k = await killedAt(a, "w1", at);
  assert.equal(k.ok, true);
  assert.equal(k.gen, 3);
  const r = await reward(party[1], "w1");
  assert.equal(r.ok, true);
  assert.equal(r.gen, 3);
  assert.equal((await one("select count(*)::int as c from vm_rewards where world_id = $1 and spawn_gen = 1", [a.w.id])).c, 0, "the first life's payments are dropped");
});

test("MP-12 loot: crowns are not thinned, a unique never drops from a normal foe, and the split and the revive pool are data", async () => {
  for (const [n, want] of [[1, 1.0], [2, 1.6], [3, 2.1], [4, 2.6], [7, 2.6], [0, 1.0]]) assert.equal((await one("select vm_xp_split($1::int) as s", [n])).s, want);
  for (const [n, want] of [[1, 0], [2, 2], [3, 2], [4, 3], [6, 3]]) assert.equal((await one("select vm_revive_pool($1::int) as p", [n])).p, want);
  const uniq = (await one("select id from vm_item_defs where soulbound limit 1")).id;
  const { a, party, at } = await fightParty(4, "w1", "Loot");
  const saved = (await db.pg.query("select item, n, chance from vm_loot where kind = 'wolf'")).rows;
  await db.exec(`delete from vm_loot where kind = 'wolf'`);
  await db.exec(`insert into vm_loot (kind, item, n, chance) values ('wolf', 'coin_crown', 2, 1), ('wolf', '${uniq}', 1, 1)`);
  try {
    await aged(a.w.id, "w1");
    assert.equal((await killedAt(a, "w1", at)).n, 4);
    for (const s of party) {
      const r = await reward(s, "w1");
      assert.deepEqual(r.drops, [{ item: "coin_crown", n: 2 }], "a crown for each of four, at full chance; no unique");
      assert.equal(count((await me(s)).items, uniq), 0);
    }
  } finally {
    await db.exec(`delete from vm_loot where kind = 'wolf'`);
    for (const r of saved) await db.pg.query("insert into vm_loot (kind, item, n, chance) values ('wolf', $1, $2, $3)", [r.item, r.n, r.chance]);
  }
});

test("MP-12 solo is identical (MPT-26): vm_loot is not changed and the new functions are the only addition to the API", async () => {
  const { REALM_API } = await import("../src/net/api.ts");
  const s = await setup("SoloMP12");
  const r1 = await loot(s, "w1");
  assert.equal(r1.dup, false);
  assert.equal(r1.xp_gained, 12, "a solo kill pays the full XP, as before");
  assert.equal((await loot(s, "w1")).dup, true);
  assert.ok(REALM_API.includes("vm_mob_killed") && REALM_API.includes("vm_mob_reward"));
  for (const hidden of ["vm_kill_refuse", "vm_xp_split", "vm_revive_pool"]) assert.ok(!REALM_API.includes(hidden), hidden + " is internal");
  for (const t of ["vm_kills", "vm_rewards", "vm_kill_log", "vm_mob_hp"]) {
    assert.equal((await one("select to_regclass($1) is not null as e", [t])).e, true, t);
    assert.equal((await one("select relrowsecurity as r from pg_class where relname = $1", [t])).r, true, t + " has RLS on");
  }
});

// ---- MP-13: standing still in a boss fight no longer pays (vm_boss_rules, vm_boss_presence, vm_boss_eligible)
const grantsOf = async (w, boss = "boe") => (await db.pg.query("select character_id from vm_grants where world_id = $1 and boss = $2", [w, boss])).rows.map((r) => r.character_id).sort();
/** Saved positions at the given seconds ago (oldest first): what a heartbeat every few seconds leaves behind. */
async function beats(chars, w, agos) {
  for (const ago of agos) {
    for (const c of chars) await db.exec(`update vm_members set pos_at = now() - interval '${ago} seconds', last_seen = now() where character_id = '${c}' and world_id = '${w}'`);
  }
}
const every5 = (from, to = 0) => { const a = []; for (let t = from; t >= to; t -= 5) a.push(t); return a; };
/** A boss fight sixty seconds old: each given character has dealt `dmg[i]` and was there for the listed beats. */
async function agedFight(lead, members, dmg, presence) {
  const w = lead.w.id;
  const boss = await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
  const max = boss.boe.max, fight = boss.boe.fight;
  for (const [i, s] of members.entries()) if (dmg[i] > 0) await db.exec(`insert into vm_boss_hits (world_id, boss, character_id, fight, dmg, at) values ('${w}', 'boe', '${s.c.id}', ${fight}, ${Math.round(dmg[i] * max)}, now() - interval '60 seconds')`);
  if (!members.some((_, i) => dmg[i] > 0)) throw new Error("someone must have hit");
  for (const [i, s] of members.entries()) await beats([s.c.id], w, presence[i]);
  await db.exec(`update vm_worlds set boss = jsonb_set(boss, '{boe,hp}', '1') where id = '${w}'`);
  return { max, fight };
}
const finish = (s) => call("vm_boss_hit", { ...s.args, p_heavy: false, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false, p_boss: "boe" });

for (const n of [1, 2, 3, 4]) {
  test(`MP-13 n = ${n}: with the strict rule an idle member in the arena is not paid, the fighters are (SEC-17, MPT-26 for n = 1)`, async () => {
    const { lead, all } = await party(n);
    // the idle member: in the arena the whole fight, never hit (the fourth seat when four play; a fifth never fits)
    const fighters = n < 4 ? all : all.slice(0, 3);
    let idle = n < 4 ? await joiner(lead.w, "Idle" + n) : all[3];
    if (n < 4) await place(idle.c.id, lead.w.id, "kennel", BOSSES.boe.x - 3, BOSSES.boe.z + 2);
    assert.equal((await call("vm_boss_rules", lead.args)).rule, "fight");
    const members = [...fighters, idle];
    const share = 1 / fighters.length;
    const full = every5(60);
    await agedFight(lead, members, [...fighters.map(() => share), 0], members.map(() => full));
    const r = await finish(fighters[0]);
    assert.equal(r.dead, true);
    assert.deepEqual(await grantsOf(lead.w.id), fighters.map((s) => s.c.id).sort(), "every fighter paid once; the one who only stood there is not");
    assert.equal(r.granted, true);
    assert.equal(count((await me(idle)).items, BOSSES.boe.rewards[0][0]), 0, "no item for standing still");
    for (const s of fighters) assert.equal((await one("select flags->>'boe' as f from vm_characters where id = $1", [s.c.id])).f, "true");
    assert.equal((await one("select flags->>'boe' as f from vm_characters where id = $1", [idle.c.id])).f, null, "and no boss flag");
  });
}

test("MP-13 the default is unchanged: a world that never asked for the strict rule pays the member who stood there (MPT-26)", async () => {
  const { lead, all } = await party(3);
  await agedFight(lead, all, [1, 0.5, 0], all.map(() => every5(60)));
  assert.equal((await one("select boss_elig from vm_worlds where id = $1", [lead.w.id])).boss_elig, "legacy");
  const r = await finish(all[0]);
  assert.equal(r.dead, true);
  assert.deepEqual(await grantsOf(lead.w.id), all.map((s) => s.c.id).sort(), "the old rule pays everyone in the arena within 60 s, and anyone who hit");
});

test("MP-13 a single poke is not a contribution; a late arrival who did a lot is not paid either (MPT-16)", async () => {
  const { lead, all } = await party(4);
  await call("vm_boss_rules", lead.args);
  const [a, b, poke, late] = all;
  // a and b did the work; poke hit once for 1%; late arrived with 10 s to go and did 30%
  await agedFight(lead, all, [0.35, 0.3, 0.01, 0.3], [every5(60), every5(60), every5(60), every5(10)]);
  await finish(a);
  assert.deepEqual(await grantsOf(lead.w.id), [a.c.id, b.c.id].sort(), "n = 4: the bar is 8.75% of the pool and half the fight");
});

test("MP-13 a reconnect keeps the fight's presence (MPT-15): a gap does not count but nothing is lost", async () => {
  const { lead, all } = await party(2);
  await call("vm_boss_rules", lead.args);
  const [a, b] = all;
  // b drops for fifteen seconds in the middle: 55 s present out of 60 is still over half
  await agedFight(lead, all, [0.5, 0.5], [every5(60), [...every5(60, 40), ...every5(25)]]);
  const pres = async (s) => (await one("select secs from vm_boss_presence where character_id = $1", [s.c.id])).secs;
  assert.ok(Math.abs((await pres(a)) - 60) < 1.5, "a: " + (await pres(a)));
  assert.ok(Math.abs((await pres(b)) - 45) < 1.5, "b: " + (await pres(b)) + " (the 15 s gap is not credited)");
  await finish(a);
  assert.deepEqual(await grantsOf(lead.w.id), all.map((s) => s.c.id).sort());
});

test("MP-13 SEC-18 and the other ways to look busy: arriving, hitting once, or standing in the arena before the fight pays nothing", async () => {
  const { lead, all } = await party(2);
  await call("vm_boss_rules", lead.args);
  const [a, b] = all;
  const extra = await joiner(lead.w, "Reviver");
  await place(extra.c.id, lead.w.id, "kennel", BOSSES.boe.x + 2, BOSSES.boe.z + 2);
  // the third member did nothing a server can see (no damage): a revive is not recorded yet, and is not enough alone (design §5.2)
  await agedFight(lead, [a, b, extra], [0.6, 0.4, 0], [every5(60), every5(60), every5(60)]);
  await finish(a);
  assert.deepEqual(await grantsOf(lead.w.id), [a.c.id, b.c.id].sort());
});

test("MP-13 the strict rule is one-way, members only, and the arena sampling touches nobody outside a live fight", async () => {
  const lead = await setup("Rules");
  const out = await setup("Rules-out");
  await assert.rejects(call("vm_boss_rules", { ...out.args, p_world: lead.w.id }), /./, "not a member");
  assert.equal((await one("select boss_elig from vm_worlds where id = $1", [lead.w.id])).boss_elig, "legacy");
  await call("vm_boss_rules", lead.args);
  await call("vm_boss_rules", lead.args);
  assert.equal((await one("select boss_elig from vm_worlds where id = $1", [lead.w.id])).boss_elig, "fight");
  // before any blow there is no fight: walking into the arena records nothing
  await place(lead.c.id, lead.w.id, "kennel", BOSSES.boe.x, BOSSES.boe.z);
  await beats([lead.c.id], lead.w.id, [20, 10, 0]);
  assert.equal((await one("select count(*)::int as c from vm_boss_presence where world_id = $1", [lead.w.id])).c, 0);
  const { REALM_API } = await import("../src/net/api.ts");
  assert.ok(REALM_API.includes("vm_boss_rules"));
  assert.ok(!REALM_API.includes("vm_boss_eligible") && !REALM_API.includes("vm_members_presence"));
});

// ---- MP-14: downed players can be rescued, fairly (vm_down, vm_revive_start/finish/cancel, vm_down_status)
const downCall = (s, at) => call("vm_down", { ...s.args, p_x: at[0], p_z: at[1] });
const rStart = (s, t) => call("vm_revive_start", { ...s.args, p_target: t.c.id });
const rFinish = (s, t) => call("vm_revive_finish", { ...s.args, p_target: t.c.id });
const rCancel = (s, t, extra = {}) => call("vm_revive_cancel", { ...s.args, p_target: t.c.id, ...extra });
const dStatus = (s) => call("vm_down_status", s.args);
const worldXZ = (zone, x, z) => [ZONES[zone].ox + x, z];
/** The attempt started `secs` ago. */
const ageAttempt = (secs) => db.exec(`update vm_revives set started_at = started_at - interval '${secs} seconds' where finished_at is null and cancelled_at is null`);
async function downParty(n, zone = "over", at = [4, -22]) {
  const all = [await setup("Dn" + n)];
  for (let i = 1; i < n + 1; i++) all.push(await joiner(all[0].w, "Dn" + n + "-" + i));
  // all[0] is the one who falls; the others stand around them
  for (const [i, s] of all.entries()) await place(s.c.id, all[0].w.id, zone, at[0] + (i ? 0.6 * i : 0), at[1]);
  return all;
}

for (const n of [1, 2, 3, 4]) {
  test(`MP-14 n = ${n}: a downed player is pulled up by a partner after the channel, at 30% health, with the cooldown set (MPT-18)`, async () => {
    // n = 1: the only player in the world: no downed state (death works as it always has)
    if (n === 1) {
      const lone = await setup("LoneDown");
      await place(lone.c.id, lone.w.id, "over", 4, -22);
      assert.deepEqual(await downCall(lone, worldXZ("over", 4, -22)), { ok: false, why: "solo" });
      assert.equal((await dStatus(lone)).state, "up");
      return;
    }
    const all = await downParty(n - 1, "over");
    const [b] = all; // b falls, the others stand by
    const rescuers = all.slice(1);
    const where = worldXZ("over", 4, -22);
    assert.deepEqual((await downCall(b, where)).ok, true);
    assert.equal((await dStatus(b)).state, "down");
    assert.equal((await rStart(rescuers[0], b)).ok, true);
    assert.deepEqual(await rFinish(rescuers[0], b), { ok: false, why: "too_soon" }, "not before the channel is over");
    await ageAttempt(3.1);
    const ok = await rFinish(rescuers[0], b);
    assert.equal(ok.ok, true);
    assert.equal(ok.hp_frac, 0.30);
    assert.equal(ok.iframe, 2);
    const st = await dStatus(b);
    assert.equal(st.state, "revived");
    assert.equal(st.token, ok.token, "the target reads the server's token");
    assert.equal((await one("select hp, max_hp from vm_characters where id = $1", [b.c.id])).hp, Math.round(0.3 * (await one("select max_hp from vm_characters where id = $1", [b.c.id])).max_hp));
    // the rescuer cannot do it again at once: cooldown; and nobody can revive someone who is up
    assert.deepEqual(await rStart(rescuers[0], b), { ok: false, why: "not_downed" });
    await downCall(b, where);
    assert.deepEqual(await rStart(rescuers[0], b), { ok: false, why: "cooldown" });
    if (rescuers.length > 1) assert.equal((await rStart(rescuers[1], b)).ok, true, "another partner is not on cooldown");
  });
}

test("MP-14 SEC-04: nobody revives from far away, on a forged call, themselves, or someone who is not down", async () => {
  const [b, a, far] = await downParty(2, "over");
  const where = worldXZ("over", 4, -22);
  assert.deepEqual(await rStart(a, b), { ok: false, why: "not_downed" });
  assert.deepEqual(await rFinish(a, b), { ok: false, why: "no_attempt" });
  await downCall(b, where);
  await place(far.c.id, b.w.id, "over", 40, -22);
  assert.deepEqual(await rStart(far, b), { ok: false, why: "far" }, "too far from where they fell");
  assert.deepEqual(await rStart(b, b), { ok: false, why: "self" });
  await place(far.c.id, b.w.id, "kingdom", 4, -22);
  assert.deepEqual(await rStart(far, b), { ok: false, why: "far" }, "another zone");
  // a downed player cannot be a rescuer
  await downCall(a, worldXZ("over", 4.6, -22));
  assert.deepEqual(await rStart(a, b), { ok: false, why: "downed" });
  // finishing without starting, or for a target that was never down, does nothing
  assert.equal((await dStatus(b)).state, "down", "still down: nothing above revived them");
  // an outsider cannot touch the world
  const out = await setup("Outside14");
  await assert.rejects(call("vm_revive_start", { ...out.args, p_world: b.w.id, p_target: b.c.id }), /./);
  await assert.rejects(call("vm_down", { ...out.args, p_world: b.w.id, p_x: 0, p_z: 0 }), /./);
  // a forged position for the fall is refused
  const c2 = await joiner(b.w, "Liar").catch(() => null);
  if (c2) await assert.rejects(downCall(c2, worldXZ("over", 300, 300)), /not where you say/);
});

test("MP-14 MPT-19: a revive that is interrupted is cancelled; nothing is spent; the rescuer may start again", async () => {
  const [b, a] = await downParty(1, "over");
  const where = worldXZ("over", 4, -22);
  await downCall(b, where);
  assert.equal((await rStart(a, b)).ok, true);
  await ageAttempt(2);
  assert.deepEqual(await rCancel(a, b), { ok: true, cancelled: 1 });
  await ageAttempt(2);
  assert.deepEqual(await rFinish(a, b), { ok: false, why: "no_attempt" }, "a cancelled attempt cannot be finished");
  assert.equal((await dStatus(b)).state, "down", "still down");
  assert.equal((await rStart(a, b)).ok, true, "and the rescuer can start again (no cooldown without a revive)");
  await ageAttempt(3.1);
  assert.equal((await rFinish(a, b)).ok, true);
});

test("MP-14 the runner may cancel a revive for the rescuer it saw hit, nobody else may", async () => {
  const [b, a, c] = await downParty(2, "over");
  await downCall(b, worldXZ("over", 4, -22));
  assert.equal((await rStart(a, b)).ok, true);
  // c is not the runner of the zone
  assert.deepEqual(await rCancel(c, b, { p_rescuer: a.c.id }), { ok: false, why: "lease" });
  assert.equal((await claim(c, "over", "runner-c14")).granted, true);
  assert.deepEqual(await rCancel(c, b, { p_rescuer: a.c.id }), { ok: true, cancelled: 1 });
});

test("MP-14 bleed-out: a revive is refused once the time is up; a second fall within 60 s halves it", async () => {
  const [b, a] = await downParty(1, "over");
  const where = worldXZ("over", 4, -22);
  assert.equal((await downCall(b, where)).bleed, 30);
  assert.equal((await dStatus(b)).state, "down");
  await db.exec(`update vm_members set downed_at = now() - interval '31 seconds' where character_id = '${b.c.id}'`);
  assert.equal((await dStatus(b)).state, "bled_out");
  assert.deepEqual(await rStart(a, b), { ok: false, why: "not_downed" });
  // the next fall, 40 s after the first began, has half the time
  await db.exec(`update vm_members set downed_at = now() - interval '40 seconds' where character_id = '${b.c.id}'`);
  assert.equal((await downCall(b, where)).bleed, 15);
  // a fall long after is a full one again
  await db.exec(`update vm_members set downed_at = now() - interval '5 minutes' where character_id = '${b.c.id}'`);
  assert.equal((await downCall(b, where)).bleed, 30);
  // falling again while already down changes nothing
  assert.equal((await downCall(b, where)).already, true);
});

test("MP-14 a player who woke elsewhere is not downed any more", async () => {
  const [b, a] = await downParty(1, "over");
  await downCall(b, worldXZ("over", 4, -22));
  await call("vm_died", b.args);
  await place(b.c.id, b.w.id, "over", 80, -22);
  await db.exec(`update vm_members set pos_at = now() + interval '5 seconds' where character_id = '${b.c.id}'`);
  assert.deepEqual(await rStart(a, b), { ok: false, why: "not_downed" });
});

test("MP-14 arena rules (MPT-18): 4 s channel, 25% health, 20 s bleed-out, a charge from the shared pool", async () => {
  const boe = BOSSES.boe;
  const { lead, all } = await party(3);
  const [b, a, c] = all;
  await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
  await db.exec(`insert into vm_boss_hits (world_id, boss, character_id, fight, dmg) values ('${lead.w.id}', 'boe', '${a.c.id}', 2, 10)`);
  const here = [ZONES.kennel.ox + boe.x + 3, boe.z];
  await place(b.c.id, lead.w.id, "kennel", boe.x + 3, boe.z);
  for (const [i, who] of [a, c].entries()) await place(who.c.id, lead.w.id, "kennel", boe.x + 3.5 + i * 0.4, boe.z);
  const d = await downCall(b, here);
  assert.deepEqual([d.ok, d.bleed, d.arena], [true, 20, "boe"]);
  const s = await rStart(a, b);
  assert.deepEqual([s.ok, s.need], [true, 4]);
  await ageAttempt(3.5);
  assert.deepEqual(await rFinish(a, b), { ok: false, why: "too_soon" }, "3 s is not enough in an arena");
  await ageAttempt(1);
  const ok = await rFinish(a, b);
  assert.deepEqual([ok.ok, ok.hp_frac, ok.iframe, ok.shaken_s], [true, 0.25, 1.5, 15]);
  assert.equal((await one("select used from vm_revive_use where world_id = $1 and boss = 'boe'", [lead.w.id])).used, 1, "one charge spent");
  // three in the arena: the pool is two; the third revive is refused
  for (const [who, by] of [[b, c], [a, c]]) {
    await db.exec(`update vm_members set downed_at = null, down_revived_at = null where character_id = '${who.c.id}'`);
    assert.equal((await downCall(who, here)).ok, true);
    const r = await rStart(by, who);
    if (r.ok) { await ageAttempt(4.1); assert.equal((await rFinish(by, who)).ok, true); }
    else assert.equal(r.why, "pool");
  }
  assert.equal((await one("select used from vm_revive_use where world_id = $1 and boss = 'boe'", [lead.w.id])).used, 2, "the pool of two is spent");
});

test("MP-14 solo and the API surface (MPT-26)", async () => {
  const { REALM_API } = await import("../src/net/api.ts");
  for (const f of ["vm_down", "vm_revive_start", "vm_revive_finish", "vm_revive_cancel", "vm_down_status"]) assert.ok(REALM_API.includes(f), f);
  for (const f of ["vm_is_downed", "vm_down_arena"]) assert.ok(!REALM_API.includes(f), f + " is internal");
  const lone = await setup("SoloDown");
  await place(lone.c.id, lone.w.id, "over", 2, -22);
  assert.equal((await downCall(lone, worldXZ("over", 2, -22))).why, "solo", "a world with nobody else: death works as it always has");
  assert.equal((await one("select downed_at from vm_members where character_id = $1", [lone.c.id])).downed_at, null, "nothing was recorded");
});

// ---- MP-30: boss fights scale with the party (vm_encounter_join, n_locked, the 20 s grace, the disconnect rule)
const BOE_AT = (i) => worldXZ("kennel", BOSSES.boe.x + [[3, 0], [5, 5], [-2, 0], [0, 8]][i][0], BOSSES.boe.z + [[3, 0], [5, 5], [-2, 0], [0, 8]][i][1]);
const encJoin = (who, i, boss = "boe", at = BOE_AT(i)) => call("vm_encounter_join", { ...who.args, p_boss: boss, p_x: at[0], p_z: at[1] });
const bossJson = async (w, id = "boe") => (await one("select boss -> $2 as b from vm_worlds where id = $1", [w, id])).b;
const CFG_A = [1.0, 2.0, 3.1, 4.3];
const lockAged = (w, s, id = "boe") => db.exec(`update vm_worlds set boss = jsonb_set(boss, '{${id},lock_at}', to_jsonb(extract(epoch from now()) - ${s})) where id = '${w}'`);
async function rulesParty(n, joined = n) {
  const p = await party(n);
  await call("vm_boss_rules", p.lead.args);
  for (let i = 0; i < joined; i++) assert.equal((await encJoin(p.all[i], i)).ok, true, "joined " + i);
  return p;
}

for (const n of [1, 2, 3, 4]) {
  test(`MP-30 the lock sizes the fight for ${n} (Config A, data), solo exactly as today`, async () => {
    const boe = BOSSES.boe;
    const { lead } = await rulesParty(n);
    const boss = await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
    const b = boss.boe;
    const want = Math.round(boe.hp * CFG_A[n - 1]);
    assert.deepEqual([b.n_locked, b.max, b.hp, b.fight], [n, want, want, 2]);
    assert.ok(b.lock_at > 0);
    if (n === 1) assert.equal(b.max, boe.hp, "the solo pool is the base health exactly (MPT-26)");
    assert.deepEqual((await call("vm_encounter_join", { ...lead.args, p_boss: "boe", p_x: BOE_AT(0)[0], p_z: BOE_AT(0)[1] })).counted, false, "already counted this fight");
    assert.deepEqual(noRoster(boss.cookie), { hp: BOSSES.cookie.hp, max: BOSSES.cookie.hp, dead: false, fight: 1 }, "another boss is its own encounter");
    assert.equal((await one("select vm_party('boe', $1) ->> 'revives' as r", [n])).r, String([0, 2, 2, 3][n - 1]), "the party row is data");
  });
}

test("MP-30 a world that did not ask for the strict rule keeps the old formula", async () => {
  const boe = BOSSES.boe;
  const { lead } = await party(3);
  const b = (await call("vm_boss_reset", { ...lead.args, p_boss: "boe" })).boe;
  assert.deepEqual([b.max, b.n_locked], [Math.round(boe.hp * (1 + boe.scale * 2)), undefined]);
  assert.deepEqual(await encJoin(lead, 0), { ok: false, why: "rules" });
});

test("MP-30 grace: a joiner in the first 20 s raises n by one, health proportional (MPT-16)", async () => {
  const boe = BOSSES.boe;
  const { lead, all } = await rulesParty(3, 2);
  assert.equal((await call("vm_boss_reset", { ...lead.args, p_boss: "boe" })).boe.n_locked, 2);
  const m2 = Math.round(boe.hp * 2);
  await db.exec(`update vm_worlds set boss = jsonb_set(boss, '{boe,hp}', to_jsonb(${Math.round(m2 * 0.6)})) where id = '${lead.w.id}'`);
  await lockAged(lead.w.id, 5);
  const j = await encJoin(all[2], 2);
  const m3 = Math.round(boe.hp * 3.1);
  assert.deepEqual([j.n_locked, j.max, j.counted, j.frozen], [3, m3, true, false]);
  assert.equal(j.hp, Math.round(Math.round(m2 * 0.6) * m3 / m2), "the fraction left is kept");
  const again = await encJoin(all[2], 2);
  assert.deepEqual([again.n_locked, again.counted], [3, false], "one raise per member per fight");
  assert.equal((await bossJson(lead.w.id)).n_locked, 3, "kept in the world's boss JSON");
});

test("MP-30 frozen after 20 s: a late joiner does not change n (MPT-16 D)", async () => {
  const { lead, all } = await rulesParty(3, 2);
  await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
  await lockAged(lead.w.id, 25);
  const before = await bossJson(lead.w.id);
  const j = await encJoin(all[2], 2);
  assert.deepEqual([j.ok, j.n_locked, j.counted, j.frozen, j.max], [true, 2, false, true, before.max]);
  assert.equal((await bossJson(lead.w.id)).max, before.max);
});

test("MP-30 a player who leaves does not lower n; fewer than n - 1 for 30 s steps it down once (MPT-15)", async () => {
  const { lead, all } = await rulesParty(4);
  await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
  await lockAged(lead.w.id, 40);
  assert.equal((await bossJson(lead.w.id)).n_locked, 4);
  // two drop (a disconnect and a walk out): present are 2 < 4 - 1
  for (const w of [all[2], all[3]]) await db.exec(`update vm_members set last_seen = now() - interval '60 seconds' where character_id = '${w.c.id}'`);
  const first = await encJoin(all[0], 0);
  assert.equal(first.n_locked, 4, "leaving does not lower n_locked");
  assert.ok((await bossJson(lead.w.id)).low_since > 0, "the low count is noted");
  await encJoin(all[1], 1);
  assert.equal((await bossJson(lead.w.id)).n_locked, 4, "not before 30 s");
  await db.exec(`update vm_worlds set boss = jsonb_set(boss, '{boe,low_since}', to_jsonb(extract(epoch from now()) - 31)) where id = '${lead.w.id}'`);
  const down = await encJoin(all[0], 0);
  const boe = BOSSES.boe;
  assert.deepEqual([down.n_locked, down.max], [3, Math.round(boe.hp * 3.1)], "one step down, health proportional");
  await db.exec(`update vm_worlds set boss = jsonb_set(boss, '{boe,low_since}', to_jsonb(extract(epoch from now()) - 31)) where id = '${lead.w.id}'`);
  assert.equal((await encJoin(all[0], 0)).n_locked, 3, "only once");
  // a reconnect inside the fight (MPT-15): the one who dropped is still counted as before
  await db.exec(`update vm_members set last_seen = now() where character_id = '${all[2].c.id}'`);
  assert.equal((await encJoin(all[2], 2)).n_locked, 3);
});

test("MP-30 SEC: forged or misplaced joins change nothing", async () => {
  const { lead, all } = await rulesParty(2);
  await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
  const far = worldXZ("kennel", BOSSES.boe.x + 400, BOSSES.boe.z);
  await assert.rejects(encJoin(all[1], 1, "boe", far), /not where you say/, "a claimed place far from the saved one");
  await place(all[1].c.id, lead.w.id, "kennel", BOSSES.boe.x + 31, BOSSES.boe.z);
  const edge = worldXZ("kennel", BOSSES.boe.x + 35, BOSSES.boe.z);
  assert.equal((await encJoin(all[1], 1, "boe", edge)).why, "away", "close enough to be believed, outside the arena");
  const out = await setup("Outsider");
  await assert.rejects(call("vm_encounter_join", { ...out.args, p_world: lead.w.id, p_boss: "boe", p_x: 1, p_z: 1 }), /./, "not a member");
  await assert.rejects(call("vm_encounter_join", { ...lead.args, p_boss: "nobody", p_x: 1, p_z: 1 }), /Unknown foe/);
  assert.equal((await bossJson(lead.w.id)).n_locked, 2);
});

test("MP-30 the revive pool follows n_locked; the API surface", async () => {
  const { REALM_API } = await import("../src/net/api.ts");
  assert.ok(REALM_API.includes("vm_encounter_join"));
  for (const f of ["vm_party", "vm_enc_here"]) assert.ok(!REALM_API.includes(f), f + " is internal");
  const { lead, all } = await rulesParty(3);
  await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
  assert.equal((await bossJson(lead.w.id)).n_locked, 3);
  assert.equal(all.length, 3);
});

// ---- MP-31: the boss's damage multiplier is the realm's (dmg in the boss JSON, from the party table)
for (const n of [1, 2, 3, 4]) {
  test(`MP-31 the lock carries dmg[n-1] for ${n} (Config A, data)`, async () => {
    const { lead } = await rulesParty(n);
    const b = (await call("vm_boss_reset", { ...lead.args, p_boss: "boe" })).boe;
    assert.equal(Number(b.dmg), [1.0, 1.1, 1.2, 1.3][n - 1]);
    assert.equal(b.n_locked, n);
  });
}

test("MP-31 a grace joiner and a step-down move dmg with n; a world without the rule has none", async () => {
  const { lead, all } = await rulesParty(3, 2);
  await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
  await lockAged(lead.w.id, 5);
  assert.equal(Number((await encJoin(all[2], 2)).boss.dmg), 1.2, "n raised to 3");
  const old = await party(2);
  assert.equal((await call("vm_boss_reset", { ...old.lead.args, p_boss: "boe" })).boe.dmg, undefined, "the old rule keeps no multiplier: solo and unflagged worlds are exactly as before");
});

// ---- MP-32: four players cannot stun-lock a boss (vm_parry: the runner asks; one stagger per 8 s; the blow's age; the arena)
const parryCall = (runner, by, extra = {}) => call("vm_parry", { ...runner.args, p_boss: "boe", p_by: by.c.id, p_age: 300, ...extra });
const parryAge = (w, secs) => db.exec(`update vm_worlds set boss = jsonb_set(jsonb_set(boss, '{boe,stagger_at}', to_jsonb(coalesce((boss->'boe'->>'stagger_at')::double precision, 0) - ${secs})), '{boe,parry_at}', to_jsonb(coalesce((boss->'boe'->>'parry_at')::double precision, 0) - ${secs})) where id = '${w}'`);
async function parryParty(n) {
  const p = await party(n);
  await claim(p.lead, "kennel", "cid-" + n + "-lead");
  return p;
}

for (const n of [1, 2, 3, 4]) {
  test(`MP-32 ${n} player${n > 1 ? "s" : ""}: one stagger per 8 s whoever parries (MPT-20, SEC-03)`, async () => {
    const { lead, all } = await parryParty(n);
    const w = lead.w.id;
    let granted = 0;
    const first = await parryCall(lead, all[0]);
    assert.deepEqual([first.granted, first.immune_s], [true, 8]);
    granted++;
    // every one of the party parries the same boss, 0.4 s apart: none is granted inside the 8 s
    for (const by of all) {
      await parryAge(w, 0.4);
      const r = await parryCall(lead, by);
      assert.deepEqual([r.granted, r.why], [false, "immune"], "inside the immunity");
      assert.ok(r.immune_s > 0 && r.immune_s <= 8);
    }
    await parryAge(w, 8);
    const again = await parryCall(lead, all[n - 1]);
    assert.equal(again.granted, true, "after 8 s the next parry staggers it again");
    assert.ok((await bossJson(w)).stagger_at > 0, "kept in the boss JSON");
  });
}

test("MP-32 forged parry x20/s from the runner or anyone: at most one stagger (SEC-03, MPT-20)", async () => {
  const { lead, all } = await parryParty(4);
  const out = [];
  for (let i = 0; i < 20; i++) out.push(await parryCall(lead, all[i % 4]));
  assert.equal(out.filter((r) => r.granted).length, 1, "one in twenty");
  assert.ok(out.slice(1).every((r) => r.why === "rate" || r.why === "immune"), JSON.stringify(out.map((r) => r.why)));
  assert.ok(out.slice(1).some((r) => r.why === "rate"), "calls inside 0.3 s are rate-limited");
  // a member that is not the zone's runner cannot ask at all
  assert.equal((await parryCall(all[1], all[1])).why, "lease");
});

test("MP-32 a parry must be of a recent blow, by someone in the arena, against a live boss", async () => {
  const { lead, all } = await parryParty(3);
  const w = lead.w.id;
  assert.equal((await parryCall(lead, all[1], { p_age: 1600 })).why, "window", "the blow was sent too long ago");
  assert.equal((await parryCall(lead, all[1], { p_age: -5 })).why, "window");
  assert.equal((await parryCall(lead, all[1], { p_age: 1500 })).granted, true, "inside the window");
  await parryAge(w, 9);
  const out = await setup("Outsider2");
  assert.equal((await call("vm_parry", { ...lead.args, p_boss: "boe", p_by: out.c.id, p_age: 100 })).why, "away", "not in this world");
  await place(all[2].c.id, lead.w.id, "kennel", BOSSES.boe.x + 80, BOSSES.boe.z);
  assert.equal((await parryCall(lead, all[2])).why, "away", "outside the arena");
  await db.exec(`update vm_worlds set boss = jsonb_set(boss, '{boe,dead}', 'true') where id = '${w}'`);
  assert.equal((await parryCall(lead, all[1])).why, "dead", "a dead boss is not staggered");
  await assert.rejects(call("vm_parry", { ...lead.args, p_boss: "nobody", p_by: all[0].c.id }), /Unknown foe/);
});

test("MP-32 a new fight clears the immunity; solo and the API surface (MPT-26)", async () => {
  const { REALM_API } = await import("../src/net/api.ts");
  assert.ok(REALM_API.includes("vm_parry"));
  const { lead, all } = await parryParty(2);
  assert.equal((await parryCall(lead, all[0])).granted, true);
  assert.ok((await bossJson(lead.w.id)).stagger_at > 0);
  await call("vm_boss_reset", { ...lead.args, p_boss: "boe" });
  const b = await bossJson(lead.w.id);
  assert.deepEqual([b.stagger_at, b.parry_at], [undefined, undefined], "the next fight starts clean");
  assert.equal((await parryCall(lead, all[1])).granted, true);
  // a lone player's world is unchanged: nothing here is called without the flag
  const solo = await party(1);
  assert.equal((await call("vm_boss_reset", { ...solo.lead.args, p_boss: "boe" })).boe.max, BOSSES.boe.hp, "solo is exactly today's number");
});

// ---- MP-10: Chapter II online
test("MP-10 vm_content reports Chapter II from the seeded rows; content_version overrides it; the migration matches schema.sql and reruns", async () => {
  assert.equal(await call("vm_content", {}), 3, "the seed carries Chapter II, the twelve caves and Burger Land with Stevie");
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const mig = readFileSync(new URL("./migrations/MP-10_content.sql", import.meta.url), "utf8");
  const fn = mig.match(/create or replace function vm_content\(\)[\s\S]*?\n\$\$;/)[0];
  assert.ok(schema.includes(fn), "MP-10_content.sql carries the vm_content in schema.sql");
  const pg = new PGlite();
  try {
    // a realm from before the Wasteland: no Chapter II rows, no vm_content
    await pg.exec(schema.replace(fn, ""));
    await pg.exec(readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
    assert.deepEqual((await pg.query("select to_regprocedure('vm_content()') as probe")).rows, [{ probe: null }]);
    await pg.exec("delete from vm_portals where from_zone in ('waste', 'citadel') or to_zone in ('waste', 'citadel')");
    await pg.exec(mig);
    await pg.exec(mig);
    const content = async () => (await pg.query("select vm_content() as n")).rows[0].n;
    assert.equal(await content(), 1, "the roads are missing: Chapter II stays shut");
    await pg.exec(readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
    assert.equal(await content(), 3, "seeded: Chapter II, the caves and Burger Land open");
    await pg.exec(`insert into vm_config values ('content_version', '1') on conflict (key) do update set value = excluded.value`);
    assert.equal(await content(), 1, "the owner can shut it again without a deploy");
    await pg.exec(`delete from vm_config where key = 'content_version'`);
    assert.equal(await content(), 3);
    // MP-11: a realm seeded before the caves and Burger Land keeps them shut, and CAVES-01 with STEVIE-01 opens them
    await pg.exec(`delete from vm_mine_defs where zone like 'cave\\_%'; delete from vm_mob_spawns where zone like 'cave\\_%';
      delete from vm_portals where from_zone like 'cave\\_%' or to_zone like 'cave\\_%' or 'burger' in (from_zone, to_zone);
      delete from vm_bosses where id = 'stevie'; delete from vm_zones where id like 'cave\\_%' or id = 'burger'`);
    assert.equal(await content(), 2, "no caves, no Stevie: they stay shut online");
    await pg.exec(readFileSync(new URL("./migrations/CAVES-01.sql", import.meta.url), "utf8"));
    assert.equal(await content(), 2, "the caves alone are not enough while Burger Land is missing");
    await pg.exec(readFileSync(new URL("./migrations/STEVIE-01.sql", import.meta.url), "utf8"));
    assert.equal(await content(), 3);
  } finally {
    await pg.close();
  }
});

test("MP-10 two players go down to the Wasteland online and finish The Grave King, every step checked by the realm", async () => {
  const main = QUESTS.find((x) => x.id === "q_wasteland");
  const king = BOSSES.grave_king;
  const { a, b } = await duo("Ashroad");
  const w = a.w;
  const beat = (s, zone, x, z) =>
    call("vm_heartbeat", { ...s.args, p_x: ZONES[zone].ox + x, p_z: z, p_yaw: 0, p_hp: 100, p_play: 1, p_zone: zone });
  for (const s of [a, b]) {
    await setXp(s.c.id, LEVEL_XP[main.level - 1]);
    await db.pg.query("update vm_characters set quests = quests || '{\"q_keep\":{\"s\":4,\"b\":0,\"done\":true}}'::jsonb where id = $1", [s.c.id]);
  }
  // the broken ring opens only once Finlay has fallen in this world
  const down = PORTALS.find((p) => p.id === "keep_waste");
  assert.equal(down.chapter, 2);
  await place(a.c.id, w.id, "keep", down.x, down.z - 2, { ago: 1 });
  assert.equal((await beat(a, "waste", down.tx, down.tz)).ok, false, "Finlay still holds the stair");
  await db.exec(`update vm_worlds set flags = flags || '{"finlay": true}' where id = '${w.id}'`);
  for (const s of [a, b]) {
    await place(s.c.id, w.id, "keep", down.x, down.z - 2, { ago: 1 });
    const r = await beat(s, "waste", down.tx, down.tz);
    assert.equal(r.ok, true);
    assert.equal(r.zone, "waste");
  }
  for (const s of [a, b]) assert.equal((await q(s, main.id, "start")).step, 0);
  for (const s of [a, b]) assert.equal((await q(s, main.id, "step")).step, 1, "reached the Wasteland");
  // talk: only by Caldus
  await assert.rejects(q(a, main.id, "step"), /not yet/i);
  await place(a.c.id, w.id, "waste", -26, -96);
  assert.equal((await q(a, main.id, "step")).step, 2);
  // six skeletons, then two necromancers, each claimed at its own ground
  for (const key of ["ws1", "ws2", "ws3", "ws4", "ws5"]) await loot(a, key);
  await assert.rejects(q(a, main.id, "step"), /not yet/i);
  await loot(a, "ws6");
  assert.equal((await q(a, main.id, "step")).step, 3);
  for (const key of ["wn1", "wn2"]) await loot(a, key);
  assert.equal((await q(a, main.id, "step")).step, 4);
  // the bone gate: not while the Grave Confessor stands
  await place(a.c.id, w.id, "waste", 0, 120);
  await assert.rejects(call("vm_world_flag", { ...a.args, p_flag: "citadel_gate" }));
  await assert.rejects(q(a, main.id, "step"), /not yet/i);
  await loot(a, "wgc");
  await place(a.c.id, w.id, "waste", 0, 120);
  assert.equal((await call("vm_world_flag", { ...a.args, p_flag: "citadel_gate" })).citadel_gate, true);
  assert.equal((await q(a, main.id, "step")).step, 5);
  // into the Citadel through the opened gate
  const gate = PORTALS.find((p) => p.id === "waste_citadel");
  await place(a.c.id, w.id, "waste", gate.x, gate.z - 2, { ago: 1 });
  assert.equal((await beat(a, "citadel", gate.tx, gate.tz)).ok, true);
  assert.equal((await q(a, main.id, "step")).step, 6);
  // the Grave King: one shared pool; both fighters are paid once
  await place(a.c.id, w.id, "citadel", king.x, king.z - 4);
  await place(b.c.id, w.id, "citadel", king.x + 3, king.z - 4);
  const hit = (s) => call("vm_boss_hit", { ...s.args, p_boss: "grave_king", p_heavy: true, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false });
  const first = await hit(b);
  assert.equal(first.dead, false);
  assert.ok(first.dealt > 0);
  // skip the long middle of the fight: one blow from the end
  await db.exec(`update vm_worlds set boss = jsonb_set(boss, '{grave_king,hp}', '1') where id = '${w.id}'`);
  const last = await hit(a);
  assert.equal(last.dead, true);
  assert.ok(last.dealt > 0);
  assert.equal((await one("select (flags->>'grave_king')::boolean as f from vm_worlds where id = $1", [w.id])).f, true);
  const before = await me(a);
  const done = await q(a, main.id, "step");
  assert.equal(done.done, true);
  const after = await me(a);
  assert.equal(after.xp - before.xp, main.rewards.xp);
  assert.equal(count(after.items, "coin_crown") - count(before.items, "coin_crown"), main.rewards.crowns);
  // b fought too: the boss step counts for them, and the way back out opens for the world
  assert.equal((await one("select count(*)::int as n from vm_grants where world_id = $1 and boss = 'grave_king'", [w.id])).n, 2);
  const back = PORTALS.find((p) => p.id === "citadel_waste_back");
  await place(b.c.id, w.id, "citadel", back.x, back.z - 2, { ago: 1 });
  assert.equal((await beat(b, "waste", back.tx, back.tz)).ok, true);
});

// ---- starter: the first quest from a bare character, alone and in a shared world
test("starter: a new character makes a knife from the world's flint and wood and finishes The Bell Rang, alone and in a shared world", async () => {
  const solo = await setup("Newcomer");
  const second = await joiner(solo.w, "Newcomer2");
  for (const s of [solo, second]) {
    await place(s.c.id, solo.w.id, "over", 1.5, -22);
    const quest = (op) => call("vm_quest", { ...s.args, p_quest: "q_bell", p_op: op });
    const gather = async (node) => {
      await db.exec(`update vm_characters set flags = flags - 'gather_at' where id = '${s.c.id}'`);
      return call("vm_gather", { ...s.args, p_node: node });
    };
    assert.equal((await me(s)).items.some((i) => i.def.startsWith("wpn_") && i.def !== "wpn_fists"), false, "a new character starts without an edge");
    await quest("start");
    await call("vm_char_flag", { ...s.p, p_char: s.c.id, p_flag: "talked" });
    assert.equal((await quest("step")).step, 1);
    await assert.rejects(quest("step"), /not yet/, "no edge yet");
    // no hatchet or axe is needed for the starter wood
    const node = second === s ? "flint_1" : "flint_0";
    await gather(node); await gather(node);
    await gather(second === s ? "wood_1" : "wood_0");
    const made = await call("vm_craft", { ...s.args, p_recipe: "recipe_stone_knife", p_station: "hand" });
    assert.equal(made.made, "wpn_stone_knife");
    assert.equal((await quest("step")).step, 2);
    await call("vm_char_flag", { ...s.p, p_char: s.c.id, p_flag: "ember" });
    assert.equal((await quest("step")).done, true);
  }
});

test("starter: each weapon the edge step lists passes it on the server", async () => {
  for (const def of EDGE_ITEMS) {
    const s = await setup("Edge");
    await give(s.c.id, def);
    const quest = (op) => call("vm_quest", { ...s.args, p_quest: "q_bell", p_op: op });
    await quest("start");
    await call("vm_char_flag", { ...s.p, p_char: s.c.id, p_flag: "talked" });
    assert.equal((await quest("step")).step, 1, def);
    assert.equal((await quest("step")).step, 2, def + " passes the edge step");
  }
});

test("GP-late_comer: a boss down before you came lets the road go on once you stand where it lay, and pays you nothing of its own", async () => {
  const { a, b } = await duo("LateBoss");
  const live = async (s) => (await db.pg.query("select quests -> 'q_cookie' as q from vm_characters where id = $1", [s.c.id])).rows[0].q;
  await q(b, "q_cookie", "start");
  await place(b.c.id, a.w.id, "castle", 0, 10);
  await assert.rejects(q(b, "q_cookie", "step").then(() => q(b, "q_cookie", "step")), /not yet/, "Cookie still stands");
  await db.pg.query("update vm_worlds set flags = flags || '{\"slab\": true, \"nursery\": true, \"cookie\": true}'::jsonb where id = $1", [a.w.id]);
  await db.pg.query("insert into vm_grants (world_id, boss, character_id) values ($1, 'cookie', $2)", [a.w.id, a.c.id]);
  await place(b.c.id, a.w.id, "over", 0, 0);
  for (let i = 0; i < 5; i++) await q(b, "q_cookie", "step").catch(() => {});
  assert.deepEqual([(await live(b)).s, (await live(b)).done], [3, false], "from Hearthfen the last step waits");
  await place(b.c.id, a.w.id, "castle", 0, 10);
  const r = await q(b, "q_cookie", "step");
  assert.equal(r.done, true);
  assert.equal(count(r.items, "wpn_cookie_blade") + count(r.items, "key_cookie_core"), 0, "the prize is for those who fought");
  assert.equal((await db.pg.query("select count(*)::int as n from vm_grants where world_id = $1", [a.w.id])).rows[0].n, 1);
  assert.equal((await q(b, "q_gate", "start")).quests.q_gate.s, 0, "and the Green Gate is next");
});

test("GP-late_comer: the owner's migration matches schema.sql and can be run twice", async () => {
  const { readFileSync } = await import("node:fs");
  const mig = readFileSync(new URL("./migrations/GP-late_comer.sql", import.meta.url), "utf8");
  const fns = mig.match(/create or replace function [\s\S]*?\n(?:end )?\$\$;/g);
  assert.equal(fns.length, 1);
  assert.ok(readFileSync(new URL("./schema.sql", import.meta.url), "utf8").includes(fns[0]));
  await db.exec(mig);
  await db.exec(mig);
});
