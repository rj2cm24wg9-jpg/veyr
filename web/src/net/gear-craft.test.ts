// The whole loop for the early tiers: craft it against the real schema and seed, find it equipped, and see its own look.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { craftAtHomestead, loadHomestead } from "./homestead-save.ts";
import { BASE_STATIONS } from "../game/data/base-stations.ts";
import { BASE_RECIPES, DESCRIPTIONS, PLAY_ITEMS, RECIPES } from "../game/data/items.ts";
import { piecePoint, type Piece } from "../game/systems/homestead.ts";
import { armourCode, armourFromCode, armourLook } from "../game/play/gear.ts";

const pg = new PGlite();
for (const f of ["schema.sql", "seed.sql"]) await pg.exec(readFileSync(new URL("../../server/" + f, import.meta.url), "utf8"));
await pg.exec("create table if not exists vm_solo_meta (k text primary key, v text not null)");

async function call(fn: string, args: Record<string, unknown>): Promise<any> {
  const names = Object.keys(args);
  const params = names.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]));
  return (await pg.query<{ r: unknown }>(`select ${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`, params)).rows[0]?.r ?? null;
}

const secret = "gear-craft-test-secret-0123456789";
const p = { p_player: await call("vm_register", { p_secret: secret }), p_secret: secret };
const char = (await call("vm_create_character", { ...p, p_name: "Smith", p_look: {} })).id as string;
const world = (await call("vm_create_world", { ...p, p_name: "Smithy" })).id as string;
await call("vm_enter", { ...p, p_world: world, p_char: char });
await pg.query("update vm_characters set xp = 10000000 where id = $1", [char]);

const standAt = (x: number, z: number) => pg.query("update vm_members set zone = 'over', x = $2, z = $3 where character_id = $1", [char, x, z]);
const give = async (inputs: { id: string; n: number }[]) => { for (const i of inputs) await pg.query("select vm_add_item($1::uuid, $2, $3)", [char, i.id, i.n]); };
const equipped = async () => (await pg.query<{ def: string }>("select def from vm_items where character_id = $1 and equipped", [char])).rows.map((r) => r.def);
const worn = async () => (await equipped()).map((id) => PLAY_ITEMS[id]);

test("each early set piece and the circlet can be crafted at a homestead, is equipped, and shows its own look", async () => {
  for (const [out, style] of [
    ["arm_home_bronze_chest", "bronze"], ["arm_home_silver_chest", "silver"], ["arm_home_gold_chest", "gold"], ["arm_home_gold_circlet", "circlet"], ["arm_home_hardened_vest", "hardened"],
  ] as const) {
    const recipe = BASE_RECIPES.find((r) => r.out === out)!;
    // world coordinates on the piece, as a current save writes them
    const cell: Piece = { kind: BASE_STATIONS[recipe.station].kind, i: 0, j: 0, turn: 0, tier: recipe.stationTier };
    const piece: Piece = { ...cell, ...piecePoint(cell) };
    await pg.query("insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v", ["homestead." + char, JSON.stringify({ pieces: [piece], chests: {}, bed: null })]);
    assert.equal((await loadHomestead(pg, char)).pieces.length, 1);
    const at = piecePoint(piece);
    await standAt(at.x, at.z);
    await give(recipe.inputs);
    await pg.transaction((t: Transaction) => craftAtHomestead(t, char, world, recipe.id));
    assert.ok((await equipped()).includes(out), `${out} is equipped`);
    const look = armourLook(await worn());
    assert.equal(look[PLAY_ITEMS[out].slot as "chest"], style, out);
    assert.deepEqual(armourFromCode(armourCode(look)), look, "other players are told the same");
  }
  assert.deepEqual(armourLook(await worn()), { head: "circlet", chest: "hardened" });
});

test("the Amethyst Staff can be crafted at an enchanter and is equipped", async () => {
  const recipe = RECIPES.find((r) => r.out === "wpn_amethyst_staff")!;
  const { rows: [at] } = await pg.query<{ x: number; z: number; zone: string }>("select x, z, zone from vm_stations where kind = 'enchanter' limit 1");
  await pg.query("update vm_members set zone = $2, x = $3, z = $4 where character_id = $1", [char, at.zone, at.x, at.z]);
  await give(recipe.inputs);
  await call("vm_craft", { ...p, p_world: world, p_char: char, p_recipe: recipe.id, p_station: "enchanter" });
  assert.ok((await equipped()).includes("wpn_amethyst_staff"));
});

test("each oak shield can be crafted at its bench and is equipped", async () => {
  const bench = RECIPES.find((r) => r.out === "arm_oak_shield")!;
  const { rows: [at] } = await pg.query<{ x: number; z: number; zone: string }>("select x, z, zone from vm_stations where kind = 'bench' limit 1");
  await pg.query("update vm_members set zone = $2, x = $3, z = $4 where character_id = $1", [char, at.zone, at.x, at.z]);
  await give(bench.inputs);
  await call("vm_craft", { ...p, p_world: world, p_char: char, p_recipe: bench.id, p_station: "bench" });
  assert.ok((await equipped()).includes("arm_oak_shield"));

  const home = BASE_RECIPES.find((r) => r.out === "arm_home_buckler")!;
  const cell: Piece = { kind: BASE_STATIONS[home.station].kind, i: 0, j: 0, turn: 0, tier: home.stationTier };
  const piece: Piece = { ...cell, ...piecePoint(cell) };
  await pg.query("insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v", ["homestead." + char, JSON.stringify({ pieces: [piece], chests: {}, bed: null })]);
  await standAt(piecePoint(piece).x, piecePoint(piece).z);
  await give(home.inputs);
  await pg.transaction((t: Transaction) => craftAtHomestead(t, char, world, home.id));
  assert.ok((await equipped()).includes("arm_home_buckler"));
});

test("a helm crafted at the home anvil is equipped on the head", async () => {
  const home = BASE_RECIPES.find((r) => r.out === "arm_home_bronze_head")!;
  const cell: Piece = { kind: BASE_STATIONS[home.station].kind, i: 0, j: 0, turn: 0, tier: home.stationTier };
  const piece: Piece = { ...cell, ...piecePoint(cell) };
  await pg.query("insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v", ["homestead." + char, JSON.stringify({ pieces: [piece], chests: {}, bed: null })]);
  await standAt(piecePoint(piece).x, piecePoint(piece).z);
  await give(home.inputs);
  await pg.transaction((t: Transaction) => craftAtHomestead(t, char, world, home.id));
  assert.ok((await equipped()).includes("arm_home_bronze_head"));
});

test("boots and gloves can be crafted, worn, taken off and put back on, and stay on", async () => {
  const feet = "arm_leather_feet", hands = "arm_leather_hands";
  for (const def of [hands, feet]) {
    const bench = RECIPES.find((r) => r.out === def)!;
    const { rows: [at] } = await pg.query<{ x: number; z: number; zone: string }>("select x, z, zone from vm_stations where kind = 'bench' limit 1");
    await pg.query("update vm_members set zone = $2, x = $3, z = $4 where character_id = $1", [char, at.zone, at.x, at.z]);
    await give(bench.inputs);
    await call("vm_craft", { ...p, p_world: world, p_char: char, p_recipe: bench.id, p_station: "bench" });
  }
  const on = await equipped();
  assert.ok(on.includes(hands) && on.includes(feet), on.join());
  // there is no "take off": a slot is swapped. Swap to the bracers and back with the player's own equip call
  const uid = async (def: string) => (await pg.query<{ uid: string }>("select uid from vm_items where character_id = $1 and def = $2 limit 1", [char, def])).rows[0].uid;
  await give([{ id: "arm_hunter_hands", n: 1 }]);
  await call("vm_equip", { ...p, p_char: char, p_uid: await uid("arm_hunter_hands") });
  assert.equal(armourLook(await worn()).hands, "studded");
  await call("vm_equip", { ...p, p_char: char, p_uid: await uid(hands) });
  const after = armourLook(await worn());
  assert.equal(after.hands, "leather");
  assert.equal(after.feet, "leather");
});

test("an amethyst ring crafted at the jeweller's bench is worn and seen", async () => {
  const home = BASE_RECIPES.find((r) => r.out === "trk_home_amethyst_ring")!;
  const cell: Piece = { kind: BASE_STATIONS[home.station].kind, i: 0, j: 0, turn: 0, tier: home.stationTier };
  const piece: Piece = { ...cell, ...piecePoint(cell) };
  await pg.query("insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v", ["homestead." + char, JSON.stringify({ pieces: [piece], chests: {}, bed: null })]);
  await standAt(piecePoint(piece).x, piecePoint(piece).z);
  await give(home.inputs);
  await pg.transaction((t: Transaction) => craftAtHomestead(t, char, world, home.id));
  const uid = (await pg.query<{ uid: string }>("select uid from vm_items where character_id = $1 and def = $2 limit 1", [char, home.out])).rows[0].uid;
  await call("vm_equip", { ...p, p_char: char, p_uid: uid });
  assert.equal(armourLook(await worn()).trinket, "ring");
});

test("iron mined at the seams becomes the worn iron cuirass, with its stats, and is still worn after a reload", async () => {
  const miner = (await call("vm_create_character", { ...p, p_name: "Delver", p_look: {} })).id as string;
  const at = { p_world: world, p_char: miner };
  await call("vm_enter", { ...p, ...at });
  await pg.query("update vm_characters set xp = 10000000 where id = $1", [miner]);
  await pg.query("select vm_add_item($1::uuid, 'wpn_iron_pick', 1)", [miner]);
  await pg.query("select vm_equip_def($1::uuid, 'wpn_iron_pick')", [miner]);
  const stand = (x: number, z: number, zone: string) => pg.query("update vm_members set zone = $2, x = $3, z = $4, pos_at = now() where character_id = $1", [miner, zone, x, z]);
  const count = async (def: string) => Number((await pg.query<{ n: number }>("select vm_count($1::uuid, $2) as n", [miner, def])).rows[0].n);

  const { rows: seams } = await pg.query<{ id: string; x: number; z: number; zone: string; hits: number }>("select id, x, z, zone, hits from vm_mine_defs where id in ('seam_kingdom_iron_0', 'seam_kingdom_iron_1') order by id");
  for (const seam of seams) {
    for (let i = 0; i < seam.hits; i++) {
      await stand(seam.x, seam.z, seam.zone);
      await pg.query("update vm_characters set flags = flags - 'mine_at' where id = $1", [miner]); // the swing cooldown
      await call("vm_mine", { ...p, ...at, p_node: seam.id, p_strike: crypto.randomUUID() });
    }
  }
  assert.equal(await count("mat_iron"), 6, "two seams yield six iron");

  const recipe = RECIPES.find((r) => r.id === "recipe_iron_chest")!;
  assert.deepEqual([recipe.out, recipe.station], ["arm_iron_chest", "armourer"], "saved ids are unchanged");
  await pg.query("select vm_add_item($1::uuid, 'mat_leather', 2)", [miner]);
  const { rows: [anvil] } = await pg.query<{ x: number; z: number; zone: string }>("select x, z, zone from vm_stations where kind = 'armourer' limit 1");
  await stand(anvil.x, anvil.z, anvil.zone);
  await call("vm_craft", { ...p, ...at, p_recipe: recipe.id, p_station: "armourer" });
  assert.deepEqual([await count("mat_iron"), await count("mat_leather")], [1, 0], "the materials are spent");

  const item = PLAY_ITEMS.arm_iron_chest;
  const { rows: [def] } = await pg.query<{ defence: number; slot: string }>("select defence, slot from vm_item_defs where id = 'arm_iron_chest'");
  assert.deepEqual(def, { defence: item.defence, slot: item.slot });
  assert.equal(DESCRIPTIONS.arm_iron_chest, "Chest armour, +9 defence.");

  // a reload reads the character again: still worn, and others are still told to draw it
  await call("vm_enter", { ...p, ...at });
  const saved = (await call("vm_character", { ...p, p_char: miner })) as { items: { def: string; equipped: boolean }[] };
  const look = armourLook(saved.items.filter((i) => i.equipped).map((i) => PLAY_ITEMS[i.def]));
  assert.equal(look.chest, "iron");
  assert.equal(armourFromCode(armourCode(look)).chest, "iron");
});
