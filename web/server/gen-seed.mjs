// Writes server/seed.sql from the game's shared data tables (src/game/data/*.ts, plus the trades
// in content.ts), so the server rolls the same loot, crafts the same recipes, knows the same
// foes, doors, stations, shops, bosses and quests as the client.
//   node --experimental-strip-types server/gen-seed.mjs
//
// Every position in the data is local to its zone; the server stores WORLD positions
// (the zone's origin ox + local x, z), so they are converted here.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TRADES } from "../src/game/content.ts";
import { BOSSES } from "../src/game/data/bosses.ts";
import { BASE_STATIONS, BASE_STATION_REACH } from "../src/game/data/base-stations.ts";
import { BASE_ITEMS, BASE_RECIPES, ITEMS, MODIFIERS, PLAY_ITEMS, RECIPES } from "../src/game/data/items.ts";
import { DEVICE_SRC, MARKS } from "../src/game/data/marks.ts";
import { ORES, SEAMS, SEAM_RESPAWN_SECONDS, seamDrops } from "../src/game/data/mining.ts";
import { LEVEL_XP, MOB_XP } from "../src/game/data/progression.ts";
import { QUESTS } from "../src/game/data/quests.ts";
import { TALENTS, TALENT_LEVEL_CAP } from "../src/game/data/talents.ts";
import { SELL_RATE, SHOPS } from "../src/game/data/shops.ts";
import { CACHE_DEFS, MOB_LOOT, MOB_SPAWNS, NODE_DEFS, WORLD_FLAGS, nodeTool } from "../src/game/data/world.ts";
import { NIGHT_SLOTS } from "../src/game/data/night.ts";
import { REALM_PORTALS as PORTALS, SHRINES, STATIONS, ZONES } from "../src/game/data/zones.ts";
// the piece table only: its geometry is built on first draw, so this loads under Node
import { BUILD, BUILD_LIMIT, GRID_Z, PLOT, WORLD_BOUNDS } from "../src/game/systems/homestead.ts";

// ------------------------------------------------------------------ checks: a bad reference fails here, not in the database
const problems = [];
const item = (id, where) => {
  if (!ITEMS[id]) problems.push(`${where}: unknown item ${id}`);
};
const zone = (id, where) => {
  if (!ZONES[id]) problems.push(`${where}: unknown zone ${id}`);
};
for (const r of RECIPES) {
  item(r.out, r.id);
  for (const i of r.inputs) item(i.id, r.id);
}
for (const t of TRADES) {
  item(t.get.id, t.id);
  for (const g of t.give) item(g.id, t.id);
}
for (const [kind, list] of Object.entries(MOB_LOOT)) for (const [id] of list) item(id, "loot " + kind);
for (const [key, , , , z] of MOB_SPAWNS) zone(z, "spawn " + key);
for (const s of NIGHT_SLOTS) {
  zone(s.zone, "night slot " + s.key);
  if (!MOB_LOOT[s.kind] || !(s.kind in MOB_XP)) problems.push(`night slot ${s.key}: ${s.kind} has no loot or xp`);
}
for (const n of NODE_DEFS) item(n.item, n.id);
for (const s of SEAMS) {
  zone(s.zone, s.id);
  for (const [id] of seamDrops(s.ore, ORES[s.ore].tier)) item(id, s.id);
}
for (const m of Object.values(MODIFIERS)) for (const [id] of m.cost) item(id, "modifier " + m.id);
for (const c of CACHE_DEFS) {
  zone(c.zone, c.id);
  for (const [id] of c.items) item(id, c.id);
}
for (const p of PORTALS) {
  zone(p.from, p.id);
  zone(p.to, p.id);
}
for (const s of [...SHRINES, ...STATIONS]) zone(s.zone, s.id);
for (const s of SHOPS) {
  zone(s.zone, s.id);
  for (const [id] of s.stock) item(id, s.id);
}
// homestead content (GP-homesteads): its items are PLAY_ITEMS, ITEMS plus BASE_ITEMS
const playItem = (id, where) => {
  if (!PLAY_ITEMS[id]) problems.push(`${where}: unknown item ${id}`);
};
for (const d of BASE_ITEMS) if (ITEMS[d.id]) problems.push(`${d.id}: in both ITEMS and BASE_ITEMS`);
const homeIds = new Set();
for (const r of BASE_RECIPES) {
  if (homeIds.has(r.id) || RECIPES.some((t) => t.id === r.id)) problems.push(`${r.id}: recipe id used twice`);
  homeIds.add(r.id);
  if (!BASE_STATIONS[r.station]) problems.push(`${r.id}: unknown homestead station ${r.station}`);
  playItem(r.out, r.id);
  for (const i of r.inputs) playItem(i.id, r.id);
}
for (const [id, st] of Object.entries(BASE_STATIONS)) {
  if (!BUILD[st.kind]) problems.push(`${id}: no homestead piece ${st.kind}`);
  for (const [i] of [...st.cost, ...st.upgrade]) playItem(i, id);
}
for (const [kind, def] of Object.entries(BUILD)) for (const [i] of def.cost) playItem(i, "piece " + kind);
for (const b of Object.values(BOSSES)) {
  zone(b.zone, b.id);
  for (const [id] of b.rewards) item(id, b.id);
}
// NPC patrols: the NPC tables sit beside rendering code that does not load outside a browser
// (see src/game/play/npcs.test.ts), so read them as text. A stop is S(x, z, ...) in the zone
// files (already world x: the file adds its zone origin) or { x, z } in play/npcs.ts (zone
// 'over', origin 0); night is "stay", { x, z }, or H(x, z). A table or NPC I cannot read
// fails the seed rather than seeding a patrol with a hole in it.
const here = dirname(fileURLToPath(import.meta.url));
const bracketed = (src, from) => {
  let d = 0;
  for (let i = from; i < src.length; i++) {
    if (src[i] === "[") d++;
    else if (src[i] === "]" && --d === 0) return src.slice(from, i + 1);
  }
  return null;
};
const npcDefs = [];
for (const [file, tables] of [
  ["../src/game/play/npcs.ts", ["NPCS", "VOSS_NPCS"]],
  ["../src/game/world/zones/kingdom_npcs.ts", ["BASE"]],
  ["../src/game/world/zones/mire_npcs.ts", ["MIRE_NPCS"]],
  ["../src/game/world/zones/waste_npcs.ts", ["WASTE_NPCS"]],
]) {
  const src = readFileSync(join(here, file), "utf8");
  for (const table of tables) {
    const at = src.search(new RegExp(`\\b${table}\\b[^=]*= \\[`));
    if (at < 0) { problems.push(`${file}: cannot find NPC table ${table}`); continue; }
    const open = at + src.slice(at).search(/= \[/) + 2;
    const body = bracketed(src, open);
    if (!body) { problems.push(`${file}: cannot read NPC table ${table}`); continue; }
    const ids = [...body.matchAll(/id: "([a-z0-9_]+)"/g)];
    for (let k = 0; k < ids.length; k++) {
      const chunk = body.slice(ids[k].index, ids[k + 1]?.index);
      const zone = chunk.match(/zone: "([a-z_]+)"/)?.[1] ?? "over";
      const ox = ZONES[zone]?.ox ?? 0;
      const stopsAt = chunk.search(/stops: \[/);
      const stopsText = stopsAt < 0 ? "" : bracketed(chunk, chunk.indexOf("[", stopsAt));
      const stops = [...(stopsText ?? "").matchAll(/S\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)|x:\s*(-?[\d.]+)\s*,\s*z:\s*(-?[\d.]+)/g)]
        .map((m) => (m[1] === undefined ? { x: +m[3], z: +m[4] } : { x: +m[1] + ox, z: +m[2] }));
      const nightH = chunk.match(/night:\s*H\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)/);
      const nightLit = chunk.match(/night:\s*\{\s*x:\s*(-?[\d.]+)\s*,\s*z:\s*(-?[\d.]+)\s*\}/);
      const night = nightH ? { x: +nightH[1] + ox, z: +nightH[2] } : nightLit ? { x: +nightLit[1], z: +nightLit[2] } : null;
      if (!stops.length) problems.push(`${file}: NPC ${ids[k][1]} has no stops I can read`);
      npcDefs.push({ id: ids[k][1], zone, stops, night });
    }
  }
}
const npcIds = new Set(npcDefs.map((n) => n.id));
const questIds = new Set(QUESTS.map((q) => q.id));
for (const q of QUESTS) {
  for (const r of q.requires) if (!questIds.has(r)) problems.push(`${q.id}: requires unknown quest ${r}`);
  for (const [id] of q.rewards.items) item(id, q.id);
  for (const s of q.steps) {
    if ((s.k === "have" || s.k === "give") && s.item) for (const id of s.item.split("|")) item(id, q.id);
    if (s.k === "talk" && !npcIds.has(s.npc)) problems.push(`${q.id}: talk step with unknown NPC ${s.npc}`);
    if (s.k === "reach") zone(s.zone, q.id);
    if (s.k === "boss" && !BOSSES[s.boss]) problems.push(`${q.id}: unknown boss ${s.boss}`);
  }
}
if (problems.length) {
  console.error("gen-seed: the data has broken references:\n  " + problems.join("\n  "));
  process.exit(1);
}

// ------------------------------------------------------------------ SQL
const json = (v) => ({ json: v });
const q = (v) =>
  v === null || v === undefined
    ? "null"
    : typeof v === "object" && "json" in v
      ? "'" + JSON.stringify(v.json).replace(/'/g, "''") + "'::jsonb"
      : typeof v === "string"
        ? "'" + v.replace(/'/g, "''") + "'"
        : String(v);
const rows = (list) => list.map((r) => "(" + r.map(q).join(", ") + ")").join(",\n  ");
const out = ["-- generated by server/gen-seed.mjs from src/game/data/*.ts and src/game/content.ts; do not edit", "begin;"];

// Upserts only, so the seed can be re-applied to a live project. A row removed from the data
// has to be removed from the database by hand.
const upsertSql = (table, cols, keys, list) => {
  const rest = cols.filter((c) => !keys.includes(c));
  const set = rest.length ? "do update set " + rest.map((c) => `${c} = excluded.${c}`).join(", ") : "do nothing";
  return `insert into ${table} (${cols.join(", ")}) values\n  ${rows(list)}\non conflict (${keys.join(", ")}) ${set};`;
};
const upsert = (table, cols, keys, list) => {
  if (list.length) out.push(upsertSql(table, cols, keys, list));
};
/** world x of a zone-local x */
const wx = (z, x) => ZONES[z].ox + x;


// No loop may print crowns: buying an item and selling it back, or buying a recipe's inputs,
// crafting and selling the result, must always lose money.
{
  const sell = (id) => (ITEMS[id] && !ITEMS[id].soulbound ? Math.floor(ITEMS[id].value * SELL_RATE) : 0);
  const buy = {};
  for (const s of SHOPS) for (const [id, price] of s.stock) buy[id] = Math.min(buy[id] ?? Infinity, price ?? ITEMS[id].value);
  const bad = [];
  for (const [id, cost] of Object.entries(buy)) if (sell(id) >= cost) bad.push(`${id}: buy ${cost}, sell ${sell(id)}`);
  for (const r of RECIPES) {
    if (!r.inputs.every((i) => buy[i.id] !== undefined)) continue;
    const cost = r.inputs.reduce((a, i) => a + buy[i.id] * i.n, 0);
    const gain = sell(r.out) * (r.n ?? 1);
    if (gain >= cost) bad.push(`${r.id}: inputs ${cost}, sells for ${gain}`);
  }
  // Q2-5: the homestead's goods sell in shared realms too (vm_sell), so no home recipe may
  // either, counting what a crafted input costs at best (bars, planks and coal from shop goods).
  const playSell = (id) => (PLAY_ITEMS[id] && !PLAY_ITEMS[id].soulbound ? Math.floor(PLAY_ITEMS[id].value * SELL_RATE) : 0);
  const best = { ...buy };
  const all = [...RECIPES, ...BASE_RECIPES];
  const costOf = (r) => (r.inputs.every((i) => best[i.id] !== undefined) ? r.inputs.reduce((a, i) => a + best[i.id] * i.n, 0) : undefined);
  for (let changed = true; changed; ) {
    changed = false;
    for (const r of all) {
      const each = costOf(r) === undefined ? undefined : costOf(r) / (r.n ?? 1);
      if (each !== undefined && each < (best[r.out] ?? Infinity)) { best[r.out] = each; changed = true; }
    }
  }
  for (const r of BASE_RECIPES) {
    const cost = costOf(r);
    if (cost !== undefined && playSell(r.out) * (r.n ?? 1) >= cost) bad.push(`${r.id}: inputs ${cost}, sells for ${playSell(r.out) * (r.n ?? 1)}`);
  }
  if (bad.length) {
    console.error("crowns from nothing:\n  " + bad.join("\n  "));
    process.exit(1);
  }
}

const itemCols = ["id", "name", "kind", "stack", "damage", "tier", "slot", "moveset", "heal", "soulbound", "defence", "rarity", "value", "family"];
const itemRow = (d) => [d.id, d.name, d.kind, d.stack, d.damage, d.tier, d.slot, d.moveset, d.heal, d.soulbound, d.defence, d.rarity, d.value, d.family];
upsert("vm_item_defs", itemCols, ["id"], Object.values(PLAY_ITEMS).map(itemRow));
upsert("vm_recipes", ["id", "out_item", "station", "n", "level"], ["id"], RECIPES.map((r) => [r.id, r.out, r.station, r.n ?? 1, r.level ?? 1]));
upsert("vm_recipe_inputs", ["recipe", "item", "n"], ["recipe", "item"], RECIPES.flatMap((r) => r.inputs.map((i) => [r.id, i.id, i.n])));
upsert("vm_trades", ["id", "get_item", "get_n"], ["id"], TRADES.map((t) => [t.id, t.get.id, t.get.n]));
upsert("vm_trade_inputs", ["trade", "item", "n"], ["trade", "item"], TRADES.flatMap((t) => t.give.map((g) => [t.id, g.id, g.n])));
const loot = Object.entries(MOB_LOOT).flatMap(([kind, list]) => list.map(([id, n, chance]) => [kind, id, n, chance]));
upsert("vm_loot", ["kind", "item", "n", "chance"], ["kind", "item"], loot);
upsert("vm_mods", ["id", "on_kind", "dmg", "def"], ["id"], Object.values(MODIFIERS).map((m) => [m.id, m.on, m.dmg ?? 0, m.def ?? 0]));
upsert("vm_mod_costs", ["mod", "item", "n"], ["mod", "item"], Object.values(MODIFIERS).flatMap((m) => m.cost.map(([id, n]) => [m.id, id, n])));
upsert("vm_mob_kinds", ["kind", "xp"], ["kind"], Object.entries(MOB_XP).map(([kind, xp]) => [kind, xp]));
// indoor zones, soldiers and the kennelmaster do not come back
const spawns = MOB_SPAWNS.map(([key, kind, x, z, zn]) => [key, kind, zn === "castle", !ZONES[zn].indoor && kind !== "soldier" && kind !== "kennelmaster", zn, wx(zn, x), z]);
// NIGHT-01: the night director's slots are ordinary spawns to the realm (it credits and loots their kills); every one comes back
for (const s of NIGHT_SLOTS) spawns.push([s.key, s.kind, false, true, s.zone, wx(s.zone, s.x), s.z]);
upsert("vm_mob_spawns", ["key", "kind", "dungeon", "respawns", "zone", "x", "z"], ["key"], spawns);
upsert("vm_nodes", ["id", "item", "tier", "seal", "max_left", "zone", "x", "z", "tool"], ["id"],
  NODE_DEFS.map((n) => [n.id, n.item, n.tier, n.seal, n.max, n.zone, n.x === undefined ? null : wx(n.zone, n.x), n.z ?? null, nodeTool(n) === "axe" ? "axe" : null]));
const mineCatalog = upsertSql("vm_mine_defs", ["id", "zone", "x", "z", "tier", "hits", "drops", "reset_seconds"], ["id"],
  SEAMS.map((s) => {
    const ore = ORES[s.ore];
    return [s.id, s.zone, wx(s.zone, s.x), s.z, ore.tier, ore.hits, json(seamDrops(s.ore, ore.tier)), SEAM_RESPAWN_SECONDS];
  }));
out.push(mineCatalog);
upsert("vm_caches", ["cache", "item", "n"], ["cache", "item"], CACHE_DEFS.flatMap((c) => c.items.map(([id, n]) => [c.id, id, n])));
upsert("vm_cache_spots", ["cache", "zone", "x", "z"], ["cache"], CACHE_DEFS.map((c) => [c.id, c.zone, wx(c.zone, c.x), c.z]));

const zoneSql = (zs) => upsertSql("vm_zones", ["id", "ox", "indoor", "min_x", "max_x", "min_z", "max_z"], ["id"],
  zs.map((z) => [z.id, z.ox, z.indoor, z.bounds.minX, z.bounds.maxX, z.bounds.minZ, z.bounds.maxZ]));
out.push(zoneSql(Object.values(ZONES)));
upsert("vm_stations", ["id", "kind", "zone", "x", "z", "r"], ["id"], STATIONS.map((s) => [s.id, s.kind, s.zone, wx(s.zone, s.x), s.z, s.r]));
const portalSql = (ps) => upsertSql("vm_portals", ["id", "from_zone", "x", "z", "r", "to_zone", "tx", "tz", "flag"], ["id"],
  ps.map((p) => [p.id, p.from, wx(p.from, p.x), p.z, p.r, p.to, wx(p.to, p.tx), p.tz, p.flag ?? null]));
out.push(portalSql(PORTALS));
upsert("vm_shrines", ["id", "zone", "x", "z"], ["id"], SHRINES.map((s) => [s.id, s.zone, wx(s.zone, s.x), s.z]));

// GP-homesteads: pieces (stations carry their base-station key and upgrade), then recipes
const stationOfKind = Object.fromEntries(Object.entries(BASE_STATIONS).map(([id, st]) => [st.kind, [id, st]]));
const pairs = (list) => json(list.map(([id, n]) => [id, n]));
const homePieces = upsertSql("vm_home_piece_defs", ["kind", "name", "footprint", "wall", "storage", "cost", "station", "upgrade"], ["kind"],
  Object.entries(BUILD).map(([kind, d]) => {
    const [station, st] = stationOfKind[kind] ?? [null, null];
    return [kind, d.name, d.footprint, !!d.wall, d.storage ?? 0, pairs(d.cost), station, st ? pairs(st.upgrade) : null];
  }));
const homeRecipes = upsertSql("vm_home_recipes", ["id", "out_item", "n", "station", "station_tier", "level"], ["id"],
  BASE_RECIPES.map((r) => [r.id, r.out, r.n ?? 1, r.station, r.stationTier, r.level ?? 1]));
const homeInputs = upsertSql("vm_home_recipe_inputs", ["recipe", "item", "n"], ["recipe", "item"],
  BASE_RECIPES.flatMap((r) => r.inputs.map((i) => [r.id, i.id, i.n])));
// chest_stack is the number net/homestead-save.ts uses per chest stack (rpc.test.mjs checks it);
// the grid and bounds are the world-anchored build rules in systems/homestead.ts (no plot origin)
const homeConfig = ["homestead", json({
  step: PLOT.step, reach: PLOT.reach, station_reach: BASE_STATION_REACH, limit: BUILD_LIMIT, chest_stack: 99,
  minX: WORLD_BOUNDS.minX, maxX: WORLD_BOUNDS.maxX, minZ: WORLD_BOUNDS.minZ, maxZ: WORLD_BOUNDS.maxZ, grid_z: GRID_Z,
})];
out.push(homePieces, homeRecipes, homeInputs);

// NPC stop and night positions are already world positions (the zone files add the origin)
const npcLegs = npcDefs.flatMap((n) => {
  const z = n.zone ?? "over";
  const legs = n.stops.map((a, i) => { const b = n.stops[(i + 1) % n.stops.length]; return [n.id, z, a.x, a.z, b.x, b.z]; });
  if (n.night && n.night !== "stay") legs.push([n.id, z, n.night.x, n.night.z, n.night.x, n.night.z]);
  return legs;
});
upsert("vm_npc_paths", ["npc", "zone", "x1", "z1", "x2", "z2"], ["npc", "zone", "x1", "z1", "x2", "z2"], npcLegs);

const bossSql = (bs) => upsertSql("vm_bosses", ["id", "name", "zone", "x", "z", "r", "reach", "hp", "scale", "xp", "crowns", "rewards", "flag"], ["id"],
  bs.map((b) => [b.id, b.name, b.zone, wx(b.zone, b.x), b.z, b.r, b.reach, b.hp, b.scale, b.xp, b.crowns, json(b.rewards), b.flag]));
out.push(bossSql(Object.values(BOSSES)));
upsert("vm_shops", ["id", "zone", "x", "z", "keeper", "buys"], ["id"], SHOPS.map((s) => [s.id, s.zone, wx(s.zone, s.x), s.z, s.keeper, s.buys]));
upsert("vm_shop_stock", ["shop", "item", "price"], ["shop", "item"],
  SHOPS.flatMap((s) => s.stock.map(([id, price]) => [s.id, id, price ?? ITEMS[id].value])));
upsert("vm_quests", ["id", "def"], ["id"], QUESTS.map((qd) => [qd.id, json(qd)]));
upsert("vm_world_flag_rules", ["flag", "needs_mob", "needs_flag"], ["flag"], WORLD_FLAGS.map((f) => [f.flag, f.needsMob ?? null, f.needsFlag ?? null]));

// cookie_hp is kept for anything that still reads it; vm_bosses is the truth
// GP-maker: Maker's Hands ranks for vm_maker_pct, in whole percent (so vm_use and the client round alike)
const maker = MARKS.find((m) => m.id === "maker");
if (!maker) throw new Error("gen-seed: no maker mark in data/marks.ts");
const makerConfig = ["mark_maker", json({ at: [...maker.at], pct: maker.give.map((g) => Math.round(g * 100)) })];
// PROG-01: the talent list and the Marks' sources, so the realm spends points and counts evidence as the client does
const talentConfig = ["talents", json({ cap_level: TALENT_LEVEL_CAP, list: TALENTS.map((t) => ({ id: t.id, max: t.max })) })];
const marksConfig = ["marks", json(Object.fromEntries(MARKS.filter((m) => !DEVICE_SRC.includes(m.src)).map((m) => [m.id,
  typeof m.src === "object" ? { at: [...m.at], src: "kills", kinds: m.src.kills } : { at: [...m.at], src: m.src }])))];
upsert("vm_config", ["key", "value"], ["key"], [
  ["cookie_hp", json(BOSSES.cookie.hp)],
  ["level_xp", json(LEVEL_XP)],
  ["sell_rate", json(SELL_RATE)],
  makerConfig,
  talentConfig,
  marksConfig,
  homeConfig,
]);
out.push("commit;", "");

const file = join(dirname(fileURLToPath(import.meta.url)), "seed.sql");
writeFileSync(file, out.join("\n\n"));
console.log("wrote", file);

const schema = readFileSync(join(dirname(file), "schema.sql"), "utf8");

// GP-mining.sql is a frozen rollout; the current mining catalog is still written to seed.sql above.

// STEVIE-01: Burger Land and its boss for a realm seeded before them. Data only (no schema); do not edit.
const stevie = join(dirname(file), "migrations", "STEVIE-01.sql");
writeFileSync(stevie, [
  "-- STEVIE-01: generated by server/gen-seed.mjs from the Burger Land data; do not edit.",
  "begin;",
  zoneSql([ZONES.burger]),
  upsertSql("vm_item_defs", itemCols, ["id"], BOSSES.stevie.rewards.map(([id]) => itemRow(ITEMS[id]))),
  // the first road from Hearthfen is gone: left in, it would open the Kingdom round the Green Gate
  "delete from vm_portals where id in ('over_burger', 'burger_over');",
  portalSql(PORTALS.filter((p) => p.from === "burger" || p.to === "burger")),
  bossSql([BOSSES.stevie]),
  "commit;",
].join("\n\n") + "\n");
console.log("wrote", stevie);

// CAVES-01: the caves, their ores, creatures, finds and recipes for a realm seeded before them. Data only
// (no schema): rows for the cave zones, the doors in and out of them, what lives and lies in them, and the
// items and recipes they brought. A fixed list of what this rollout added; do not edit.
const CAVES_01_ITEMS = ["mat_dusk_quartz", "mat_blightsilver", "mat_rimeglass", "mat_emberite", "mat_veyrheart", "mat_spider_silk",
  "mat_bat_wing", "wpn_steel_pickaxe", "wpn_prospector_pick", "wpn_emberite_pick", "wpn_veyrheart_pick", "wpn_webcutter",
  "wpn_blightsilver_sword", "wpn_rimeglass_pike", "wpn_emberite_greatsword", "arm_delver_head", "arm_silk_hands", "arm_rimeglass_chest",
  "wpn_silkfang", "wpn_chaplain_censer", "wpn_rimefang", "arm_emberwarden_chest", "wpn_heartseeker"];
const CAVES_01_RECIPES = ["recipe_silk_hands", "recipe_steel_pickaxe", "recipe_delver_head", "recipe_webcutter",
  "recipe_blightsilver_sword", "recipe_blight_tonic", "recipe_rimeglass_pike", "recipe_rimeglass_chest", "recipe_emberite_greatsword",
  "recipe_emberite_pick", "recipe_veyrheart_pick"];
const CAVES_01_MOBS = ["cave_spider", "cave_bat"];
{
  const isCaveZone = (z) => z.startsWith("cave_");
  const caveRecipes = RECIPES.filter((r) => CAVES_01_RECIPES.includes(r.id));
  const caveMigration = join(dirname(file), "migrations", "CAVES-01.sql");
  writeFileSync(caveMigration, [
    "-- CAVES-01: generated by server/gen-seed.mjs from the cave data; do not edit.",
    "begin;",
    zoneSql(Object.values(ZONES).filter((z) => isCaveZone(z.id))),
    upsertSql("vm_item_defs", itemCols, ["id"], CAVES_01_ITEMS.map((id) => itemRow(PLAY_ITEMS[id]))),
    upsertSql("vm_recipes", ["id", "out_item", "station", "n", "level"], ["id"], caveRecipes.map((r) => [r.id, r.out, r.station, r.n ?? 1, r.level ?? 1])),
    upsertSql("vm_recipe_inputs", ["recipe", "item", "n"], ["recipe", "item"], caveRecipes.flatMap((r) => r.inputs.map((i) => [r.id, i.id, i.n]))),
    upsertSql("vm_mob_kinds", ["kind", "xp"], ["kind"], CAVES_01_MOBS.map((k) => [k, MOB_XP[k]])),
    upsertSql("vm_loot", ["kind", "item", "n", "chance"], ["kind", "item"], loot.filter(([kind]) => CAVES_01_MOBS.includes(kind))),
    portalSql(PORTALS.filter((p) => isCaveZone(p.from) || isCaveZone(p.to))),
    upsertSql("vm_mob_spawns", ["key", "kind", "dungeon", "respawns", "zone", "x", "z"], ["key"], spawns.filter((r) => isCaveZone(r[4]))),
    upsertSql("vm_mine_defs", ["id", "zone", "x", "z", "tier", "hits", "drops", "reset_seconds"], ["id"],
      SEAMS.filter((sm) => isCaveZone(sm.zone)).map((sm) => {
        const ore = ORES[sm.ore];
        return [sm.id, sm.zone, wx(sm.zone, sm.x), sm.z, ore.tier, ore.hits, json(seamDrops(sm.ore, ore.tier)), SEAM_RESPAWN_SECONDS];
      })),
    ...(CACHE_DEFS.some((c) => isCaveZone(c.zone)) ? [
      upsertSql("vm_caches", ["cache", "item", "n"], ["cache", "item"], CACHE_DEFS.filter((c) => isCaveZone(c.zone)).flatMap((c) => c.items.map(([id, n]) => [c.id, id, n]))),
      upsertSql("vm_cache_spots", ["cache", "zone", "x", "z"], ["cache"], CACHE_DEFS.filter((c) => isCaveZone(c.zone)).map((c) => [c.id, c.zone, wx(c.zone, c.x), c.z])),
    ] : []),
    "commit;",
  ].join("\n\n") + "\n");
  console.log("wrote", caveMigration);
}

// GP-maker_hands: the craft counter and the bonus it earns. The block holds the columns,
// vm_note_craft and vm_maker_pct; vm_craft, vm_char_json and vm_use are cut verbatim from
// schema.sql, the Maker's Hands ranks are written as in seed.sql (so the bonus works before
// the new seed.sql is run), and the privileges pass is copied too, so the migration locks the
// internal helpers away from clients on a live realm that never re-runs all of schema.sql.
const fnSql = (sql, name) => {
  const m = sql.match(new RegExp(`create or replace function ${name}\\([\\s\\S]*?\\nend \\$\\$;`));
  if (!m) throw new Error(`gen-seed: ${name} not found in schema.sql`);
  return m[0];
};
const privilegesSql = (sql) => {
  const marker = "-- ------------------------------------------------------------------ privileges\n";
  const i = sql.indexOf(marker);
  if (i < 0) throw new Error("gen-seed: privileges block not found in schema.sql");
  return sql.slice(i).trimEnd();
};
const makerSchema = schema.split("-- GP-maker begin\n")[1].split("\n-- GP-maker end")[0];
const makerMigration = join(dirname(file), "migrations", "GP-maker_hands.sql");
writeFileSync(makerMigration, [
  "-- GP-maker_hands: generated by server/gen-seed.mjs from schema.sql; do not edit.",
  "begin;",
  makerSchema,
  fnSql(schema, "vm_craft"),
  fnSql(schema, "vm_char_json"),
  fnSql(schema, "vm_use"),
  upsertSql("vm_config", ["key", "value"], ["key"], [makerConfig]),
  privilegesSql(schema),
  "notify pgrst, 'reload schema';",
  "commit;",
].join("\n\n") + "\n");
console.log("wrote", makerMigration);

// GP-homesteads: the homestead content tables (J2-1) and each character's plot tables and the
// plot geometry helpers (J2-2). The block is cut verbatim from schema.sql;
// the base items are upserted too, so a realm seeded before them can hold what a home recipe
// makes, and the pieces, recipes and plot constants are written as in seed.sql.
const homeSchema = schema.split("-- GP-homesteads begin\n")[1].split("\n-- GP-homesteads end")[0];
const homeMigration = join(dirname(file), "migrations", "GP-homesteads.sql");
writeFileSync(homeMigration, [
  "-- GP-homesteads: generated by server/gen-seed.mjs from schema.sql and the homestead data; do not edit.",
  "begin;",
  homeSchema,
  upsertSql("vm_item_defs", itemCols, ["id"], BASE_ITEMS.map(itemRow)),
  homePieces,
  homeRecipes,
  homeInputs,
  upsertSql("vm_config", ["key", "value"], ["key"], [homeConfig]),
  // J2-2: the geometry helpers are internal, so the migration locks them away from clients too
  privilegesSql(schema),
  "notify pgrst, 'reload schema';",
  "commit;",
].join("\n\n") + "\n");
console.log("wrote", homeMigration);

// SETL-01: the well (and every other homestead piece, re-upserted unchanged) for a realm seeded before it.
// Single player reseeds from seed.sql by itself; a live realm needs this run once by the owner.
const wellMigration = join(dirname(file), "migrations", "SETL-01_well.sql");
writeFileSync(wellMigration, [
  "-- SETL-01: generated by server/gen-seed.mjs from the homestead data; do not edit.",
  "-- Adds the Well homestead piece (camp to village). Safe to run more than once; no plot or piece changes.",
  "begin;",
  homePieces,
  "notify pgrst, 'reload schema';",
  "commit;",
].join("\n\n") + "\n");
console.log("wrote", wellMigration);

// PROG-01: the level road to 100, and Talents and Mark evidence kept by the realm. The columns and the functions
// are cut verbatim from schema.sql, vm_char_json (which now answers with both) too; the level table, the talent
// list and the Marks' sources are written as in seed.sql, so a live realm needs nothing else run.
const progMigration = join(dirname(file), "migrations", "PROG-01_levels_talents_marks.sql");
writeFileSync(progMigration, [
  "-- PROG-01: generated by server/gen-seed.mjs from schema.sql and the progression data; do not edit.",
  "-- Safe to run more than once. No character loses a level, experience, a talent rank or a mark.",
  "begin;",
  schema.split("-- PROG-01 columns begin\n")[1].split("\n-- PROG-01 columns end")[0],
  schema.split("-- PROG-01 begin\n")[1].split("\n-- PROG-01 end")[0],
  fnSql(schema, "vm_char_json"),
  upsertSql("vm_config", ["key", "value"], ["key"], [["level_xp", json(LEVEL_XP)], talentConfig, marksConfig]),
  "-- health follows the level for anyone already past the old cap of 25",
  "update vm_characters set max_hp = 100 + 9 * (vm_level_of(xp) - 1),\n                         mana_max = case when mana_max > 0 then 30 + 2 * (vm_level_of(xp) - 1) else 0 end\n  where max_hp <> 100 + 9 * (vm_level_of(xp) - 1) or (mana_max > 0 and mana_max <> 30 + 2 * (vm_level_of(xp) - 1));",
  privilegesSql(schema),
  "notify pgrst, 'reload schema';",
  "commit;",
].join("\n\n") + "\n");
console.log("wrote", progMigration);

// MARKS-02: the realm keeps the evidence for Ember-Touched, Trail-Counted and Deadeye too. The functions are cut
// verbatim from schema.sql and the Marks' sources written as in seed.sql; the columns already exist (PROG-01).
const marks02Migration = join(dirname(file), "migrations", "MARKS-02_realm_marks.sql");
writeFileSync(marks02Migration, [
  "-- MARKS-02: generated by server/gen-seed.mjs from schema.sql and data/marks.ts; do not edit.",
  "-- Safe to run more than once. No count is lowered: each device hands its burns, gathers and arrows over once.",
  "begin;",
  ...["vm_marks_json", "vm_mark_count", "vm_mark_note", "vm_progress_sync", "vm_char_json"].map((f) => fnSql(schema, f)),
  upsertSql("vm_config", ["key", "value"], ["key"], [marksConfig]),
  privilegesSql(schema),
  "notify pgrst, 'reload schema';",
  "commit;",
].join("\n\n") + "\n");
console.log("wrote", marks02Migration);
