// SURVIVAL-TREES-03: axe-tier trees, timber recipes, and the GP-timber rollout.
//   node --experimental-strip-types --test server/timber.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { test } from "node:test";
import { API, openDb } from "./db.mjs";
import { ITEMS, RECIPES } from "../src/game/data/items.ts";
import { NODE_DEFS, nodeTool } from "../src/game/data/world.ts";
import { STATIONS, ZONES } from "../src/game/data/zones.ts";

const db = await openDb();
const call = (fn, args) => db.rpc(fn, args);
const count = (items, def) => items.filter((s) => s.def === def).reduce((a, s) => a + s.count, 0);

async function setup(name) {
  const secret = "timber-secret-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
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
const axeTier = async (s) => (await db.pg.query("select vm_axe_tier($1::uuid) as tier", [s.c.id])).rows[0].tier;
const pickTier = async (s) => (await db.pg.query("select vm_pick_tier($1::uuid) as tier", [s.c.id])).rows[0].tier;

const CRAFTS = [
  { id: "recipe_stone_hatchet", out: "wpn_stone_hatchet", station: "bench", stationId: "hf_bench", inputs: [["mat_flint", 2], ["mat_wood", 2], ["mat_fibre", 1]] },
  { id: "recipe_oak_shield", out: "arm_oak_shield", station: "bench", stationId: "hf_bench", inputs: [["mat_oak", 3], ["mat_leather", 1]] },
  { id: "recipe_ironwood_spear", out: "wpn_ironwood_spear", station: "blacksmith", stationId: "hv_smith", inputs: [["mat_ironwood", 3], ["mat_iron", 2]] },
];

test("seeded node tools distinguish wood axes from non-wood picks", async () => {
  assert.equal(API.has("vm_axe_tier"), false, "axe tier remains an internal function");
  const rows = (await db.pg.query("select id, tier, tool from vm_nodes")).rows;
  for (const n of NODE_DEFS) {
    const row = rows.find((r) => r.id === n.id);
    assert.ok(row, n.id + " is seeded");
    assert.equal(row.tool, nodeTool(n) === "axe" ? "axe" : null, n.id);
    if (n.kind === "wood" && n.tier >= 2) assert.equal(row.tool, "axe", n.id);
    if (n.kind !== "wood") assert.equal(row.tool, null, n.id);
  }
});

test("oak requires an axe, not bare hands or an iron pick", async () => {
  const s = await setup("Oak gatherer");
  await place(s, "over", -30, 70);
  assert.equal(await axeTier(s), 0);
  await assert.rejects(call("vm_gather", { ...s.args, p_node: "oak_0" }), /tier/);
  await give(s, "wpn_iron_pick");
  assert.equal(await axeTier(s), 0);
  await assert.rejects(call("vm_gather", { ...s.args, p_node: "oak_0" }), /tier/);
  await give(s, "wpn_stone_hatchet");
  const r = await call("vm_gather", { ...s.args, p_node: "oak_0" });
  assert.equal(r.item, "mat_oak");
  assert.equal(r.node.left, NODE_DEFS.find((n) => n.id === "oak_0").max - 1);
});

test("ironwood requires an iron axe or better", async () => {
  const s = await setup("Ironwood gatherer");
  await place(s, "hunt", -45, -60);
  await give(s, "wpn_stone_hatchet");
  await assert.rejects(call("vm_gather", { ...s.args, p_node: "ironwood_h0" }), /tier/);
  await give(s, "wpn_iron_axe");
  const r = await call("vm_gather", { ...s.args, p_node: "ironwood_h0" });
  assert.equal(r.item, "mat_ironwood");
});

test("timber gathering still checks reach before tool tier", async () => {
  const s = await setup("Far gatherer");
  await place(s, "over", 120, 150);
  await assert.rejects(call("vm_gather", { ...s.args, p_node: "oak_0" }), /Too far/);
});

test("tier-zero wood stays bare-handed and a hatchet does not mine copper", async () => {
  const wood = await setup("Wood gatherer");
  await place(wood, "over", 0, 0);
  assert.equal(await axeTier(wood), 0);
  const chopped = await call("vm_gather", { ...wood.args, p_node: "wood_0" });
  assert.equal(chopped.item, "mat_wood");

  const copper = await setup("Hatchet miner");
  await place(copper, "over", 0, 0);
  await give(copper, "wpn_stone_hatchet");
  assert.equal(await pickTier(copper), 0);
  await assert.rejects(call("vm_gather", { ...copper.args, p_node: "copper_0" }), /tier/);
});

test("hatchet, shield, and spear recipes consume exact inputs at their stations only", async () => {
  for (const craft of CRAFTS) {
    const station = STATIONS.find((s) => s.id === craft.stationId);
    const s = await setup(craft.id);
    await place(s, station.zone, station.x, station.z);
    for (const [id, n] of craft.inputs) await give(s, id, n);
    const before = await items(s);
    const made = await call("vm_craft", { ...s.args, p_recipe: craft.id, p_station: craft.station });
    assert.equal(made.made, craft.out);
    for (const [id, n] of craft.inputs) assert.equal(count(made.items, id), count(before, id) - n, id);
    assert.equal(count(made.items, craft.out), count(before, craft.out) + 1, craft.out);

    for (const [id, n] of craft.inputs) await give(s, id, n);
    await place(s, "over", 120, 150);
    const away = await items(s);
    await assert.rejects(call("vm_craft", { ...s.args, p_recipe: craft.id, p_station: craft.station }), /station/);
    assert.deepEqual(await items(s), away);
  }
});

test("timber recipes have their specified stations, inputs, and no level requirement", () => {
  for (const craft of CRAFTS) {
    const recipe = RECIPES.find((r) => r.id === craft.id);
    assert.ok(recipe && ITEMS[recipe.out]);
    assert.equal(recipe.station, craft.station);
    assert.equal(recipe.level, undefined);
    assert.deepEqual(recipe.inputs.map(({ id, n }) => [id, n]), craft.inputs);
    assert.ok(STATIONS.some((s) => s.kind === recipe.station));
  }
});

test("GP-timber matches schema.sql, is idempotent, and preserves the oak axe gate", async () => {
  const migration = readFileSync(new URL("./migrations/GP-timber.sql", import.meta.url), "utf8");
  // BAG-20 added one line to vm_gather (a full backpack is refused before the node is spent); GP-bag_slots.sql carries it,
  // checked against schema.sql in bag-slots.test.mjs. Compared without that line, the rest must still match.
  const BAG_LINE = "  perform vm_need_room(p_char, v_n.item, 1);\n";
  const today = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  assert.equal(today.split(BAG_LINE).length, 2);
  const schema = today.replace(BAG_LINE, "");
  const seed = readFileSync(new URL("./seed.sql", import.meta.url), "utf8");
  const functions = migration.match(/create or replace function [\s\S]*?\$\$;/g) ?? [];
  assert.equal(functions.length, 2);
  for (const fn of functions) assert.ok(schema.includes(fn), fn.slice(0, 70));
  const axeFn = functions.find((fn) => fn.startsWith("create or replace function vm_axe_tier"));
  const gatherFn = functions.find((fn) => fn.startsWith("create or replace function vm_gather"));
  const oldGather = gatherFn.replace(
    "if v_n.tier >= 2 and (case when v_n.tool = 'axe' then vm_axe_tier(p_char) else vm_pick_tier(p_char) end) < v_n.tier then raise exception 'tier'; end if;",
    "if v_n.tier >= 2 and vm_pick_tier(p_char) < v_n.tier then raise exception 'tier'; end if;",
  );
  const legacySchema = schema
    .replace("alter table vm_nodes add column if not exists tool text;\n", "")
    .replace(axeFn, "")
    .replace(gatherFn, () => oldGather);
  assert.ok(!legacySchema.includes("alter table vm_nodes add column if not exists tool text;"));
  assert.ok(!legacySchema.includes("v_n.tool"));

  const pg = new PGlite();
  try {
    await pg.exec(legacySchema);
    await assert.rejects(pg.query("select vm_axe_tier('00000000-0000-0000-0000-000000000000'::uuid)"), /does not exist/);
    await pg.exec(migration);
    await pg.exec(migration);
    await pg.exec(seed);

    const rpc = async (fn, args = {}) => {
      const names = Object.keys(args);
      const sql = `select ${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
      const res = await pg.query(sql, names.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k])));
      return res.rows[0]?.r ?? null;
    };
    const secret = "timber-migration-secret-" + Math.random().toString(36).slice(2);
    const p = { p_player: await rpc("vm_register", { p_secret: secret }), p_secret: secret };
    const c = await rpc("vm_create_character", { ...p, p_name: "Migrated oak", p_look: {} });
    const w = await rpc("vm_create_world", { ...p, p_name: "Migrated timber" });
    await rpc("vm_enter", { ...p, p_world: w.id, p_char: c.id });
    await pg.query(
      "update vm_members set zone = 'over', x = $3, z = 70, pos_at = now(), last_seen = now() where character_id = $1 and world_id = $2",
      [c.id, w.id, ZONES.over.ox - 30],
    );
    const gather = () => rpc("vm_gather", { ...p, p_world: w.id, p_char: c.id, p_node: "oak_0" });
    await assert.rejects(gather(), /tier/);
    await pg.query("select vm_add_item($1::uuid, 'wpn_iron_pick', 1)", [c.id]);
    await assert.rejects(gather(), /tier/);
    await pg.query("select vm_add_item($1::uuid, 'wpn_stone_hatchet', 1)", [c.id]);
    assert.equal((await gather()).item, "mat_oak");
  } finally {
    await pg.close();
  }
});
