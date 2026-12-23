import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const pg = new PGlite();
for (const f of ["schema.sql", "seed.sql"]) await pg.exec(readFileSync(new URL("../../server/" + f, import.meta.url), "utf8"));
/** Named-argument calls, as the realm client makes them (see server/db.mjs). */
async function call(fn: string, args: Record<string, unknown>): Promise<any> {
  const names = Object.keys(args);
  const params = names.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]));
  const res = await pg.query<{ r: unknown }>(`select ${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, params);
  return res.rows[0]?.r ?? null;
}

async function character(name: string, world?: { id: string; code: string }) {
  const secret = "earth-test-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const p = { p_player: await call("vm_register", { p_secret: secret }), p_secret: secret };
  const c = await call("vm_create_character", { ...p, p_name: name, p_look: {} });
  const w = world ?? await call("vm_create_world", { ...p, p_name: name + "'s world" });
  if (world) await call("vm_join", { ...p, p_code: world.code, p_char: c.id });
  else await call("vm_enter", { ...p, p_world: w.id, p_char: c.id });
  return { char: c.id, world: w.id };
}

import { commitEarth, loadEarth } from "./earthworks-save.ts";
import { Excavation } from "../game/world/excavation.ts";
import { planEarth, type Intent } from "../game/systems/earthworks.ts";

test("solo cut, concurrent stone backfill, lost response, reload and forced rollback conserve stock", async () => {
  await pg.exec("create table vm_solo_meta(k text primary key, v text not null)");
  const { char, world } = await character("Quarry");
  await pg.query("select vm_put_item($1,'mat_stone',3)", [char]);
  const field = new Excavation(() => 0, { minX: -10, minZ: -10, maxX: 10, maxZ: 10 }, () => false);
  const stock = async () => (await pg.query<{ n: number }>("select vm_count($1,'mat_stone') n", [char])).rows[0].n;
  const snapshot = async () => (await pg.query<{ v: string }>("select v from vm_solo_meta where k=$1", ["excavation.v1." + world])).rows[0].v;
  const plan = async (a: Intent) => {
    const earth = await loadEarth(pg, world, char);
    return planEarth({ field, earth, stones: await stock(), room: 10, pick: true, check: () => null }, a);
  };
  const cut = await plan({ cut: [0,0,0] });
  await pg.transaction(tx => commitEarth(tx, world, char, () => cut));
  assert.equal((await loadEarth(pg, world, char)).soil, 1);
  field.restore(JSON.parse(await snapshot()));
  const fill = await plan({ work: "Backfill", cells: [[0,0]], fill: "Stone" });
  const apply = () => pg.transaction(tx => commitEarth(tx, world, char, () => fill));
  await assert.rejects(pg.transaction(async tx => {
    await commitEarth(tx, world, char, () => fill);
    throw new Error("forced rollback");
  }), /forced rollback/);
  assert.equal(await stock(), 3);
  assert.equal(await snapshot(), "[[0,0,0]]");
  const both = await Promise.allSettled([apply(), apply()]);
  assert.equal(both.filter(r => r.status === "fulfilled").length, 1);
  await assert.rejects(apply(), /Terrain changed/);
  assert.equal(await stock(), 2);
  assert.equal(await snapshot(), "[]");
  assert.deepEqual(await loadEarth(pg, world, char), { revision: 2, stoneCells: ["0,0,0"], soil: 1 });
  await pg.close();
});
