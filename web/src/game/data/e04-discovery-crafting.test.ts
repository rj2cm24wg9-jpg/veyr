import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { changeHomestead, craftAtHomestead, loadHomestead } from "../../net/homestead-save.ts";
import { storedCount } from "../systems/base-craft.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { BASE_RECIPES, ITEMS, PLAY_ITEMS, RECIPES } from "./items.ts";
import { BASE_STATIONS } from "./base-stations.ts";
import { STATIONS, ZONES } from "./zones.ts";
import { QUESTS } from "./quests.ts";
import { LEVEL_CAP } from "./progression.ts";
import { CACHES, MOB_LOOT, NODE_DEFS } from "./world.ts";
import { BOSSES } from "./bosses.ts";
import { SHOPS } from "./shops.ts";
import { ORES, SEAMS, VEINS, seamDrops } from "./mining.ts";
import { freshCodex } from "./codex.ts";
import { BUILD, pieceKinds, pieceKey, snapPiece } from "../systems/homestead.ts";
import { learn, known, pieceKey as bookKey } from "../systems/recipe-book.ts";
import { addItem, consume, countOf, recipeLevel, tryCraft, type Stack } from "../rules.ts";

const recipes = [...RECIPES, ...BASE_RECIPES];
const entry = (r: typeof recipes[number]) => ({ key: r.id, needs: r.inputs.map(i => i.id) });
const pieces = pieceKinds().map(k => ({ key: bookKey(k), needs: BUILD[k].cost.map(([id]) => id) }));
const entries = [...recipes.map(entry), ...pieces];

test("E04 | starter discovers and consumes a Stone Pick to upgrade, then refines reachable iron", () => {
  const book = freshCodex();
  let bag: Stack[] = [];
  const give = (id: string, n: number) => { bag = addItem(bag, id, n, randomUUID); };
  const scan = () => learn(book, entries, id => countOf(bag, id) > 0);
  function craft(id: string, level: number) {
    const recipe = RECIPES.find(r => r.id === id)!;
    scan();
    assert.ok(known(book, entry(recipe)), id);
    assert.ok(recipe.station === "hand" || STATIONS.some(s => s.kind === recipe.station));
    const result = tryCraft(bag, id, recipe.station, randomUUID, level);
    assert.ok(result.ok, id + " " + result.reason);
    bag = result.items;
    assert.equal(countOf(bag, recipe.out), 1);
  }
  for (const node of NODE_DEFS.filter(n => n.zone === "over" && !n.tier && !n.seal)) give(node.item, node.max);
  craft("recipe_stone_knife", 1);
  craft("recipe_stone_pick", 1);
  const copper = SEAMS.filter(s => s.zone === "over" && s.ore === "copper").slice(0, 2);
  assert.equal(copper.length, 2);
  for (const s of copper) for (const [id, n] of seamDrops(s.ore, ITEMS.wpn_stone_pick.tier)) give(id, n);
  craft("recipe_copper_pick", 2);
  assert.equal(countOf(bag, "wpn_stone_pick"), 0);
  assert.equal(countOf(bag, "mat_copper"), 2);
  // Reserve the optional hand-in separately from both forge orders.
  const mara = QUESTS.find(q => q.id === "q_mara")!.steps[0];
  assert.equal(mara.item, "mat_copper");
  assert.equal(mara.n, 4);
  const rest = SEAMS.filter(s => s.zone === "over" && s.ore === "copper").slice(2);
  for (const s of rest) for (const [id, n] of seamDrops(s.ore, ITEMS.wpn_copper_pick.tier)) give(id, n);
  const paid = consume(bag, "mat_copper", mara.n!);
  assert.ok(paid);
  bag = paid;
  craft("recipe_copper_sword", 3);
  assert.equal(countOf(bag, "mat_copper"), 2);
  // E03 bridge for solo only. Ordinary iron seams require a T4 pick.
  const cellar = VEINS.find(v => v.id === "v_king_cellar")!;
  assert.ok(cellar.tier <= ITEMS.wpn_copper_pick.tier);
  for (const [id, n] of cellar.loot) give(id, n);
  craft("recipe_iron_pick", 5);
  craft("recipe_steel", 6);
  assert.equal(countOf(bag, "mat_iron"), 0);
  assert.equal(countOf(bag, "mat_coal"), 4);
  assert.ok(known(JSON.parse(JSON.stringify(book)), entry(RECIPES.find(r => r.id === "recipe_copper_pick")!)));
});

test("E04 | every town recipe debits one declared batch and rolls back each missing input", () => {
  const mismatches: string[] = [];
  for (const r of RECIPES) {
    const bag = r.inputs.flatMap(i => Array.from({ length: i.n }, () =>
      ({ uid: randomUUID(), def: i.id, count: 1, equipped: false })));
    const before = structuredClone(bag);
    const run = (items: Stack[]) => tryCraft(items, r.id, r.station, randomUUID, recipeLevel(r));
    for (const i of r.inputs) {
      const short = bag.filter(s => s !== bag.find(x => x.def === i.id));
      const snapshot = structuredClone(short);
      const refused = run(short);
      assert.equal(refused.reason, "materials", r.id);
      assert.equal(refused.ok, false);
      assert.deepEqual(refused.items, snapshot);
      assert.deepEqual(short, snapshot);
    }
    const result = run(bag);
    assert.ok(result.ok, r.id);
    assert.deepEqual(bag, before);
    assert.ok(result.items.every(s => s.def === r.out && s.count > 0), r.id);
    const actual = countOf(result.items, r.out);
    if (actual !== (r.n ?? 1)) mismatches.push(r.id + "=" + actual + "/" + r.n);
  }
  // Characterize the discrepancy on the pinned base. Remove this exception with the production fix.
  assert.deepEqual(mismatches, ["recipe_jerky=1/3"]);
});

test("E04 | main helper spends inputs on an already-owned unique without increasing output", () => {
  const affected = [];
  for (const r of RECIPES.filter(r => ITEMS[r.out].soulbound)) {
    let bag = addItem([], r.out, 1, randomUUID);
    for (const i of r.inputs) bag = addItem(bag, i.id, i.n, randomUUID);
    const result = tryCraft(bag, r.id, r.station, randomUUID);
    if (result.ok && result.reason === "owned" && countOf(result.items, r.out) === 1 &&
        r.inputs.every(i => countOf(result.items, i.id) === 0)) affected.push(r.id);
  }
  assert.deepEqual(affected.sort(), ["recipe_crownbreaker_axe", "recipe_fangbreaker", "recipe_heartwood_axe"]);
});

for (const solo of [false, true]) test("E04 | discovery and station graph reaches " + (solo ? "town, home and building" : "town without home crafting"), () => {
  const available = solo ? recipes : RECIPES;
  const visible = solo ? entries : RECIPES.map(entry);
  assert.equal(new Set(entries.map(e => e.key)).size, entries.length);
  for (const r of recipes) {
    assert.ok(PLAY_ITEMS[r.out] && recipeLevel(r) <= LEVEL_CAP, r.id);
    assert.equal(new Set(entry(r).needs).size, r.inputs.length, r.id);
    for (const i of r.inputs) assert.ok(PLAY_ITEMS[i.id] && Number.isSafeInteger(i.n) && i.n > 0, r.id);
    if (!("stationTier" in r)) assert.ok(r.station === "hand" || STATIONS.some(s => s.kind === r.station), r.id);
  }
  // Optimistic source availability, never seed from catalogue membership alone.
  const have = new Set<string>();
  for (const list of Object.values(MOB_LOOT)) for (const [id, n, chance] of list) if (n > 0 && chance > 0) have.add(id);
  for (const boss of Object.values(BOSSES)) for (const [id, n] of boss.rewards) if (n > 0) have.add(id);
  for (const shop of SHOPS) for (const [id] of shop.stock) have.add(id);
  for (const cache of Object.values(CACHES)) for (const [id, n] of cache) if (n > 0) have.add(id);
  const book = freshCodex();
  const made = new Set<string>();
  let previous = -1;
  while (previous !== have.size) {
    previous = have.size;
    const tier = Math.max(0, ...Object.values(ITEMS).filter(d => have.has(d.id) && d.moveset.includes("pick")).map(d => d.tier));
    const axe = Math.max(0, ...Object.values(ITEMS).filter(d => have.has(d.id) && d.family === "axe").map(d => d.tier));
    for (const n of NODE_DEFS) if (n.tier <= (n.kind === "wood" ? axe : tier)) have.add(n.item);
    for (const s of SEAMS) if (ORES[s.ore].tier <= tier) have.add(ORES[s.ore].item);
    learn(book, visible, id => have.has(id));
    for (const r of available) {
      if (!known(book, entry(r))) continue;
      if ("stationTier" in r) {
        const station = BASE_STATIONS[r.station];
        if (!book.rc?.includes(bookKey(station.kind))) continue;
        if (r.stationTier === 2 && !station.upgrade.every(([id]) => have.has(id))) continue;
      }
      made.add(r.id);
      have.add(r.out);
    }
  }
  assert.deepEqual(available.filter(r => !made.has(r.id)).map(r => r.id), []);
  assert.deepEqual(visible.filter(e => !known(book, e)), []);
});

test("E04 | discovery requires simultaneous possession of types, then survives spending", () => {
  const book = freshCodex();
  const pick = entry(RECIPES.find(r => r.id === "recipe_stone_pick")!);
  for (const held of pick.needs) assert.deepEqual(learn(book, [pick], id => id === held), []);
  assert.equal(known(book, pick), false);
  const singles = pick.needs.map(def => ({ uid: randomUUID(), def, count: 1, equipped: false }));
  assert.deepEqual(learn(book, [pick], id => countOf(singles, id) > 0), [pick.key]);
  assert.equal(tryCraft(singles, pick.key, "bench", randomUUID).reason, "materials");
  assert.deepEqual(learn(book, [pick], () => false), []);
  assert.ok(known(book, pick));
});

test("E04 | local SQL craft batches, solo chest debits and building from refined stone", async t => {
  const pg = new PGlite();
  t.after(() => pg.close());
  for (const file of ["schema.sql", "seed.sql"]) {
    await pg.exec(readFileSync(new URL("../../../server/" + file, import.meta.url), "utf8"));
  }
  await pg.exec("create table vm_solo_meta(k text primary key, v text not null)");
  const secret = randomUUID();
  const { rows: [ids] } = await pg.query<{ p: string; c: string; w: string }>(`
    with identity as (select vm_register($1) p)
    select p, vm_create_character(p,$1,'Ash','{}')->>'id' c, vm_create_world(p,$1,'Vale')->>'id' w from identity`, [secret]);
  const { p, c, w } = ids;
  const args = [p, secret, w, c];
  await pg.query("select vm_enter($1,$2,$3,$4)", args);
  await pg.query("update vm_characters set xp=10000000 where id=$1", [c]);
  const give = async (id: string, n: number) => {
    const { rows } = await pg.query<{ added: number }>("select vm_add_item($1,$2,$3) added", [c, id, n]);
    assert.equal(rows[0].added, n, id);
  };
  const count = async (id: string) =>
    (await pg.query<{ n: number }>("select vm_count($1,$2) n", [c, id])).rows[0].n;
  const clear = () => pg.query("delete from vm_items where character_id=$1", [c]);
  const move = (x: number, z: number, zone = "over") =>
    pg.query("update vm_members set x=$2,z=$3,zone=$4 where character_id=$1", [c, x, z, zone]);

  for (const r of RECIPES) {
    await clear();
    const s = STATIONS.find(st => st.kind === r.station);
    if (s) await move(ZONES[s.zone].ox + s.x, s.z, s.zone);
    const extra = (id: string) => Number(ITEMS[id].kind === "mat" && !ITEMS[id].soulbound);
    for (const i of r.inputs) await give(i.id, i.n + extra(i.id));
    const craft = () => pg.query("select vm_craft($1,$2,$3,$4,$5,$6)", [...args, r.id, r.station]);
    await craft();
    assert.equal(await count(r.out), r.n ?? 1, r.id);
    for (const i of r.inputs) assert.equal(await count(i.id), extra(i.id), r.id);
    if (ITEMS[r.out].soulbound) {
      for (const i of r.inputs) await give(i.id, i.n);
      await assert.rejects(craft(), /already have one/);
      for (const i of r.inputs) assert.equal(await count(i.id), i.n + extra(i.id), r.id);
    }
  }

  const chest = snapPiece("chest", 12, -54, 0);
  const home = (id: string) => pg.transaction(tx => craftAtHomestead(tx, c, w, id));
  for (const r of BASE_RECIPES) {
    await clear();
    const station = { ...snapPiece(BASE_STATIONS[r.station].kind, 6, -54, 0), tier: r.stationTier };
    await move(station.x!, station.z!);
    const stock = [];
    for (const i of r.inputs) {
      const carried = ITEMS[i.id] && i.n > 1 ? 1 : 0;
      if (carried) await give(i.id, carried);
      stock.push({ id: i.id, n: i.n - carried + 1 });
    }
    const plot = { pieces: [station, chest], chests: { [pieceKey(chest)]: stock }, bed: null };
    await pg.query("insert into vm_solo_meta values($1,$2) on conflict(k) do update set v=excluded.v",
      ["homestead." + c, JSON.stringify(plot)]);
    await home(r.id);
    const saved = await loadHomestead(pg, c);
    for (const i of r.inputs) {
      assert.equal(await count(i.id), 0, r.id);
      assert.equal(storedCount(saved, i.id), 1, r.id);
    }
    assert.equal(await count(r.out), r.n ?? 1, r.id);
  }

  // Reuse two real stone seam bundles. No coal on the first attempt.
  await clear();
  await pg.exec("delete from vm_solo_meta");
  const furnace = snapPiece("base_furnace", 6, -54, 0);
  const at = { x: furnace.x!, z: furnace.z! };
  await move(at.x, at.z);
  const place = (piece: typeof furnace) => pg.transaction(tx =>
    changeHomestead(tx, c, at, { type: "place", piece, terrain: [0, 0, 0, 0, 0] }));
  for (const [id, n] of BUILD.base_furnace.cost) await give(id, n);
  await place(furnace);
  assert.equal(await count("mat_stone"), 0);
  for (let i = 0; i < 2; i++) for (const [id, n] of seamDrops("stone", 2)) await give(id, n);
  await assert.rejects(home("recipe_home_brick"), /Missing materials/);
  assert.equal(await count("mat_stone"), 6);
  assert.equal(await count("mat_brick"), 0);
  await give("mat_coal", 2);
  await home("recipe_home_brick");
  await home("recipe_home_brick");
  assert.equal(await count("mat_stone"), 0);
  assert.equal(await count("mat_coal"), 0);
  assert.equal(await count("mat_brick"), 8);
  await place(snapPiece("stone_wall", 10, -54, 0));
  assert.equal(await count("mat_brick"), 2);
  assert.ok((await loadHomestead(pg, c)).pieces.some(p => p.kind === "stone_wall"));
});
