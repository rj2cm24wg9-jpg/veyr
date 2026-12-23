// CAVES-01: the caves reach a realm seeded before them. Runs the real schema and seed in PGlite, takes away
// every row the caves brought (a realm as it stood before), applies migrations/CAVES-01.sql and expects the
// same rows back, twice over (a migration that is run again must change nothing).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { CAVE_IDS } from "../src/game/data/caves.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const migration = read("./migrations/CAVES-01.sql");
const zones = CAVE_IDS.map((z) => `'${z}'`).join(", ");
const items = [...migration.matchAll(/^ {2}\('((?:mat|wpn|arm)_\w+)', /gm)].map(([, id]) => id);
const recipes = [...new Set([...migration.matchAll(/^ {2}\('(recipe_\w+)', /gm)].map(([, id]) => id))];
// the silk and the bat wing came with NIGHT-01, whose own rows lean on them: the migration still carries them, for a realm
// that never had that rollout, but they are not the caves' to take away
const shared = ["mat_spider_silk", "mat_bat_wing"];
const inList = (ids) => ids.map((i) => `'${i}'`).join(", ");

// what the caves brought, table by table, in an order that can be taken away without breaking a reference
const slices = () => [
  ["vm_mine_defs", `zone in (${zones})`, "id"],
  ["vm_mob_spawns", `zone in (${zones})`, "key"],
  ["vm_portals", `from_zone in (${zones}) or to_zone in (${zones})`, "id"],
  ["vm_loot", "kind in ('cave_spider', 'cave_bat')", "kind, item"],
  ["vm_mob_kinds", "kind in ('cave_spider', 'cave_bat')", "kind"],
  ["vm_recipe_inputs", `recipe in (${inList(recipes)})`, "recipe, item"],
  ["vm_recipes", `id in (${inList(recipes)})`, "id"],
  ["vm_item_defs", `id in (${inList(items.filter((i) => !shared.includes(i)))})`, "id"],
  ["vm_zones", `id in (${zones})`, "id"],
];

async function rows(pg) {
  const out = {};
  for (const [t, where, order] of slices()) out[t] = (await pg.query(`select * from ${t} where ${where} order by ${order}`)).rows;
  return out;
}

test("CAVES-01 brings every cave row to a realm seeded before the caves, and running it again changes nothing", async () => {
  assert.equal(items.length, 23, "the 23 cave items");
  assert.equal(recipes.length, 11, "the 11 cave recipes");
  for (const id of shared) assert.ok(items.includes(id), `${id} comes with the caves too`);
  const pg = new PGlite();
  await pg.exec(read("./schema.sql"));
  await pg.exec(read("./seed.sql"));
  const seeded = await rows(pg);
  assert.equal(seeded.vm_zones.length, CAVE_IDS.length, "every cave is a zone in the seed");
  assert.ok(seeded.vm_mob_spawns.length > 0 && seeded.vm_mine_defs.length > 0 && seeded.vm_portals.length === CAVE_IDS.length * 2);

  for (const [t, where] of slices()) await pg.exec(`delete from ${t} where ${where}`);
  const before = await rows(pg);
  for (const t of Object.keys(before)) assert.equal(before[t].length, 0, `${t} emptied of cave rows`);

  await pg.exec(migration);
  assert.deepEqual(await rows(pg), seeded, "the migration restores the seeded cave rows exactly");
  await pg.exec(migration);
  assert.deepEqual(await rows(pg), seeded, "a second run changes nothing");
  await pg.close();
});
