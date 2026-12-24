// Digging in the single-player save, against the real schema in an in-process PGlite.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { DigField, regionOf, type Cell } from "../game/world/digField.ts";
import { changeGround, type GroundChange, loadGround, ORE_ROOM } from "./dig-save.ts";

const pg = new PGlite();
await pg.exec("create table vm_solo_meta (k text primary key, v text not null)");
for (const f of ["schema.sql", "seed.sql"]) await pg.exec(readFileSync(new URL("../../server/" + f, import.meta.url), "utf8"));
async function call(fn: string, args: Record<string, unknown>): Promise<any> {
  const names = Object.keys(args), params = names.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]));
  return (await pg.query<{ r: unknown }>(`select ${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, params)).rows[0]?.r ?? null;
}
async function miner(name: string) {
  const p_secret = `dig-test-${name}-0123456789abcdef0123456789abcdef`, p = { p_player: await call("vm_register", { p_secret }), p_secret };
  const c = await call("vm_create_character", { ...p, p_name: name, p_look: {} });
  const w = await call("vm_create_world", { ...p, p_name: name + "'s world" });
  await call("vm_enter", { ...p, p_world: w.id, p_char: c.id });
  const count = async (def: string) => (await pg.query<{ n: number }>("select coalesce(sum(count), 0)::int as n from vm_items where character_id = $1 and def = $2", [c.id, def])).rows[0].n;
  const load = async () => (await pg.query<{ n: number }>("select coalesce(sum(i.count), 0)::int as n from vm_items i join vm_item_defs d on d.id = i.def where i.character_id = $1 and d.kind = 'mat'", [c.id])).rows[0].n;
  const ground = async () => (await pg.query<{ def: string; count: number }>("select def, count from vm_ground where world_id = $1 order by def", [w.id])).rows;
  const field = new DigField(() => 0, { minX: -100, maxX: 100, minZ: -100, maxZ: 100 });
  const change = (cell: Cell, o: Partial<GroundChange>) => pg.transaction((tx: Transaction) => changeGround(tx, c.id, w.id,
    { region: regionOf(cell), save: field.save(regionOf(cell)), x: cell[0], z: cell[2], tier: 0, ...o }));
  return { c, w, count, load, ground, field, change, give: (def: string, n: number) => pg.query("select vm_put_item($1, $2, $3)", [c.id, def, n]) };
}

test("a dug block and what came out of it are saved together, and come back", async () => {
  const m = await miner("Digger");
  for (const cell of [[0, -1, 0], [40, -1, 0]] as Cell[]) {
    m.field.dig(cell);
    const r = await m.change(cell, { give: { id: "mat_soil", n: 1, rubble: true } });
    assert.equal(r.got, 1);
  }
  assert.equal(await m.count("mat_soil"), 2);
  const again = new DigField(() => 0, m.field.bounds);
  for (const part of (await loadGround(pg, m.w.id)).parts) again.load(part);
  assert.deepEqual(again.cells(), m.field.cells());
  assert.deepEqual((await loadGround(pg, "another-world")).parts, []);
});

test("rock needs the pick that is in the hand, and a refused swing changes nothing", async () => {
  const m = await miner("Barehand");
  m.field.dig([0, -4, 0]);
  await assert.rejects(m.change([0, -4, 0], { tier: 2, give: { id: "mat_stone", n: 1, rubble: true } }), /stronger pick/);
  assert.equal(await m.count("mat_stone"), 0);
  assert.deepEqual((await loadGround(pg, m.w.id)).parts, []);
  await m.give("wpn_stone_pick", 1);
  await assert.rejects(m.change([0, -4, 0], { tier: 2 }), /stronger pick/, "carried is not held");
  await pg.query("select vm_equip_def($1, 'wpn_stone_pick')", [m.c.id]);
  assert.equal((await m.change([0, -4, 0], { tier: 2, give: { id: "mat_stone", n: 1, rubble: true } })).got, 1);
  await assert.rejects(m.change([0, -4, 0], { tier: 7 }), /stronger pick/);
});

test("a blow counts with the pick it was struck with, though another weapon is in the hand by the time it is saved", async () => {
  const m = await miner("Swapper");
  await m.give("wpn_stone_pick", 1);
  const { rows: [{ uid }] } = await pg.query<{ uid: string }>("select uid from vm_items where character_id = $1 and def = 'wpn_stone_pick'", [m.c.id]);
  assert.equal((await m.change([0, -4, 0], { tier: 2, pick: uid, give: { id: "mat_stone", n: 1, rubble: true } })).got, 1);
  await assert.rejects(m.change([0, -4, 0], { tier: 3, pick: uid }), /stronger pick/, "it is still only a stone pick");
  await pg.query("delete from vm_items where character_id = $1 and uid = $2", [m.c.id, uid]);
  await assert.rejects(m.change([0, -4, 0], { tier: 2, pick: uid }), /stronger pick/, "and one that is gone breaks nothing");
});

test("rubble joins only the heaps it is told of, so none falls through the rock onto another level", async () => {
  const m = await miner("Stacker");
  await m.give("mat_stone", 40);
  const spoil = (heaps?: string[]) => m.change([0, -3, 0], { heaps, give: { id: "mat_stone", n: 1, rubble: true } });
  const above = (await spoil()).heap!, below = (await spoil([])).heap!;
  assert.notEqual(above, below);
  assert.equal((await spoil([below])).heap, below);
  assert.deepEqual((await m.ground()).map((g) => g.count).sort(), [1, 2]);
  await pg.query("update vm_ground set claimed_at = now() where id = $1", [below]);
  assert.notEqual((await spoil([below])).heap, below, "a heap that has been taken is no heap");
});

test("ground put back costs exactly what it is made of; with none left nothing is built", async () => {
  const m = await miner("Filler");
  await m.give("mat_clay", 1);
  m.field.place([0, 0, 0], "clay");
  await m.change([0, 0, 0], { take: [["mat_clay", 1]] });
  assert.equal(await m.count("mat_clay"), 0);
  const saved = (await loadGround(pg, m.w.id)).parts;
  m.field.place([0, 1, 0], "clay");
  await assert.rejects(m.change([0, 1, 0], { take: [["mat_clay", 1]] }), /materials/);
  assert.deepEqual((await loadGround(pg, m.w.id)).parts, saved);
});

test("a full pack loses nothing: rubble stops early in one heap, ore fills the space kept for it", async () => {
  const m = await miner("Hauler");
  const start = await m.load();
  let dropped = 0;
  const heaps = new Set<string>();
  for (let n = 0; n < 40; n++) {
    const r = await m.change([0, -1, 0], { heaps: [...heaps], give: { id: "mat_soil", n: 1, rubble: true } });
    dropped += r.dropped;
    if (r.heap) heaps.add(r.heap);
  }
  assert.equal(await m.load(), 40 - ORE_ROOM);
  assert.equal(await m.count("mat_soil") + dropped, 40, "every block is in the pack or on the ground");
  assert.deepEqual(await m.ground(), [{ def: "mat_soil", count: dropped }], "one heap");
  assert.equal(dropped, 40 - (40 - ORE_ROOM - start));
  assert.equal((await pg.query("select 1 from vm_xchg_log where world_id = $1 and kind = 'drop'", [m.w.id])).rows.length, 1, "one entry for the heap, not one a block");
  for (let n = 0; n < 7; n++) await m.change([0, -9, 0], { heaps: [...heaps], give: { id: "mat_iron", n: 2, rubble: false } });
  assert.equal(await m.load(), 40);
  assert.equal(await m.count("mat_iron"), ORE_ROOM);
  assert.deepEqual(await m.ground(), [{ def: "mat_iron", count: 2 }, { def: "mat_soil", count: dropped }]);
});

test("the first starter cut is still read, and never overwritten", async () => {
  const m = await miner("Veteran");
  const k = "excavation.v1." + m.w.id;
  await pg.query("insert into vm_solo_meta (k, v) values ($1, $2)", [k, "[[-35,10,0],[-35,10,1]]"]);
  const saved = await loadGround(pg, m.w.id);
  assert.deepEqual(saved.starter, [[-35, 10, 0], [-35, 10, 1]]);
  m.field.loadStarterCut(saved.starter);
  assert.equal(m.field.solid(-70, -1, 20), false);
  m.field.dig([-70, -2, 20]);
  await m.change([-70, -2, 20], {});
  assert.equal((await pg.query<{ v: string }>("select v from vm_solo_meta where k = $1", [k])).rows[0].v, "[[-35,10,0],[-35,10,1]]");
});

test("a heap is offered only when it fits, and rubble not once only the room kept for ore is left", async () => {
  const { heapFits } = await import("../game/data/strata.ts");
  assert.equal(heapFits("mat_soil", 2, 26, 40), true);
  assert.equal(heapFits("mat_soil", 1, 40 - ORE_ROOM, 40), false);
  assert.equal(heapFits("mat_stone", 40 - ORE_ROOM, 8, 40), true, "a full pile can be fetched by someone carrying little");
  assert.equal(heapFits("mat_iron", 2, 40 - ORE_ROOM, 40), true);
  assert.equal(heapFits("mat_iron", 1, 40, 40), false);
});
