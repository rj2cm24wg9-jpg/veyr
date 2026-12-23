// The starter cut's hole and its yield are one save: paid once, gated by the equipped pick, never lost to a full bag.
// Runs the real schema (server/schema.sql) in an in-process PGlite, as the single player save does.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Block } from "../game/world/excavation.ts";
import { digExcavation, loadExcavation } from "./excavation-save.ts";

const pg = new PGlite();
await pg.exec("create table vm_solo_meta (k text primary key, v text not null)");
for (const f of ["schema.sql", "seed.sql"]) await pg.exec(readFileSync(new URL("../../server/" + f, import.meta.url), "utf8"));
const one = async <T>(sql: string, params: unknown[] = []) => (await pg.query<{ r: T }>(sql, params)).rows[0]?.r;

async function digger() {
  const secret = "dig-test-secret-0123456789abcdef-" + Math.random();
  const p = await one<string>("select vm_register($1) as r", [secret]);
  const c = await one<{ id: string }>("select vm_create_character($1, $2, 'Digger', '{}') as r", [p, secret]);
  const w = await one<{ id: string }>("select vm_create_world($1, $2, 'Quarry') as r", [p, secret]);
  await pg.query("select vm_enter($1, $2, $3, $4)", [p, secret, w!.id, c!.id]);
  const char = c!.id, world = w!.id;
  return {
    char, world,
    stand: (x: number, z: number, zone = "over") => pg.query("update vm_members set x = $3, z = $4, zone = $5, pos_at = now() where world_id = $1 and character_id = $2", [world, char, x, z, zone]),
    wield: async (def: string) => { await pg.query("select vm_add_item($1, $2, 1)", [char, def]); await pg.query("select vm_equip_def($1, $2)", [char, def]); },
    give: (def: string, n: number) => pg.query("select vm_put_item($1, $2, $3)", [char, def, n]),
    dig: (b: Block) => pg.transaction((tx) => digExcavation(tx, char, world, b)),
    count: (def: string) => one<number>("select vm_count($1, $2) as r", [char, def]),
    cuts: () => loadExcavation(pg, world),
  };
}

test("a cut pays its block once: rock gives stone, a copper block gives copper", async () => {
  const d = await digger();
  await d.stand(-69, 19);
  await d.wield("wpn_stone_pick");
  const rock = await d.dig([-35, 10, 0]);
  assert.deepEqual([rock.item, rock.got, rock.dropped], ["mat_stone", 1, 0]);
  await d.dig([-35, 8, 0]);
  assert.equal(await d.count("mat_stone"), 1);
  assert.equal(await d.count("mat_copper"), 2);
  await assert.rejects(d.dig([-35, 8, 0]), /already excavated/);
  assert.equal(await d.count("mat_copper"), 2);
  assert.deepEqual(await d.cuts(), [[-35, 10, 0], [-35, 8, 0]]);
});

test("a refused cut saves no hole and pays nothing: no pick, too weak a pick, out of reach, protected, out of bounds", async () => {
  const d = await digger();
  await d.stand(-69, 21);
  await assert.rejects(d.dig([-35, 10, 0]), /stronger pick/);
  await d.wield("wpn_stone_pick");
  await assert.rejects(d.dig([-35, 10, 3]), /stronger pick/, "coal is too hard for a Stone Pick");
  await assert.rejects(d.dig([-38, 6, 0]), /Too far/);
  await assert.rejects(d.dig([-37, 10, 0]), /protected/, "the climb-out landing");
  await d.stand(-61, 21);
  await assert.rejects(d.dig([-30, 10, 0]), /ends here/);
  await d.stand(-69, 21, "hunt");
  await assert.rejects(d.dig([-35, 10, 0]), /Too far/);
  assert.equal(await d.cuts(), undefined);
  assert.equal(await d.count("mat_stone"), 0);
  await d.stand(-69, 21);
  await d.wield("wpn_copper_pick");
  await d.dig([-35, 10, 3]);
  assert.equal(await d.count("mat_coal"), 2);
});

test("a full bag puts the yield on the ground, and cuts saved before ore existed are kept", async () => {
  const d = await digger();
  await pg.query("insert into vm_solo_meta values ($1, $2)", ["excavation.v1." + d.world, "[[-35,10,0],[-35,8,0]]"]);
  await d.stand(-69, 19);
  await d.wield("wpn_stone_pick");
  await d.give("mat_wood", 39);
  const r = await d.dig([-35, 8, 1]);
  assert.deepEqual([r.got, r.dropped], [1, 1]);
  assert.deepEqual(await d.cuts(), [[-35, 10, 0], [-35, 8, 0], [-35, 8, 1]]);
  const { rows } = await pg.query("select def, count, x, z from vm_ground where world_id = $1", [d.world]);
  assert.deepEqual(rows, [{ def: "mat_copper", count: 1, x: -69, z: 19 }]);
});
