// P05 prep. Real rules and realm SQL run in memory. Only this fixture adds receipts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eatRawFood } from "../../net/food-save.ts";
import { PLAY_ITEMS, RECIPES } from "../data/items.ts";
import { statsFor } from "../data/progression.ts";
import { drainHunger, foodOf, HUNGER_RESPAWN, hungerEffects, hungerState,
  isRawFood, planEat, readHunger, starveHp } from "../systems/hunger.ts";

let db = new PGlite();
after(() => db.close());
for (const file of ["schema.sql", "seed.sql"]) {
  await db.exec(readFileSync(new URL("../../../server/" + file, import.meta.url), "utf8"));
}

async function character(def: string, n: number) {
  const secret = randomUUID();
  const { rows: [user] } = await db.query<{ player: string; actor: string }>(`
    with auth as (select vm_register($1) player)
    select player,vm_create_character(player,$1,'Ash','{}')->>'id' actor from auth`, [secret]);
  await db.query("select vm_add_item($1,$2,$3)", [user.actor, def, n]);
  const { rows: [stack] } = await db.query<{ uid: string; count: number }>(
    "select uid,count from vm_items where character_id=$1 and def=$2", [user.actor, def]);
  assert.equal(stack.count, n);
  return { ...user, secret, uid: stack.uid, def };
}
type User = Awaited<ReturnType<typeof character>>;
const count = async (u: User) => (await db.query<{ n: number }>(
  "select vm_count($1,$2) n", [u.actor, u.def])).rows[0].n;

test("P05 main | hunger changes regeneration, starvation has a floor and raw food cannot heal", () => {
  assert.equal(readHunger(undefined), 80);
  assert.equal(drainHunger(80, 60, true), 76);
  assert.equal(drainHunger(80, 60, false), 77.5);
  assert.deepEqual([75, 40, 15, 0].map(h => hungerEffects(h).stamRegen), [1.1, 1, 0.85, 0.7]);
  assert.equal(starveHp(100, 100, 0, 300), 25);
  assert.equal(starveHp(0, 100, 0, 10), 0);
  assert.equal(HUNGER_RESPAWN, 50);
  assert.equal(planEat("mat_meat", 100, true, false).ok, false);
  assert.equal(planEat("cons_roast", 100, true, true).ok, true);
});

test("P05 main | four healing cook outputs have no hunger entry", () => {
  const cooked = RECIPES.filter(r => r.station === "cook" && PLAY_ITEMS[r.out].heal > 0);
  assert.deepEqual(cooked.filter(r => !foodOf(r.out)).map(r => r.out).sort(),
    ["cons_bone_broth", "cons_jerky", "cons_marrow_pie", "cons_meat_skewer"]);
  assert.equal(foodOf("cons_roast")?.nourish, 28);
});

test("P05 main | two identical calls debit two servings when the same UID still has stock", async () => {
  for (const def of ["mat_meat", "cons_roast"]) {
    const u = await character(def, 3);
    async function use() {
      if (isRawFood(def)) await db.transaction(tx => eatRawFood(tx, u.actor, def, u.uid));
      else await db.query("select vm_use($1,$2,$3,$4)", [u.player, u.secret, u.actor, u.uid]);
    }
    await use();
    assert.equal(await count(u), 2);
    await use();
    assert.equal(await count(u), 1);
  }
});
