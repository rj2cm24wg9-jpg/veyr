// SURVIVAL-COOK-02: cook hunted meat at a campfire and eat it, all decided by the realm.
//   node --experimental-strip-types --test server/survival-cook.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { openDb } from "./db.mjs";
import { ITEMS, RECIPES } from "../src/game/data/items.ts";
import { STATIONS, ZONES } from "../src/game/data/zones.ts";

const db = await openDb();
const call = (fn, args) => db.rpc(fn, args);
const count = (items, def) => items.filter((s) => s.def === def).reduce((a, s) => a + s.count, 0);

async function setup(name) {
  const secret = "cook-secret-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const p = { p_player: await call("vm_register", { p_secret: secret }), p_secret: secret };
  const c = await call("vm_create_character", { ...p, p_name: name, p_look: {} });
  const w = await call("vm_create_world", { ...p, p_name: name + "'s world" });
  await call("vm_enter", { ...p, p_world: w.id, p_char: c.id });
  return { p, c, w, args: { ...p, p_world: w.id, p_char: c.id } };
}
const place = (s, zone, x, z) =>
  db.pg.query("update vm_members set zone = $3, x = $4, z = $5, pos_at = now(), last_seen = now() where character_id = $1 and world_id = $2",
    [s.c.id, s.w.id, zone, ZONES[zone].ox + x, z]);
const give = (s, def, n = 1) => db.pg.query("select vm_add_item($1::uuid, $2, $3)", [s.c.id, def, n]);
const items = async (s) => (await db.pg.query("select vm_items_json($1::uuid) as r", [s.c.id])).rows[0].r;
const camp = STATIONS.find((s) => s.id === "glade_camp");

const FOODS = [
  { id: "cons_meat_skewer", recipe: "recipe_meat_skewer", inputs: [["mat_meat", 1], ["herb_marigold", 1]], made: 1 },
  { id: "cons_jerky", recipe: "recipe_jerky", inputs: [["mat_meat", 2]], made: 3 },
  { id: "cons_marrow_pie", recipe: "recipe_marrow_pie", inputs: [["mat_meat", 1], ["mat_bone", 1], ["mat_wheat", 2]], made: 1 },
];

test("new hunted-meat foods are consumables and recipes use meat at a cook station", () => {
  assert.equal(ITEMS.mat_meat.kind, "mat");
  assert.equal(ITEMS.mat_meat.heal, 0);
  for (const food of FOODS) {
    assert.equal(ITEMS[food.id].kind, "consumable");
    assert.ok(ITEMS[food.id].heal > 0);
    const recipe = RECIPES.find((r) => r.id === food.recipe);
    assert.ok(recipe);
    assert.equal(recipe.station, "cook");
    assert.equal(recipe.level, undefined);
    assert.ok(recipe.inputs.some((input) => input.id === "mat_meat"));
    assert.ok(STATIONS.some((station) => station.kind === recipe.station));
  }
});

test("each hunted-meat recipe crafts at the glade campfire and consumes exact inputs", async () => {
  for (const food of FOODS) {
    const s = await setup("Campcook" + food.id);
    await place(s, "over", camp.x + 1, camp.z);
    for (const [id, n] of food.inputs) await give(s, id, n);
    const before = await items(s);
    const r = await call("vm_craft", { ...s.args, p_recipe: food.recipe, p_station: "cook" });
    assert.equal(r.made, food.id);
    for (const [id, n] of food.inputs) assert.equal(count(r.items, id), count(before, id) - n, id + " consumed");
    assert.equal(count(r.items, food.id), count(before, food.id) + food.made);
  }
});

test("hunted-meat recipes are refused away from a fire whatever station the client names", async () => {
  const s = await setup("Awaycook");
  await place(s, "over", 120, 150);
  for (const food of FOODS) for (const [id, n] of food.inputs) await give(s, id, n);
  const before = await items(s);
  for (const food of FOODS) {
    for (const station of ["cook", "hand"]) {
      await assert.rejects(
        call("vm_craft", { ...s.args, p_recipe: food.recipe, p_station: station }),
        /station/,
      );
      assert.deepEqual(await items(s), before);
    }
  }
});

test("cooking without an ingredient is refused and takes nothing", async () => {
  const s = await setup("Noherbs");
  await place(s, "over", camp.x + 1, camp.z);
  await give(s, "mat_meat", 1);
  const before = await items(s);
  await assert.rejects(call("vm_craft", { ...s.args, p_recipe: "recipe_meat_skewer", p_station: "cook" }), /materials/);
  assert.deepEqual(await items(s), before);
});

test("eating each cooked food heals by its base amount and consumes one", async () => {
  const s = await setup("Eater");
  for (const food of FOODS) await give(s, food.id);
  await db.exec(`update vm_characters set hp = 1, max_hp = 500 where id = '${s.c.id}'`);
  let hp = 1;
  for (const food of FOODS) {
    const before = await items(s);
    const uid = before.find((item) => item.def === food.id).uid;
    const r = await call("vm_use", { ...s.p, p_char: s.c.id, p_uid: uid });
    assert.equal(r.base, ITEMS[food.id].heal);
    assert.equal(r.heal, ITEMS[food.id].heal);
    assert.equal(count(r.items, food.id), count(before, food.id) - 1);
    hp += ITEMS[food.id].heal;
    const afterHp = (await db.pg.query("select hp from vm_characters where id = $1", [s.c.id])).rows[0].hp;
    assert.equal(afterHp, hp);
  }
});
