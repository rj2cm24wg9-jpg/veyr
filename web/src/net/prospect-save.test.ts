// Sounding stakes: earned at the forge, paid for in the same save, gated by the pick in hand, kept with the world.
// Runs the real schema (server/schema.sql) in an in-process PGlite, as the single player save does.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Block } from "../game/world/excavation.ts";
import { digExcavation } from "./excavation-save.ts";
import { loadProspect, plantStake, pullStake } from "./prospect-save.ts";

const pg = new PGlite();
await pg.exec("create table vm_solo_meta (k text primary key, v text not null)");
for (const f of ["schema.sql", "seed.sql"]) await pg.exec(readFileSync(new URL("../../server/" + f, import.meta.url), "utf8"));
const one = async <T>(sql: string, params: unknown[] = []) => (await pg.query<{ r: T }>(sql, params)).rows[0]?.r;

async function digger() {
  const secret = "stake-test-secret-0123456789abcdef-" + Math.random();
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
    /** what vm_note_craft writes when Mara's forge makes the pick */
    forge: () => pg.query("update vm_characters set craft_counts = '{\"recipe_copper_pick\": 1}' where id = $1", [char]),
    plant: (x: number, z: number) => pg.transaction((tx) => plantStake(tx, char, world, x, z)),
    pull: (x: number, z: number) => pg.transaction((tx) => pullStake(tx, char, world, x, z)),
    known: () => loadProspect(pg, char, world),
  };
}

const COAL = 2;

test("only a Copper Pick of your own making teaches it; a given one does not, and nothing is spent", async () => {
  const d = await digger();
  await d.stand(-69, 21);
  await d.wield("wpn_copper_pick");
  await d.give("mat_wood", 2);
  assert.deepEqual(await d.known(), { unlocked: false, stakes: [] });
  await assert.rejects(d.plant(-69, 20.4), /Forge a Copper Pick/);
  await d.forge();
  assert.equal((await d.known()).unlocked, true);
  await d.wield("wpn_stone_pick");
  await assert.rejects(d.plant(-69, 20.4), /Equip a Copper Pick/);
  await d.wield("wpn_copper_pick");
  await d.stand(-69, 21, "hunt");
  await assert.rejects(d.plant(-69, 20.4), /Too far/);
  await d.stand(-69, 27);
  await assert.rejects(d.plant(-69, 20.4), /Too far/);
  assert.equal(await d.count("mat_wood"), 2);
  assert.deepEqual((await d.known()).stakes, []);
});

test("a stake costs one wood, is kept with the world, and a refused one costs nothing", async () => {
  const d = await digger();
  await d.forge();
  await d.wield("wpn_copper_pick");
  await d.give("mat_wood", 1);
  await d.stand(-69, 21);
  const { planted } = await d.plant(-69.004, 20.4);
  assert.deepEqual(planted, { x: -69, z: 20.4, pocket: COAL });
  assert.equal(await d.count("mat_wood"), 0);
  assert.deepEqual((await d.known()).stakes, [planted]);
  await d.stand(-69, 15);
  await assert.rejects(d.plant(-69, 15), "no wood left");
  assert.deepEqual((await d.known()).stakes, [planted]);
  await assert.rejects(d.pull(-69, 20.4), /Too far/);
  await d.stand(-69, 21);
  assert.deepEqual(await d.pull(-69, 20.4), []);
  await assert.rejects(d.pull(-69, 20.4), /No stake/);
  assert.equal(await d.count("mat_wood"), 0);
});

test("sound, dig where it says, and the coal is there: the next stake answers for something else", async () => {
  const d = await digger();
  await d.forge();
  await d.wield("wpn_copper_pick");
  await d.give("mat_wood", 2);
  await d.stand(-69, 21);
  await d.plant(-69, 20.4);
  for (const k of [0, 1, 2]) await d.dig([-35, 10, k]);
  await d.dig([-35, 10, 3]);
  assert.equal(await d.count("mat_coal"), 2);
  const { planted } = await d.plant(-69, 22);
  assert.notEqual(planted.pocket, COAL);
});
