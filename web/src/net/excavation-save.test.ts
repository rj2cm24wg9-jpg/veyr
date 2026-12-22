// The Old Cut's save operation against the real schema in an in-process PGlite, as Single Player runs it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import type { Block } from "../game/world/excavation.ts";
import { excavateBlock, excavationKey } from "./excavation-save.ts";

const pg = new PGlite();
await pg.exec("create table vm_solo_meta (k text primary key, v text)");
for (const f of ["schema.sql", "seed.sql"]) await pg.exec(readFileSync(new URL("../../server/" + f, import.meta.url), "utf8"));

async function call(fn: string, args: Record<string, unknown>): Promise<any> {
  const names = Object.keys(args);
  const params = names.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]));
  const res = await pg.query<{ r: unknown }>(`select ${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, params);
  return res.rows[0]?.r ?? null;
}
async function digger(pick: string | null) {
  const secret = "dig-test-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const p = { p_player: await call("vm_register", { p_secret: secret }), p_secret: secret };
  const c = await call("vm_create_character", { ...p, p_name: "Digger", p_look: {} });
  const w = await call("vm_create_world", { ...p, p_name: "Cut" });
  await call("vm_enter", { ...p, p_world: w.id, p_char: c.id });
  const at = (x: number, z: number, zone = "over") =>
    pg.query("update vm_members set x = $2, z = $3, zone = $4, pos_at = now() where character_id = $1", [c.id, x, z, zone]);
  await at(-69, 19);
  if (pick) await wield(c.id, pick);
  return { char: c.id as string, world: w.id as string, at };
}
async function wield(char: string, pick: string) {
  await pg.query("select vm_add_item($1::uuid, $2, 1)", [char, pick]);
  await pg.query("select vm_equip_def($1::uuid, $2)", [char, pick]);
}
const dig = (d: { char: string; world: string }, b: Block) => pg.transaction((t: Transaction) => excavateBlock(t, d.char, d.world, b));
const count = async (char: string, def: string) =>
  (await pg.query<{ n: number }>("select coalesce(sum(count), 0)::int as n from vm_items where character_id = $1 and def = $2", [char, def])).rows[0].n;
const saved = async (world: string) => {
  const { rows } = await pg.query<{ v: string }>("select v from vm_solo_meta where k = $1", [excavationKey(world)]);
  return rows[0] ? JSON.parse(rows[0].v) : undefined;
};

test("one block pays once, however often it is struck, and the edit is saved with the yield", async () => {
  const d = await digger("wpn_stone_pick");
  const results = await Promise.allSettled([dig(d, [-34, 8, 1]), dig(d, [-34, 8, 1]), dig(d, [-34, 8, 1])]);
  assert.deepEqual(results.map((r) => r.status).sort(), ["fulfilled", "rejected", "rejected"]);
  assert.equal(await count(d.char, "mat_copper"), 2);
  assert.equal(await count(d.char, "mat_stone"), 1);
  assert.deepEqual(await saved(d.world), [[-34, 8, 1]]);
});

test("refusals take nothing and save nothing: no pick, weak pick, distance, zone, stale place, protected and outside ground", async () => {
  const bare = await digger(null);
  await assert.rejects(dig(bare, [-35, 9, 0]), /Stone Pick/);
  const d = await digger("wpn_stone_pick");
  await assert.rejects(dig(d, [-35, 8, 4]), /Copper Pick/);
  await assert.rejects(dig(d, [-38, 13, 0]), /Too far/);
  await assert.rejects(dig(d, [-35, 9, 9]), /ends here/);
  await assert.rejects(dig(d, [-35, 9, 0.5] as Block), /ends here/);
  await d.at(-61, 19);
  await assert.rejects(dig(d, [-31, 9, 0]), /protected/);
  await d.at(-69, 19, "mine");
  await assert.rejects(dig(d, [-35, 9, 0]), /Too far/);
  await d.at(-69, 19);
  await pg.query("update vm_members set pos_at = now() - interval '1 minute' where character_id = $1", [d.char]);
  await assert.rejects(dig(d, [-35, 9, 0]), /Too far/);
  assert.equal(await saved(d.world), undefined);
  assert.equal(await count(d.char, "mat_stone"), 0);
  await d.at(-69, 19);
  await wield(d.char, "wpn_copper_pick");
  assert.deepEqual((await dig(d, [-35, 8, 4])).drops, [["mat_coal", 2], ["mat_stone", 1]], "the better pick breaks what the first could not");
});

test("a W02 save from before the cut paid out loads as it was and is added to, not replaced", async () => {
  const d = await digger("wpn_stone_pick");
  const old = [[-35, 10, 0], [-35, 10, 1], [-34, 10, 0]];
  await pg.query("insert into vm_solo_meta (k, v) values ($1, $2)", [excavationKey(d.world), JSON.stringify(old)]);
  await assert.rejects(dig(d, [-35, 10, 0]), /already excavated/);
  const { edits } = await dig(d, [-35, 9, 0]);
  assert.deepEqual(edits.map(String).sort(), [...old, [-35, 9, 0]].map(String).sort());
});

test("a full bag spills onto the ground instead of losing the ore", async () => {
  const d = await digger("wpn_stone_pick");
  await pg.query("select vm_add_item($1::uuid, 'mat_wood', 39)", [d.char]);
  const r = await dig(d, [-35, 8, 2]);
  assert.equal(r.spilled, true);
  const { rows } = await pg.query<{ def: string; n: number }>("select def, sum(count)::int as n from vm_ground where world_id = $1 group by def order by def", [d.world]);
  const total = (def: string) => (rows.find((x) => x.def === def)?.n ?? 0) + (r.drops.find(([id]) => id === def)?.[1] ?? 0);
  assert.deepEqual([total("mat_copper"), total("mat_stone")], [2, 1]);
});

test("nobody's homestead in the world can be undermined", async () => {
  const d = await digger("wpn_stone_pick");
  await pg.query("insert into vm_solo_meta (k, v) values ($1, $2)", ["homestead." + d.char, JSON.stringify({ pieces: [{ kind: "bench", i: -35, j: 0, turn: 0, x: -69, z: 19 }], chests: {}, bed: null })]);
  await assert.rejects(dig(d, [-35, 9, 0]), /built on this ground/);
  assert.equal(await count(d.char, "mat_stone"), 0);
});
