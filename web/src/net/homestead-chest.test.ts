// The homestead chest against the real schema: whole stacks in and out, refusals that change nothing, and a reload that keeps it all.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { changeHomestead, loadHomestead } from "./homestead-save.ts";
import { pieceKey, piecePoint, snapPiece, storageOf } from "../game/systems/homestead.ts";
import { BAG_SLOTS } from "../game/rules.ts";

const sql = (name: string) => readFileSync(new URL("../../server/" + name, import.meta.url), "utf8");

async function world() {
  const pg = new PGlite();
  await pg.exec(sql("schema.sql"));
  await pg.exec(sql("seed.sql"));
  await pg.exec("create table if not exists vm_solo_meta (k text primary key, v text not null)");
  const secret = "chest-test-secret-0123456789abcdef";
  const { rows: [p] } = await pg.query<{ id: string }>("select vm_register($1) as id", [secret]);
  const { rows: [c] } = await pg.query<{ c: { id: string } }>("select vm_create_character($1, $2, 'Keeper', '{}') as c", [p.id, secret]);
  const char = c.c.id;
  const chest = snapPiece("chest", 30, 30, 0);
  await pg.query("insert into vm_solo_meta (k, v) values ($1, $2)", ["homestead." + char, JSON.stringify({ pieces: [chest], chests: {}, bed: null })]);
  const at = piecePoint(chest);
  const key = pieceKey(chest);
  const move = (type: "deposit" | "withdraw", id: string, n?: number, extra: { uid?: string; mod?: string | null } = {}) =>
    pg.transaction((tx) => changeHomestead(tx, char, { x: at.x + 1, z: at.z }, { type, key, id, n, ...extra }));
  const give = (def: string, n: number) => pg.query("select vm_add_item($1::uuid, $2, $3)", [char, def, n]);
  const carried = async (def: string) => (await pg.query<{ n: number }>("select coalesce(sum(count), 0)::int as n from vm_items where character_id = $1 and def = $2", [char, def])).rows[0].n;
  const stored = async (def: string) => (await loadHomestead(pg, char)).chests[key]?.filter((s) => s.id === def).reduce((n, s) => n + s.n, 0) ?? 0;
  return { pg, char, key, move, give, carried, stored };
}

test("chest: a whole stack goes in, a part comes back, and the total never changes", async () => {
  const w = await world();
  try {
    await w.give("mat_wood", 15);
    await w.move("deposit", "mat_wood", 15);
    assert.equal(await w.carried("mat_wood"), 0);
    assert.equal(await w.stored("mat_wood"), 15);
    await w.move("withdraw", "mat_wood", 6);
    assert.equal(await w.carried("mat_wood") + await w.stored("mat_wood"), 15);
    assert.equal(await w.stored("mat_wood"), 9);
    await assert.rejects(w.move("withdraw", "mat_wood", 10), /no longer in the chest/);
    await assert.rejects(w.move("deposit", "mat_wood", 7), /You carry only 6/);
    assert.equal(await w.carried("mat_wood"), 6, "a refusal moves nothing");
    assert.equal(await w.stored("mat_wood"), 9);
  } finally { await w.pg.close(); }
});

test("chest: weapons, armour, consumables and ores all store; key items and worn gear do not", async () => {
  const w = await world();
  try {
    for (const [def, n] of [["wpn_iron_axe", 1], ["arm_cloth", 1], ["cons_bandage", 2], ["mat_copper", 4]] as const) {
      await w.give(def, n);
      await w.move("deposit", def, n);
      assert.equal(await w.stored(def), n, def);
    }
    await w.pg.query("select vm_add_item($1::uuid, 'wpn_copper_sword', 1)", [w.char]);
    await w.pg.query("select vm_equip_def($1::uuid, 'wpn_copper_sword')", [w.char]);
    await assert.rejects(w.move("deposit", "wpn_copper_sword", 1), /Take it off/);
    const { rows: [key] } = await w.pg.query<{ id: string }>("select id from vm_item_defs where kind = 'key' limit 1");
    await w.pg.query("select vm_grant_item($1::uuid, $2, 1)", [w.char, key.id]);
    await assert.rejects(w.move("deposit", key.id, 1), /stay with you/);
  } finally { await w.pg.close(); }
});

test("chest: a full chest and a full backpack each refuse, and nothing is lost or doubled", async () => {
  const w = await world();
  try {
    const slots = storageOf("chest");
    const { rows } = await w.pg.query<{ id: string }>("select id from vm_item_defs where kind = 'weapon' and stack = 1 and not soulbound order by id limit $1", [slots + 1]);
    for (const { id } of rows.slice(0, slots)) { await w.give(id, 1); await w.move("deposit", id, 1); }
    const last = rows[slots].id;
    await w.give(last, 1);
    await assert.rejects(w.move("deposit", last, 1), new RegExp(`No room in this chest \\(${slots}/${slots} slots\\)`));
    assert.equal(await w.carried(last), 1);
    // now fill the backpack and try to take something out
    const { rows: more } = await w.pg.query<{ id: string }>("select id from vm_item_defs where kind = 'mat' and stack > 1 order by id");
    for (const { id } of more) {
      if ((await w.pg.query<{ n: number }>("select vm_bag_used($1::uuid) as n", [w.char])).rows[0].n >= BAG_SLOTS) break;
      await w.give(id, 1);
    }
    const first = rows[0].id;
    await assert.rejects(w.move("withdraw", first, 1), /Your backpack is full \(20\/20 slots\)/);
    assert.equal(await w.stored(first), 1, "still in the chest");
    assert.equal(await w.carried(first), 0, "and not in the bag");
  } finally { await w.pg.close(); }
});

test("chest: a modified piece comes back with its modifier", async () => {
  const w = await world();
  try {
    await w.give("wpn_iron_axe", 1);
    const { rows: [mod] } = await w.pg.query<{ id: string }>("select id from vm_mods where on_kind = 'weapon' limit 1");
    const { rows: [s] } = await w.pg.query<{ uid: string }>("update vm_items set mod = $2 where character_id = $1 and def = 'wpn_iron_axe' returning uid", [w.char, mod.id]);
    await w.move("deposit", "wpn_iron_axe", 1, { uid: s.uid });
    assert.equal(await w.carried("wpn_iron_axe"), 0);
    await w.move("withdraw", "wpn_iron_axe", 1, { mod: mod.id });
    const { rows: back } = await w.pg.query<{ mod: string }>("select mod from vm_items where character_id = $1 and def = 'wpn_iron_axe'", [w.char]);
    assert.deepEqual(back.map((r) => r.mod), [mod.id]);
  } finally { await w.pg.close(); }
});

test("chest: contents and the bag are read back the same after a reload", async () => {
  const w = await world();
  try {
    await w.give("mat_iron", 7);
    await w.move("deposit", "mat_iron", 5);
    const dump = await w.pg.dumpDataDir();
    const pg2 = new PGlite({ loadDataDir: dump });
    assert.equal((await loadHomestead(pg2, w.char)).chests[w.key]?.reduce((n, s) => n + s.n, 0), 5);
    assert.equal((await pg2.query<{ n: number }>("select coalesce(sum(count), 0)::int as n from vm_items where character_id = $1 and def = 'mat_iron'", [w.char])).rows[0].n, 2);
    await pg2.close();
  } finally { await w.pg.close(); }
});
