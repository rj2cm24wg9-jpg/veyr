import type { Transaction } from "@electric-sql/pglite";
import { type BuildAction, type Homestead, PLOT, WORLD_BOUNDS, chestPut, chestTake, pieceKey, piecePoint, pieceTier, placementIssue, price, readHomestead, removalIssue, storageOf, validateTerrainSamples } from "../game/systems/homestead.ts";
import { BASE_STATION_REACH, baseStationForPiece } from "../game/data/base-stations.ts";
import { BASE_RECIPES, PLAY_ITEMS } from "../game/data/items.ts";
import { baseCraftLock, storedCount } from "../game/systems/base-craft.ts";
import type { StackJson } from "./realm.ts";

type Query = Pick<Transaction, "query">;
const field = (char: string) => "homestead." + char;

export async function loadHomestead(db: Query, char: string) {
  const { rows } = await db.query<{ value: unknown }>("select v::jsonb as value from vm_solo_meta where k = $1", [field(char)]);
  return readHomestead(rows[0]?.value);
}

async function writePlot(db: Query, char: string, plot: Homestead) {
  await db.query("insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v", [field(char), JSON.stringify(plot)]);
}

export async function craftAtHomestead(db: Transaction, char: string, world: string, id: string) {
  const recipe = BASE_RECIPES.find((r) => r.id === id);
  if (!recipe) throw new Error("Unknown homestead recipe");
  await db.query("select vm_lock_char($1)", [char]);
  const { rows: [actor] } = await db.query<{ x: number | null; z: number | null; zone: string; level: number }>(
    "select m.x, m.z, m.zone, vm_level_of(c.xp) as level from vm_members m join vm_characters c on c.id = m.character_id where c.id = $1 and m.world_id = $2 and m.left_at is null", [char, world]);
  if (!actor || actor.x === null || actor.z === null) throw new Error("Move to your homestead station.");
  const plot = await loadHomestead(db, char);
  const locked = baseCraftLock(recipe, plot, { ...actor, x: actor.x, z: actor.z }, true);
  if (locked) throw new Error(locked);
  const { rows: [bag] } = await db.query<{ items: StackJson[] }>("select vm_items_json($1) as items", [char]);
  for (const { id, n } of recipe.inputs) {
    const carried = Math.min(n, bag.items.reduce((sum, s) => sum + (s.def === id ? s.count : 0), 0));
    let remaining = n - carried;
    if (storedCount(plot, id) < remaining) throw new Error("Missing materials.");
    if (carried) await db.query("select vm_take_item($1, $2, $3)", [char, id, carried]);
    for (const key of Object.keys(plot.chests).sort()) {
      if (!remaining) break;
      const stock = plot.chests[key];
      const stack = stock.find((s) => s.id === id);
      if (!stack) continue;
      const used = Math.min(stack.n, remaining);
      stack.n -= used;
      remaining -= used;
      if (!stack.n) plot.chests[key] = stock.filter((s) => s !== stack);
    }
  }
  const d = PLAY_ITEMS[recipe.out];
  await db.query(
    "insert into vm_item_defs (id, name, kind, stack, damage, tier, slot, moveset, heal, soulbound, defence, rarity, value, family) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) on conflict (id) do nothing",
    [d.id, d.name, d.kind, d.stack, d.damage, d.tier, d.slot, d.moveset, d.heal, d.soulbound, d.defence, d.rarity, d.value, d.family]);
  const n = recipe.n ?? 1;
  await db.query("select vm_need_room($1, $2, $3)", [char, recipe.out, n]);
  const { rows: [added] } = await db.query<{ n: number }>("select vm_add_item($1, $2, $3) as n", [char, recipe.out, n]);
  if (added.n !== n) throw new Error("Could not add the crafted item.");
  if (d.slot !== "none") await db.query("select vm_equip_def($1, $2)", [char, recipe.out]);
  await writePlot(db, char, plot);
  const { rows: [after] } = await db.query<{ items: StackJson[] }>("select vm_items_json($1) as items", [char]);
  return { plot, items: after.items, made: recipe.out };
}

export async function changeHomestead(db: Transaction, char: string, actor: { x: number; z: number }, action: BuildAction) {
  const plot = await loadHomestead(db, char);
  const { rows } = await db.query<{ items: StackJson[] }>("select vm_items_json($1) as items", [char]);
  const bag = rows[0].items;
  const target = action.type === "place" ? action.piece : plot.pieces.find((p) => pieceKey(p) === action.key);
  if (!target) throw new Error("That piece is no longer there.");
  const key = pieceKey(target);
  const at = piecePoint(target);
  const distance = Math.hypot(actor.x - at.x, actor.z - at.z);
  const inWorld = actor.x >= WORLD_BOUNDS.minX && actor.x <= WORLD_BOUNDS.maxX && actor.z >= WORLD_BOUNDS.minZ && actor.z <= WORLD_BOUNDS.maxZ;
  if (!inWorld || distance > (action.type === "place" || action.type === "remove" ? PLOT.reach : BASE_STATION_REACH))
    throw new Error("Move closer to that piece.");
  const count = (id: string) => bag.reduce((n, s) => n + (s.def === id ? s.count : 0), 0);

  if (action.type === "place") {
    const issue = placementIssue(plot, target, count);
    if (issue) throw new Error(issue);
    // Server-side terrain guard: the client sends the 5 heights it sampled at
    // the footprint (see terrainSamples); the server re-checks the 0.8 m rule
    // on them. It cannot prove the client sampled real terrain, but a place
    // with missing, absurd or self-admitted-uneven samples is refused here
    // instead of trusted. Roofs carry no samples and skip it.
    const terrain = validateTerrainSamples(target.kind, action.terrain);
    if (terrain) throw new Error(terrain);
    for (const { id, n } of price(target.kind)) await db.query("select vm_take_item($1, $2, $3)", [char, id, n]);
    const { kind, i, j, turn } = target;
    const at = piecePoint(target);
    plot.pieces.push({ kind, i, j, turn, x: at.x, z: at.z });
  } else if (action.type === "upgrade") {
    const station = baseStationForPiece(target.kind);
    if (!station) throw new Error("That piece can't be upgraded.");
    if (pieceTier(target) >= 2) throw new Error("This station is already at tier 2.");
    if (station.upgrade.some(([id, n]) => count(id) < n)) throw new Error("Not enough upgrade materials.");
    for (const [id, n] of station.upgrade) await db.query("select vm_take_item($1, $2, $3)", [char, id, n]);
    target.tier = 2;
  } else if (action.type === "remove") {
    const issue = removalIssue(plot, target);
    if (issue) throw new Error(issue);
    for (const { id, n } of price(target.kind, true)) await db.query("select vm_add_item($1, $2, $3)", [char, id, n]);
    plot.pieces = plot.pieces.filter((p) => p !== target);
    delete plot.chests[key];
    if (plot.bed === key) plot.bed = null;
  } else if (action.type === "rest") {
    if (target.kind !== "bed") throw new Error("That is not a bedroll.");
    plot.bed = key;
  } else if (action.type === "deposit" || action.type === "withdraw") {
    // Whole or not at all, inside the caller's transaction: a refusal anywhere rolls back both sides, so an
    // item is never in the bag and the chest at once, nor in neither.
    const slots = storageOf(target.kind);
    if (!slots) throw new Error("That is not a chest.");
    const n = action.n ?? 1;
    if (!Number.isSafeInteger(n) || n < 1) throw new Error("Choose how many to move.");
    const def = PLAY_ITEMS[action.id];
    if (!def) throw new Error("Unknown item.");
    const stock = plot.chests[key] ?? [];
    if (action.type === "deposit") {
      const stack = action.uid ? bag.find((s) => s.uid === action.uid && s.def === action.id) : (bag.find((s) => s.def === action.id && !s.equipped && !s.mod) ?? bag.find((s) => s.def === action.id && !s.equipped) ?? bag.find((s) => s.def === action.id));
      if (!stack) throw new Error("You are not carrying that.");
      if (stack.equipped) throw new Error("Take it off before storing it.");
      if (def.soulbound || def.kind === "key") throw new Error("Key items and heirlooms stay with you.");
      if (stack.count < n) throw new Error(`You carry only ${stack.count}.`);
      const next = chestPut(stock, slots, action.id, stack.mod ?? null, n, def.stack);
      if (!next) throw new Error(`No room in this chest (${stock.length}/${slots} slots).`);
      await db.query("select vm_take_item($1, $2, $3, $4)", [char, action.id, n, stack.uid]);
      plot.chests[key] = next;
    } else {
      const mod = action.mod ?? null;
      const next = chestTake(stock, action.id, mod, n);
      if (!next) throw new Error("That is no longer in the chest.");
      const { rows: [room] } = await db.query<{ n: number; why: string }>("select vm_room_for($1, $2) as n, vm_room_why($1, $2) as why", [char, action.id]);
      if (room.n < n) throw new Error(room.why + ".");
      if (mod) {
        // a modified piece is unstackable: each comes back as its own stack, modifier and all
        for (let i = 0; i < n; i++) {
          const { rows: [added] } = await db.query<{ n: number }>("select vm_add_item($1, $2, 1) as n", [char, action.id]);
          if (added.n !== 1) throw new Error("Your backpack has no room for that.");
          await db.query(
            "update vm_items set mod = $3 where character_id = $1 and uid = (select uid from vm_items where character_id = $1 and def = $2 and mod is null and not equipped order by length(uid) desc, uid desc limit 1)",
            [char, action.id, mod]);
        }
      } else {
        const { rows: [added] } = await db.query<{ n: number }>("select vm_add_item($1, $2, $3) as n", [char, action.id, n]);
        if (added.n !== n) throw new Error("Your backpack has no room for that.");
      }
      if (next.length) plot.chests[key] = next;
      else delete plot.chests[key];
    }
  }
  await writePlot(db, char, plot);
  return { plot, items: (await db.query<{ items: StackJson[] }>("select vm_items_json($1) as items", [char])).rows[0].items };
}

export { homesteadBed } from "../game/systems/homestead.ts";

export async function atHomesteadBench(db: Query, char: string, world: string) {
  const { rows } = await db.query<{ x: number | null; z: number | null; zone: string }>(
    "select x, z, zone from vm_members where character_id = $1 and world_id = $2 and left_at is null", [char, world]);
  const loc = rows[0];
  if (loc?.zone !== "over" || loc.x === null || loc.z === null) return;
  const x = loc.x;
  const z = loc.z;
  const plot = await loadHomestead(db, char);
  return plot.pieces.map((p) => p.kind === "bench" ? piecePoint(p) : null).find((p) => p && Math.hypot(x - p.x, z - p.z) <= 2.8) ?? undefined;
}
