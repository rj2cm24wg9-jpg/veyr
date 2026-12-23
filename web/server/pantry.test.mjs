// HOME-02: the pantry shelf, in single player (net/homestead-save.ts) and in an online world (vm_pantry in schema.sql).
//   node --experimental-strip-types --test server/pantry.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { openDb } from "./db.mjs";
import { BUILD, emptyHomestead, pieceKey, piecePoint, readHomestead, snapPiece } from "../src/game/systems/homestead.ts";
import { PANTRY_JARS, PRESERVE, jarSpot, jarsOn, pantryPlot, preserveRecipe } from "../src/game/systems/pantry.ts";
import { changeHomestead, loadHomestead } from "../src/net/homestead-save.ts";

const db = await openDb();
const call = (fn, args) => db.rpc(fn, args);
const spot = snapPiece("pantry", 60, 60, 1);
const at = piecePoint(spot);

async function player(world, name) {
  const secret = "test-secret-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const p = { p_player: await call("vm_register", { p_secret: secret }), p_secret: secret };
  const c = await call("vm_create_character", { ...p, p_name: name, p_look: {} });
  const w = world ?? await call("vm_create_world", { ...p, p_name: name + "'s world" });
  if (world) await call("vm_join", { ...p, p_code: w.code, p_char: c.id });
  else await call("vm_enter", { ...p, p_world: w.id, p_char: c.id });
  const args = { ...p, p_world: w.id, p_char: c.id };
  const me = {
    id: c.id, w, args,
    stand: (x, z, ago = 0) => db.pg.query("update vm_members set zone = 'over', dungeon = false, x = $2, z = $3, pos_at = now() - make_interval(secs => $4), last_seen = now() where character_id = $1", [c.id, x, z, ago]),
    give: (def, n) => db.pg.query("select vm_add_item($1, $2, $3)", [c.id, def, n]),
    count: async (def) => (await db.pg.query("select coalesce(sum(count), 0)::int n from vm_items where character_id = $1 and def = $2", [c.id, def])).rows[0].n,
    list: () => call("vm_pantry_list", args),
    act: (p_act, p_id) => call("vm_pantry", { ...args, p_act, p_id }),
    place: (s = spot) => call("vm_pantry", { ...args, p_act: "place", p_i: s.i, p_j: s.j, p_turn: s.turn }),
  };
  await me.stand(at.x, at.z + 1);
  return me;
}
const fund = async (who, batches = 1) => {
  for (const [id, n] of BUILD.pantry.cost) await who.give(id, n);
  for (const { id, n } of preserveRecipe.inputs) await who.give(id, n * batches);
};

test("two players share one shelf: built, filled, taken from and eaten, and both read the same jars", async () => {
  const a = await player(null, "Ana"), b = await player(a.w, "Bea");
  await fund(a, 1);
  const wood = await a.count("mat_wood");
  const built = await a.place();
  assert.equal(await a.count("mat_wood"), wood - 6);
  assert.equal(built.shelves.length, 1);
  const id = built.shelves[0].id;
  assert.equal((await a.act("cook", id)).shelves[0].jars, 2);
  for (const { id: def } of preserveRecipe.inputs) assert.equal(await a.count(def), 0);
  const seen = (await b.list())[0];
  assert.deepEqual([seen.jars, seen.mine, seen.by], [2, false, "Ana"]);
  assert.deepEqual([seen.x, seen.z], [at.x, at.z]);

  const took = await b.act("withdraw", id);
  assert.equal(took.shelves[0].jars, 1);
  await db.pg.query("update vm_characters set hp = 20 where id = $1", [b.id]);
  await call("vm_use", { p_player: b.args.p_player, p_secret: b.args.p_secret, p_char: b.id, p_uid: took.items.find((s) => s.def === PRESERVE).uid });
  const { hp } = (await db.pg.query("select hp from vm_characters where id = $1", [b.id])).rows[0];
  assert.ok(hp >= 60, `eaten jar left ${hp} hp`);
  assert.equal(await b.count(PRESERVE), 0);
  assert.equal((await a.list())[0].jars, 1);

  await a.act("withdraw", id);
  await assert.rejects(b.act("withdraw", id), /The shelf is empty/);
  assert.equal((await a.act("deposit", id)).shelves[0].jars, 1);
  await b.act("withdraw", id);
  await b.act("deposit", id);
  assert.equal((await b.list())[0].jars, 1);
});

test("the shelf refuses what it should, and takes nothing when it does", async () => {
  const a = await player(null, "Cay"), b = await player(a.w, "Dov"), stranger = await player(null, "Eli");
  await assert.rejects(a.place(), /./);
  assert.equal((await a.list()).length, 0);
  await fund(a, 8);
  const { shelves: [{ id }] } = await a.place();
  await fund(a);
  await assert.rejects(a.place(snapPiece("pantry", 64, 60, 0)), /already keep/);
  await fund(b);
  await assert.rejects(b.place(), /occupied/);
  await assert.rejects(b.act("remove", id), /Only the one who built/);
  await assert.rejects(b.act("dance", id), /Unknown act/);
  await assert.rejects(stranger.act("withdraw", id), /no longer there/);
  await assert.rejects(call("vm_pantry_list", { ...stranger.args, p_world: a.w.id }), /./);
  await assert.rejects(call("vm_pantry", { ...a.args, p_char: b.id, p_act: "cook", p_id: id }), /./);
  for (let k = 0; k < PANTRY_JARS / 2; k++) await a.act("cook", id);
  const meat = await a.count("mat_meat");
  await assert.rejects(a.act("cook", id), /No room on the shelf/);
  assert.equal(await a.count("mat_meat"), meat);
  await db.pg.query("delete from vm_items where character_id = $1 and def = 'cons_bandage'", [a.id]);
  await a.give(PRESERVE, 1);
  await assert.rejects(a.act("deposit", id), /No room on the shelf/);
  assert.equal(await a.count(PRESERVE), 1);
  await assert.rejects(a.act("remove", id), /Take the jars off/);
  await b.stand(at.x + 8, at.z);
  await assert.rejects(b.act("withdraw", id), /Move closer/);
  assert.equal(await b.count(PRESERVE), 0);
  await b.stand(at.x, at.z + 1);
  // four healing items is all a bag may hold: the fifth jar stays on the shelf
  const empty = () => db.pg.query("delete from vm_items i using vm_item_defs d where d.id = i.def and d.heal > 0 and i.character_id = $1", [b.id]);
  await empty();
  for (let k = 0; k < 4; k++) await b.act("withdraw", id);
  await assert.rejects(b.act("withdraw", id), /only 4 healing items/);
  assert.equal((await b.list())[0].jars, PANTRY_JARS - 4);
  for (let k = 4; k < PANTRY_JARS; k++) {
    await empty();
    await b.act("withdraw", id);
  }
  const fibre = await a.count("mat_fibre");
  assert.deepEqual((await a.act("remove", id)).shelves, []);
  assert.equal(await a.count("mat_fibre"), fibre + 1);
});

test("nobody can shut a way through or a town workplace behind a shelf", async () => {
  const a = await player(null, "Fen");
  await fund(a);
  const { rows } = await db.pg.query("select x, z from vm_portals where from_zone = 'over' union all select x, z from vm_stations where zone = 'over' union all select x, z from vm_shrines where zone = 'over'");
  assert.ok(rows.length > 3);
  for (const { x, z } of rows) {
    await a.stand(x, z);
    await assert.rejects(a.place(snapPiece("pantry", x, z, 0)), /Too close/, `${x}, ${z}`);
  }
});

test("single player: the jars live in the homestead save and survive a reload", async () => {
  const a = await player(null, "Gil");
  await db.exec("create table if not exists vm_solo_meta (k text primary key, v text not null)");
  await fund(a, 7);
  await db.pg.query("delete from vm_items where character_id = $1 and def = 'cons_bandage'", [a.id]);
  const q = db.pg, actor = { x: at.x, z: at.z + 1 };
  await changeHomestead(q, a.id, actor, { type: "place", piece: spot, terrain: [0, 0, 0, 0, 0] });
  const key = pieceKey(spot);
  for (let k = 0; k < 6; k++) await changeHomestead(q, a.id, actor, { type: "cook", key });
  await assert.rejects(changeHomestead(q, a.id, actor, { type: "cook", key }), /No room on the shelf/);
  await assert.rejects(changeHomestead(q, a.id, actor, { type: "deposit", key, id: "mat_meat" }), /Only jars/);
  await changeHomestead(q, a.id, actor, { type: "withdraw", key, id: PRESERVE });
  assert.equal(await a.count(PRESERVE), 1);
  const saved = await loadHomestead(q, a.id);
  assert.equal(jarsOn(readHomestead(JSON.parse(JSON.stringify(saved))), key), 11);
  await assert.rejects(changeHomestead(q, a.id, actor, { type: "remove", key }), /Take the jars off/);
});

test("every jar has its own place on the shelf, and the realm's list reads as a homestead", () => {
  const spots = Array.from({ length: PANTRY_JARS }, (_, n) => Object.values(jarSpot(n)).join());
  assert.equal(new Set(spots).size, PANTRY_JARS);
  const { plot, at: by } = pantryPlot([{ id: "s", i: spot.i, j: spot.j, turn: 1, x: at.x, z: at.z, jars: 3, mine: true, by: "A" }]);
  assert.equal(jarsOn(plot, pieceKey(spot)), 3);
  assert.equal(by.get(pieceKey(spot)).id, "s");
  assert.equal(jarsOn(emptyHomestead(), "x"), 0);
});

test("HOME-02_pantry.sql brings a realm without the shelf up to date, twice over, and keeps its jars", async () => {
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const file = readFileSync(new URL("./migrations/HOME-02_pantry.sql", import.meta.url), "utf8");
  const old = schema.replace(/-- PANTRY begin[\s\S]*?-- PANTRY end\n/, "").replace(",\n  'vm_pantry_list','vm_pantry']", "]");
  assert.ok(!old.includes("vm_pantry"));
  const pg = new PGlite();
  await pg.exec("create role anon; create role authenticated;");
  await pg.exec(old);
  await pg.exec(readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
  const grants = `select has_table_privilege('anon', 'vm_pantries', 'select') as t, has_function_privilege('anon', 'vm_pantry_list(uuid,text,uuid,uuid)', 'execute') as f,
    has_function_privilege('anon', 'vm_pantry_json(uuid,uuid)', 'execute') as j`;
  await pg.exec(file);
  assert.deepEqual((await pg.query(grants)).rows[0], { t: false, f: true, j: false });
  const secret = "test-secret-0123456789-abcdefghij";
  const one = async (sql, args) => (await pg.query(sql, args)).rows[0].r;
  const p = await one("select vm_register(p_secret => $1) r", [secret]);
  const c = await one("select vm_create_character(p_player => $1, p_secret => $2, p_name => 'Hal', p_look => '{}') r", [p, secret]);
  const w = await one("select vm_create_world(p_player => $1, p_secret => $2, p_name => 'Hold') r", [p, secret]);
  await pg.query("insert into vm_pantries (world_id, owner, key, i, j, turn, x, z, jars) values ($1, $2, 'pantry:1:1', 1, 1, 0, 1, 1, 7)", [w.id, c.id]);
  await pg.exec(file);
  assert.equal(await one("select jars r from vm_pantries"), 7);
  assert.deepEqual((await pg.query(grants)).rows[0], { t: false, f: true, j: false });
  await pg.close();
});
