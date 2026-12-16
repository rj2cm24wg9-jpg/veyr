// SURVIVAL-HUNT-01: hunt -> cook -> eat -> craft with hide and bone, all decided by the realm.
//   node --experimental-strip-types --test server/survival-hunt.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { openDb } from "./db.mjs";
import { ITEMS, RECIPES } from "../src/game/data/items.ts";
import { MOB_LOOT, MOB_SPAWNS } from "../src/game/data/world.ts";
import { STATIONS, ZONES } from "../src/game/data/zones.ts";

const db = await openDb();
const call = (fn, args) => db.rpc(fn, args);
const count = (items, def) => items.filter((s) => s.def === def).reduce((a, s) => a + s.count, 0);

async function setup(name) {
  const secret = "hunt-secret-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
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
const bench = STATIONS.find((s) => s.id === "hf_bench");

const GAME = ["wolf", "deer", "hound", "boar", "blackwolf"];

test("game animals carry meat, hide and bone in the shared table and the realm's", async () => {
  const hide = new Set(["mat_leather", "mat_hound_hide"]);
  for (const kind of GAME) {
    const ids = MOB_LOOT[kind].map((l) => l[0]);
    assert.ok(ids.includes("mat_meat"), kind + " drops meat");
    assert.ok(ids.includes("mat_bone"), kind + " drops bone");
    assert.ok(ids.some((i) => hide.has(i)), kind + " drops hide");
    const rows = (await db.pg.query("select item, n, chance::float8 as chance from vm_loot where kind = $1", [kind])).rows;
    assert.equal(rows.length, MOB_LOOT[kind].length, kind + " seed rows");
    for (const [item, n, chance] of MOB_LOOT[kind]) {
      const row = rows.find((r) => r.item === item);
      assert.ok(row && row.n === n && Math.abs(row.chance - chance) < 1e-6, kind + " seed has " + item);
    }
  }
});

test("cooked food restores more than its raw ingredients; raw meat cannot be eaten", async () => {
  assert.equal(ITEMS.mat_meat.kind, "mat");
  assert.ok(!ITEMS.mat_meat.heal);
  assert.ok(ITEMS.cons_roast.heal > 0);
  assert.ok(ITEMS.cons_bone_broth.heal > ITEMS.cons_roast.heal, "broth (meat + bone) beats a plain roast");
  const s = await setup("Rawmeat");
  await give(s, "mat_meat", 1);
  await db.exec(`update vm_characters set hp = 10 where id = '${s.c.id}'`);
  const uid = (await items(s)).find((i) => i.def === "mat_meat").uid;
  const r = await call("vm_use", { ...s.p, p_char: s.c.id, p_uid: uid });
  assert.equal(r.heal, 0, "raw meat restores nothing");
  assert.equal(count(r.items, "mat_meat"), 1, "and is not consumed");
});

test("hunt -> cook at the campfire -> eat -> craft with hide and bone, server-side throughout", async () => {
  const s = await setup("Hunter");
  // hunt: wolves until the realm has rolled meat, hide and bone (its roll, not the client's)
  const wolves = MOB_SPAWNS.filter((m) => m[1] === "wolf" && m[4] === "over");
  let inv = [];
  for (let round = 0; round < 40 && !(count(inv, "mat_meat") >= 2 && count(inv, "mat_bone") >= 5 && count(inv, "mat_leather") >= 2); round++) {
    await db.exec(`update vm_worlds set dead_mobs = '{}'::jsonb where id = '${s.w.id}'`);
    for (const m of wolves) {
      await place(s, "over", m[2], m[3]);
      const r = await call("vm_loot", { ...s.args, p_mob: m[0] });
      for (const d of r.drops) assert.ok(MOB_LOOT.wolf.some((l) => l[0] === d.item && l[1] === d.n), "only the wolf's table drops");
      inv = r.items;
    }
  }
  assert.ok(count(inv, "mat_meat") >= 2 && count(inv, "mat_bone") >= 5 && count(inv, "mat_leather") >= 2, "the hunt fed the pack");
  // a second claim on the same carcass gives nothing
  const dup = await call("vm_loot", { ...s.args, p_mob: wolves.at(-1)[0] });
  assert.equal(dup.dup, true);
  assert.deepEqual(dup.drops, []);

  // cook: refused away from a fire whatever station the client names
  await place(s, "over", 120, 150);
  for (const st of ["cook", "hand", "glade_camp"])
    await assert.rejects(call("vm_craft", { ...s.args, p_recipe: "recipe_roast", p_station: st }), /station/);
  await place(s, "over", camp.x + 1, camp.z);
  const meat = count(inv, "mat_meat");
  let r = await call("vm_craft", { ...s.args, p_recipe: "recipe_roast", p_station: "cook" });
  assert.equal(r.made, "cons_roast");
  assert.equal(count(r.items, "mat_meat"), meat - 1);
  assert.equal(count(r.items, "cons_roast"), 1);
  const bone = count(r.items, "mat_bone");
  r = await call("vm_craft", { ...s.args, p_recipe: "recipe_bone_broth", p_station: "cook" });
  assert.equal(r.made, "cons_bone_broth");
  assert.equal(count(r.items, "mat_bone"), bone - 2);
  assert.equal(count(r.items, "mat_meat"), meat - 2);

  // eat: the realm takes one and heals by its own number
  await db.exec(`update vm_characters set hp = 1, max_hp = 500 where id = '${s.c.id}'`);
  const eat = async (def) => {
    const uid = (await items(s)).find((i) => i.def === def).uid;
    return call("vm_use", { ...s.p, p_char: s.c.id, p_uid: uid });
  };
  const roast = await eat("cons_roast");
  const broth = await eat("cons_bone_broth");
  assert.equal(roast.base, ITEMS.cons_roast.heal);
  assert.equal(broth.base, ITEMS.cons_bone_broth.heal);
  assert.ok(broth.heal > roast.heal);
  assert.equal(count(broth.items, "cons_roast") + count(broth.items, "cons_bone_broth"), 0);
  const hp = (await db.pg.query("select hp from vm_characters where id = $1", [s.c.id])).rows[0].hp;
  assert.equal(hp, 1 + roast.heal + broth.heal);

  // craft with hide and bone: needs the bench, the level and the materials
  const bracers = () => call("vm_craft", { ...s.args, p_recipe: "recipe_hunter_bracers", p_station: "bench" });
  await assert.rejects(bracers(), /station/, "a campfire is not a workbench");
  await place(s, "over", bench.x, bench.z);
  const before = await items(s);
  r = await bracers();
  assert.equal(r.made, "arm_hunter_hands");
  assert.equal(count(r.items, "mat_leather"), count(before, "mat_leather") - 2);
  assert.equal(count(r.items, "mat_bone"), count(before, "mat_bone") - 3);
  assert.equal(count(r.items, "arm_hunter_hands"), 1);
});

test("cooking without the ingredients is refused and takes nothing", async () => {
  const s = await setup("Empty");
  await place(s, "over", camp.x, camp.z);
  await give(s, "mat_bone", 2);
  await assert.rejects(call("vm_craft", { ...s.args, p_recipe: "recipe_bone_broth", p_station: "cook" }), /materials/);
  assert.equal(count(await items(s), "mat_bone"), 2);
  assert.equal(count(await items(s), "cons_bone_broth"), 0);
});

test("every hunt recipe's station exists and its inputs are real items", () => {
  for (const id of ["recipe_roast", "recipe_bone_broth", "recipe_hunter_bracers"]) {
    const r = RECIPES.find((x) => x.id === id);
    assert.ok(r && ITEMS[r.out]);
    for (const i of r.inputs) assert.ok(ITEMS[i.id]);
    assert.ok(STATIONS.some((s) => s.kind === r.station));
  }
});
