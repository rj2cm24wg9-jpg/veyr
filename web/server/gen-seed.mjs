// Writes server/seed.sql from the game's shared data tables (src/game/data/*.ts, plus the trades
// in content.ts), so the server rolls the same loot, crafts the same recipes, knows the same
// foes, doors, stations, shops, bosses and quests as the client.
//   node --experimental-strip-types server/gen-seed.mjs
//
// Every position in the data is local to its zone; the server stores WORLD positions
// (the zone's origin ox + local x, z), so they are converted here.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TRADES } from "../src/game/content.ts";
import { BOSSES } from "../src/game/data/bosses.ts";
import { ITEMS, MODIFIERS, RECIPES } from "../src/game/data/items.ts";
import { ORES, SEAMS, SEAM_RESPAWN_SECONDS, seamDrops } from "../src/game/data/mining.ts";
import { LEVEL_XP, MOB_XP } from "../src/game/data/progression.ts";
import { QUESTS } from "../src/game/data/quests.ts";
import { SELL_RATE, SHOPS } from "../src/game/data/shops.ts";
import { CACHE_DEFS, MOB_LOOT, MOB_SPAWNS, NODE_DEFS, WORLD_FLAGS } from "../src/game/data/world.ts";
import { PORTALS, SHRINES, STATIONS, ZONES } from "../src/game/data/zones.ts";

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
  ["../src/game/world/zones/waste.ts", ["WASTE_NPCS"]],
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
  if (bad.length) {
    console.error("crowns from nothing:\n  " + bad.join("\n  "));
    process.exit(1);
  }
}

const itemCols = ["id", "name", "kind", "stack", "damage", "tier", "slot", "moveset", "heal", "soulbound", "defence", "rarity", "value", "family"];
const itemRow = (d) => [d.id, d.name, d.kind, d.stack, d.damage, d.tier, d.slot, d.moveset, d.heal, d.soulbound, d.defence, d.rarity, d.value, d.family];
upsert("vm_item_defs", itemCols, ["id"], Object.values(ITEMS).map(itemRow));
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
upsert("vm_mob_spawns", ["key", "kind", "dungeon", "respawns", "zone", "x", "z"], ["key"], spawns);
upsert("vm_nodes", ["id", "item", "tier", "seal", "max_left", "zone", "x", "z"], ["id"],
  NODE_DEFS.map((n) => [n.id, n.item, n.tier, n.seal, n.max, n.zone, n.x === undefined ? null : wx(n.zone, n.x), n.z ?? null]));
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

// NPC stop and night positions are already world positions (the zone files add the origin)
const npcLegs = npcDefs.flatMap((n) => {
  const z = n.zone ?? "over";
  const legs = n.stops.map((a, i) => { const b = n.stops[(i + 1) % n.stops.length]; return [n.id, z, a.x, a.z, b.x, b.z]; });
  if (n.night && n.night !== "stay") legs.push([n.id, z, n.night.x, n.night.z, n.night.x, n.night.z]);
  return legs;
});
upsert("vm_npc_paths", ["npc", "zone", "x1", "z1", "x2", "z2"], ["npc", "zone", "x1", "z1", "x2", "z2"], npcLegs);

upsert("vm_bosses", ["id", "name", "zone", "x", "z", "r", "reach", "hp", "scale", "xp", "crowns", "rewards", "flag"], ["id"],
  Object.values(BOSSES).map((b) => [b.id, b.name, b.zone, wx(b.zone, b.x), b.z, b.r, b.reach, b.hp, b.scale, b.xp, b.crowns, json(b.rewards), b.flag]));
upsert("vm_shops", ["id", "zone", "x", "z", "keeper", "buys"], ["id"], SHOPS.map((s) => [s.id, s.zone, wx(s.zone, s.x), s.z, s.keeper, s.buys]));
upsert("vm_shop_stock", ["shop", "item", "price"], ["shop", "item"],
  SHOPS.flatMap((s) => s.stock.map(([id, price]) => [s.id, id, price ?? ITEMS[id].value])));
upsert("vm_quests", ["id", "def"], ["id"], QUESTS.map((qd) => [qd.id, json(qd)]));
upsert("vm_world_flag_rules", ["flag", "needs_mob", "needs_flag"], ["flag"], WORLD_FLAGS.map((f) => [f.flag, f.needsMob ?? null, f.needsFlag ?? null]));

// J1-2 Maker's Hands: the maker rank ladder and the heal bonus for maker-made consumables. Server-only
// for now; schema.sql's vm_maker_cfg() holds the same numbers as defaults for a realm without this row.
const MARK_MAKER = {
  cap: 50,
  heal_bonus_pct: 20,
  ranks: [
    { crafts: 0, name: "Unmarked" },
    { crafts: 10, name: "Apprentice Maker" },
    { crafts: 25, name: "Journeyman Maker" },
    { crafts: 50, name: "Master Maker" },
  ],
};

// cookie_hp is kept for anything that still reads it; vm_bosses is the truth
upsert("vm_config", ["key", "value"], ["key"], [
  ["cookie_hp", json(BOSSES.cookie.hp)],
  ["level_xp", json(LEVEL_XP)],
  ["sell_rate", json(SELL_RATE)],
  ["mark_maker", json(MARK_MAKER)],
]);
out.push("commit;", "");

const file = join(dirname(fileURLToPath(import.meta.url)), "seed.sql");
writeFileSync(file, out.join("\n\n"));
console.log("wrote", file);

const schema = readFileSync(join(dirname(file), "schema.sql"), "utf8");
const mineSchema = schema.split("-- GP-mining begin\n")[1].split("\n-- GP-mining end")[0];
const migration = join(dirname(file), "migrations", "GP-mining.sql");
writeFileSync(migration, [
  "-- GP-mining: generated by server/gen-seed.mjs from schema.sql and the mining catalog; do not edit.",
  "begin;",
  mineSchema,
  zoneSql([ZONES.mine]),
  // every ore a seam can pay, so a realm seeded before the deep ores can still hand them out
  upsertSql("vm_item_defs", itemCols, ["id"], [...new Set(SEAMS.flatMap((s) => seamDrops(s.ore, ORES[s.ore].tier).map(([id]) => id)))].sort().map((id) => itemRow(ITEMS[id]))),
  portalSql(PORTALS.filter((p) => p.from === "mine" || p.to === "mine")),
  mineCatalog,
  "revoke execute on function vm_mine(uuid, text, uuid, uuid, text, uuid) from public;",
  `do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    grant execute on function vm_mine(uuid, text, uuid, uuid, text, uuid) to anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function vm_mine(uuid, text, uuid, uuid, text, uuid) to authenticated;
  end if;
end $$;`,
  "notify pgrst, 'reload schema';",
  "commit;",
].join("\n\n") + "\n");
console.log("wrote", migration);

// GP-maker_hands: the craft counter. The block holds the columns and vm_note_craft;
// vm_craft and vm_char_json are cut verbatim from schema.sql, and the privileges pass
// is copied too, so the migration locks vm_note_craft away from clients on a live
// realm that never re-runs all of schema.sql.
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
// A language-sql function ends at "$$;" on its own line, not "end $$;": fnSql would run on into the next ones.
const sqlFnSql = (sql, name) => {
  const m = sql.match(new RegExp(`create or replace function ${name}\\([\\s\\S]*?\\n\\$\\$;`));
  if (!m) throw new Error(`gen-seed: ${name} not found in schema.sql`);
  return m[0];
};
// Decided 2026-12-11 (J1-2): a shipped migration is history and is written only once. GP-maker_hands.sql is
// frozen with J1-1's vm_craft and vm_char_json. To regenerate the latest one (GP-maker_marks.sql) after
// vm_craft, vm_use, vm_char_json or vm_items_json change, delete it and run this script again.
const writeMigrationOnce = (path, text) => {
  if (existsSync(path)) {
    console.log("kept", path, "(migrations are written once; delete it to regenerate)");
    return;
  }
  writeFileSync(path, text);
  console.log("wrote", path);
};
const makerSchema = schema.split("-- GP-maker begin\n")[1].split("\n-- GP-maker end")[0];
const makerMigration = join(dirname(file), "migrations", "GP-maker_hands.sql");
writeMigrationOnce(makerMigration, [
  "-- GP-maker_hands: generated by server/gen-seed.mjs from schema.sql; do not edit.",
  "begin;",
  makerSchema,
  fnSql(schema, "vm_craft"),
  fnSql(schema, "vm_char_json"),
  privilegesSql(schema),
  "notify pgrst, 'reload schema';",
  "commit;",
].join("\n\n") + "\n");

// GP-maker_marks (J1-2): maker marks, maker percentage and rank, the maker's heal bonus. Runs after
// GP-maker_hands.sql (and after seed.sql, though it does not need the mark_maker row). It carries today's
// vm_craft and vm_char_json, which supersede GP-maker_hands.sql's, so re-run it after any re-run of that.
const marksSchema = schema.split("-- GP-maker-marks begin\n")[1].split("\n-- GP-maker-marks end")[0];
writeMigrationOnce(join(dirname(file), "migrations", "GP-maker_marks.sql"), [
  "-- GP-maker_marks: generated by server/gen-seed.mjs from schema.sql; do not edit. Run after GP-maker_hands.sql.",
  "begin;",
  marksSchema,
  sqlFnSql(schema, "vm_items_json"),
  fnSql(schema, "vm_char_json"),
  fnSql(schema, "vm_craft"),
  fnSql(schema, "vm_use"),
  privilegesSql(schema),
  "notify pgrst, 'reload schema';",
  "commit;",
].join("\n\n") + "\n");
