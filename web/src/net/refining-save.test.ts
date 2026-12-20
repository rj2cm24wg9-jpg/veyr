import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { readRefiningIntent, refineOnce } from "./refining-save.ts";

test("E04 restores only well-formed pending refining intents", () => {
  const intent = { request: randomUUID(), nextCrafts: 5 };
  assert.deepEqual(readRefiningIntent(JSON.stringify(intent)), intent);
  for (const raw of [null, "{", "{}", JSON.stringify({ ...intent, nextCrafts: -1 })])
    assert.equal(readRefiningIntent(raw), undefined);
});

test("E04 solo steel chain enforces station and ingredients, rolls back interruption, and replays without debit", async (t) => {
  const pg = new PGlite();
  t.after(() => pg.close());
  for (const file of ["schema.sql", "seed.sql"])
    await pg.exec(readFileSync(new URL("../../server/" + file, import.meta.url), "utf8"));
  await pg.exec("create table vm_solo_meta(k text primary key, v text not null)");
  const secret = randomUUID();
  const { rows: [{ p, c, w }] } = await pg.query<{ p: string; c: string; w: string }>(`
    with identity as (select vm_register($1) p)
    select p, vm_create_character(p,$1,'Ash','{}')->>'id' c, vm_create_world(p,$1,'Vale')->>'id' w from identity`, [secret]);
  await pg.query("select vm_enter($1,$2,$3,$4)", [p, secret, w, c]);
  await pg.query("update vm_characters set xp=10000000 where id=$1", [c]);
  const give = (id: string, n: number) => pg.query("select vm_add_item($1,$2,$3)", [c, id, n]);
  const counts = async () => (await pg.query(
    `select vm_count(id,'mat_iron') as iron, vm_count(id,'mat_coal') as coal, vm_count(id,'mat_steel') as steel,
            vm_count(id,'wpn_steel_dagger') as dagger, crafts from vm_characters where id=$1`, [c],
  )).rows[0];
  const craft = (request: string, recipe = "recipe_steel", interrupted = false) =>
    pg.transaction(async tx => {
      const args = { p_player: p, p_secret: secret, p_world: w, p_char: c, p_recipe: recipe, p_station: "blacksmith" };
      const result = await refineOnce(tx, args, request, async () => (await tx.query<{ r: Awaited<ReturnType<typeof refineOnce>> }>(
        "select vm_craft($1,$2,$3,$4,$5,$6) as r", Object.values(args),
      )).rows[0].r);
      if (interrupted) throw new Error("interrupted before commit");
      return result;
    });
  const first = randomUUID();
  await give("mat_iron", 6);
  await assert.rejects(craft(first), /station/);
  await pg.exec(`update vm_members m set zone = s.zone, x = s.x, z = s.z from vm_stations s where s.id = 'hv_smith'`);
  await assert.rejects(craft(first), /materials/);
  assert.deepEqual(await counts(), { iron: 6, coal: 0, steel: 0, dagger: 0, crafts: 0 });
  await give("mat_coal", 3);
  await assert.rejects(craft(first, "recipe_steel", true), /interrupted before commit/);
  assert.deepEqual(await counts(), { iron: 6, coal: 3, steel: 0, dagger: 0, crafts: 0 });
  await craft(first);
  await craft(first);
  assert.deepEqual(await counts(), { iron: 4, coal: 2, steel: 1, dagger: 0, crafts: 1 });
  await assert.rejects(craft(first, "recipe_steel_dagger"), /already used/);
  await craft(randomUUID());
  await give("mat_bone", 1);
  const finish = randomUUID();
  assert.equal((await craft(finish, "recipe_steel_dagger")).made, "wpn_steel_dagger");
  assert.equal((await craft(finish, "recipe_steel_dagger")).crafts, 3);
  assert.equal((await craft(first)).items.some(s => s.def === "mat_steel"), false);
  assert.deepEqual(await counts(), { iron: 2, coal: 1, steel: 0, dagger: 1, crafts: 3 });
});
