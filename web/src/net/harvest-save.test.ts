// SETL-03: harvesting a wheat field through the single player save, on the real schema in an in-process PGlite.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { changeHomestead, loadHomestead } from "./homestead-save.ts";
import { pieceKey, piecePoint, snapPiece, type Homestead } from "../game/systems/homestead.ts";
import { FIELD_GROW_MS, FIELD_YIELD, VILLAGE_FOOD, VILLAGE_PALISADE } from "../game/systems/settlement.ts";

const pg = new PGlite();
for (const f of ["schema.sql", "seed.sql"]) await pg.exec(readFileSync(new URL("../../server/" + f, import.meta.url), "utf8"));
await pg.exec("create table if not exists vm_solo_meta (k text primary key, v text not null)");

async function call(fn: string, args: Record<string, unknown>): Promise<any> {
  const names = Object.keys(args);
  const params = names.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]));
  const res = await pg.query<{ r: unknown }>(`select ${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, params);
  return res.rows[0]?.r ?? null;
}
async function character(name: string) {
  const secret = "harvest-test-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const p = { p_player: await call("vm_register", { p_secret: secret }), p_secret: secret };
  return (await call("vm_create_character", { ...p, p_name: name, p_look: {} })).id as string;
}
async function wheat(char: string) {
  const { rows } = await pg.query<{ n: number }>("select coalesce(sum(count), 0)::int as n from vm_items where character_id = $1 and def = 'mat_wheat'", [char]);
  return rows[0].n;
}
const at = (kind: string, x: number, z = 10) => snapPiece(kind, x, z, 0);
const T0 = 1_700_000_000_000;

/** A fed village (so Wenna lives there) with one field sown at T0. */
function plot(food = VILLAGE_FOOD): Homestead {
  const pieces = [at("campfire", 5), at("well", 12), at("bench", 16), { ...at("field", 20), sown: T0 }];
  for (let k = 0; k < 4; k++) pieces.push(at("bed", -20 + k * 2));
  for (let k = 0; k < VILLAGE_PALISADE; k++) pieces.push(at("palisade", 30 + k * 2, 20));
  const chest = at("barrel", 40);
  pieces.push(chest);
  return { pieces, chests: { [pieceKey(chest)]: food ? [{ id: "cons_bread", n: food }] : [] }, bed: null };
}
async function save(char: string, p: Homestead) {
  await pg.query("insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v", ["homestead." + char, JSON.stringify(p)]);
}
const harvest = (char: string, p: Homestead, now: number) => {
  const field = p.pieces.find((q) => q.kind === "field")!;
  const spot = piecePoint(field);
  return pg.transaction((t: Transaction) => changeHomestead(t, char, { x: spot.x + 1, z: spot.z }, { type: "harvest", key: pieceKey(field) }, now));
};

test("SETL-03: a ripe field tended by the farmer gives wheat once, then must grow again", async () => {
  const char = await character("Reaper");
  const p = plot();
  await save(char, p);
  await assert.rejects(harvest(char, p, T0 + FIELD_GROW_MS - 1000), /still growing/);
  assert.equal(await wheat(char), 0);
  const res = await harvest(char, p, T0 + FIELD_GROW_MS);
  assert.equal(await wheat(char), FIELD_YIELD);
  assert.equal(res.plot.pieces.find((q) => q.kind === "field")!.sown, T0 + FIELD_GROW_MS, "re-sown as it is cut");
  assert.equal((await loadHomestead(pg, char)).pieces.find((q) => q.kind === "field")!.sown, T0 + FIELD_GROW_MS, "and saved");
  await assert.rejects(harvest(char, p, T0 + FIELD_GROW_MS + 1000), /still growing/);
  assert.equal(await wheat(char), FIELD_YIELD, "no second harvest from the same growth");
});

test("SETL-03: without a farmer (no food put by) the field gives nothing", async () => {
  const char = await character("Fallow");
  const p = plot(0);
  await save(char, p);
  await assert.rejects(harvest(char, p, T0 + FIELD_GROW_MS * 3), /Nobody tends this field/);
  assert.equal(await wheat(char), 0);
});

test("SETL-03: a field placed through the save is sown at that moment", async () => {
  const char = await character("Sower");
  await save(char, { pieces: [], chests: {}, bed: null });
  for (const id of ["mat_wood", "mat_wheat"]) await pg.query("select vm_add_item($1::uuid, $2, 10)", [char, id]);
  const field = at("field", 20);
  const spot = piecePoint(field);
  const res = await pg.transaction((t: Transaction) => changeHomestead(t, char, { x: spot.x + 2, z: spot.z }, { type: "place", piece: field, terrain: [0, 0, 0, 0, 0] }, T0));
  assert.equal(res.plot.pieces[0].sown, T0);
  assert.equal(await wheat(char), 7, "three wheat sown");
});
