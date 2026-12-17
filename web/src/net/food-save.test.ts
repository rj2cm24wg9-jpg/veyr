// SURVIVAL-01: eating takes exactly one item from the save, and only from the eater's bag.
// Runs the real schema (server/schema.sql) in an in-process PGlite, as the single player save and realm do.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { eatRawFood } from "./food-save.ts";

const pg = new PGlite();
for (const f of ["schema.sql", "seed.sql"]) await pg.exec(readFileSync(new URL("../../server/" + f, import.meta.url), "utf8"));
const db = { pg };
/** Named-argument calls, as the realm client makes them (see server/db.mjs). */
async function call(fn: string, args: Record<string, unknown>): Promise<any> {
  const names = Object.keys(args);
  const params = names.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]));
  const res = await pg.query<{ r: unknown }>(`select ${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, params);
  return res.rows[0]?.r ?? null;
}

async function character(name: string, world?: { id: string; code: string }) {
  const secret = "food-test-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const p = { p_player: await call("vm_register", { p_secret: secret }), p_secret: secret };
  const c = await call("vm_create_character", { ...p, p_name: name, p_look: {} });
  const w = world ?? await call("vm_create_world", { ...p, p_name: name + "'s world" });
  if (world) await call("vm_join", { ...p, p_code: world.code, p_char: c.id });
  else await call("vm_enter", { ...p, p_world: w.id, p_char: c.id });
  return { p, c, w };
}
const give = (char: string, def: string, n: number) => db.pg.query("select vm_add_item($1::uuid, $2, $3)", [char, def, n]);
async function count(char: string, def: string) {
  const { rows } = await db.pg.query<{ n: number }>("select coalesce(sum(count), 0)::int as n from vm_items where character_id = $1 and def = $2", [char, def]);
  return rows[0].n;
}
async function uidOf(char: string, def: string) {
  const { rows } = await db.pg.query<{ uid: string }>("select uid from vm_items where character_id = $1 and def = $2 limit 1", [char, def]);
  return rows[0].uid;
}

test("a meal eaten through vm_use takes exactly one, and the bag cannot be eaten twice past empty", async () => {
  const a = await character("Eater");
  await give(a.c.id, "cons_roast", 2);
  const uid = await uidOf(a.c.id, "cons_roast");
  await call("vm_use", { ...a.p, p_char: a.c.id, p_uid: uid });
  assert.equal(await count(a.c.id, "cons_roast"), 1);
  await call("vm_use", { ...a.p, p_char: a.c.id, p_uid: uid });
  assert.equal(await count(a.c.id, "cons_roast"), 0);
  await assert.rejects(call("vm_use", { ...a.p, p_char: a.c.id, p_uid: uid }), /do not have/);
  assert.equal(await count(a.c.id, "cons_roast"), 0);
});

test("raw food eaten from the save takes exactly one per call, even when called at once", async () => {
  const a = await character("Forager");
  await give(a.c.id, "mat_meat", 2);
  const tx = (id: string) => db.pg.transaction((t: Transaction) => eatRawFood(t, a.c.id, id));
  const results = await Promise.allSettled([tx("mat_meat"), tx("mat_meat"), tx("mat_meat")]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 2);
  assert.equal(results.filter((r) => r.status === "rejected").length, 1);
  assert.equal(await count(a.c.id, "mat_meat"), 0);
  await give(a.c.id, "cons_draught", 1);
  await assert.rejects(tx("cons_draught"), /not something to eat raw/);
  await assert.rejects(tx("mat_iron"), /not something to eat raw/);
  assert.equal(await count(a.c.id, "cons_draught"), 1);
});

test("two players in one world: each eats only from their own bag", async () => {
  const host = await character("Host");
  const guest = await character("Guest", host.w);
  await give(host.c.id, "cons_bread", 3);
  await give(guest.c.id, "cons_bread", 3);
  await give(host.c.id, "mat_wheat", 2);
  await give(guest.c.id, "mat_wheat", 2);
  await call("vm_use", { ...guest.p, p_char: guest.c.id, p_uid: await uidOf(guest.c.id, "cons_bread") });
  await db.pg.transaction((t: Transaction) => eatRawFood(t, host.c.id, "mat_wheat"));
  assert.deepEqual([await count(host.c.id, "cons_bread"), await count(guest.c.id, "cons_bread")], [3, 2]);
  assert.deepEqual([await count(host.c.id, "mat_wheat"), await count(guest.c.id, "mat_wheat")], [1, 2]);
  // nobody can eat from another's bag: item ids belong to one character, and a player may only act as their own
  await call("vm_use", { ...guest.p, p_char: guest.c.id, p_uid: await uidOf(host.c.id, "cons_bread") });
  assert.deepEqual([await count(host.c.id, "cons_bread"), await count(guest.c.id, "cons_bread")], [3, 1]);
  await assert.rejects(call("vm_use", { ...guest.p, p_char: host.c.id, p_uid: await uidOf(host.c.id, "cons_bread") }));
  assert.equal(await count(host.c.id, "cons_bread"), 3);
});
