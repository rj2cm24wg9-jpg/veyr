// The exported tables against the TypeScript they came from: every row, every id.
//   node --test native-godot/tests/tables/tables.test.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { DATA, coverage, sourceFiles, web } from "../../tools/export_data.mjs";

const read = (name) => JSON.parse(readFileSync(join(DATA, name + ".json"), "utf8"));
const sorted = (list) => [...list].sort();

/** [table, module, export]: a keyed table must have exactly the export's keys; a list exactly its length and ids. */
const PAIRS = [
  ["items", "game/content.ts", "ITEMS"], ["item_descriptions", "game/data/items.ts", "DESCRIPTIONS"],
  ["recipes", "game/data/items.ts", "RECIPES"], ["base_recipes", "game/data/items.ts", "BASE_RECIPES"],
  ["modifiers", "game/data/items.ts", "MODIFIERS"], ["set_bonus", "game/data/items.ts", "SET_BONUS"],
  ["shops", "game/data/shops.ts", "SHOPS"], ["trades", "game/content.ts", "TRADES"],
  ["stations", "game/data/zones.ts", "STATIONS"], ["zones", "game/data/zones.ts", "ZONES"], ["shrines", "game/data/zones.ts", "SHRINES"],
  ["night_spawns", "game/data/night.ts", "NIGHT_SLOTS"], ["encounters", "game/data/encounters.ts", "ENCOUNTERS"],
  ["mob_loot", "game/data/world.ts", "MOB_LOOT"], ["caches", "game/data/world.ts", "CACHE_DEFS"],
  ["gather_nodes", "game/data/world.ts", "NODE_DEFS"], ["ores", "game/data/mining.ts", "ORES"],
  ["seams", "game/data/mining.ts", "SEAMS"], ["veins", "game/data/mining.ts", "VEINS"],
  ["caves", "game/data/caves.ts", "CAVES"], ["dialogues", "game/data/dialogues.ts", "DIALOGUES"],
  ["quests", "game/data/quests.ts", "QUESTS"], ["village_life", "game/play/village-life.ts", "HEARTHFEN_LIFE"],
  ["bosses", "game/data/bosses.ts", "BOSSES"], ["foes", "game/play/mobs.ts", "MOBS"],
  ["wildlife_species", "game/systems/wildlife/species.ts", "PROFILES"], ["talents", "game/data/talents.ts", "TALENTS"],
  ["techniques", "game/data/disciplines.ts", "TECHNIQUES"], ["marks", "game/data/marks.ts", "MARKS"],
  ["climate", "game/systems/weather.ts", "CLIMATE"], ["pad_actions", "input/pad.ts", "PAD_ACTIONS"],
];

test("every table has its module's rows and ids", async () => {
  const index = read("index");
  for (const [name, file, key] of PAIRS) {
    const made = read(name), real = (await web(file))[key];
    assert.ok(real, `${file} has no ${key}`);
    if (Array.isArray(real)) {
      const ids = (l) => l.map((r) => r.id ?? r);
      assert.equal(Object.keys(made).length, real.length, name);
      if (real[0]?.id) assert.deepEqual(sorted(Array.isArray(made) ? ids(made) : Object.keys(made)), sorted(ids(real)), name);
    } else assert.deepEqual(sorted(Object.keys(made)), sorted(Object.keys(real)), name);
    assert.equal(index[name].rows, Object.keys(made).length, name + " row count in index.json");
  }
});

test("lists built from tuples and from several files", async () => {
  const world = await web("game/data/world.ts"), zones = await web("game/data/zones.ts");
  assert.deepEqual(read("mob_spawns").map((s) => [s.key, s.kind, s.x, s.z, s.zone]), world.MOB_SPAWNS);
  assert.equal(new Set(read("portals").map((p) => p.id)).size, new Set([...zones.PORTALS, ...zones.REALM_PORTALS].map((p) => p.id)).size);
  const people = [["game/play/npcs.ts", "NPCS"], ["game/play/npcs.ts", "VOSS_NPCS"], ["game/world/zones/kingdom_npcs.ts", "KINGDOM_NPCS"],
    ["game/world/zones/mire_npcs.ts", "MIRE_NPCS"], ["game/world/zones/waste_npcs.ts", "WASTE_NPCS"]];
  const ids = [];
  for (const [f, k] of people) ids.push(...(await web(f))[k].map((n) => n.id));
  assert.deepEqual(sorted(Object.keys(read("npcs"))), sorted(ids));
  assert.deepEqual(sorted(Object.keys(read("npc_plans"))), sorted(ids));
  assert.equal(read("levels").length, (await web("game/data/progression.ts")).LEVEL_CAP);
  for (const n of read("gather_nodes")) assert.ok(Number.isFinite(n.x) && Number.isFinite(n.z), n.id + " has no place");
});

test("cave floors are walkable where the web says so", async () => {
  const caves = await web("game/data/caves.ts"), made = read("cave_layouts");
  for (const def of caves.CAVES) {
    const L = caves.caveLayout(def), m = made[def.id].walkable, bits = Buffer.from(m.bits, "base64");
    let wrong = 0, open = 0;
    for (let j = 0; j < m.h; j += 3) for (let i = 0; i < m.w; i += 3) {
      const on = (bits[(j * m.w + i) >> 3] >> ((j * m.w + i) & 7)) & 1;
      open += on;
      if (!!on !== L.inside(m.min_x + i * m.step, m.min_z + j * m.step)) wrong++;
    }
    assert.equal(wrong, 0, def.id);
    assert.ok(open > 50, def.id + " has almost no floor");
  }
});

test("results of rules are the rules' own", async () => {
  const bosses = await web("game/data/bosses.ts"), tune = await web("game/data/bosstune.ts"), mining = await web("game/data/mining.ts");
  const made = read("boss_scaling");
  for (const b of Object.values(bosses.BOSSES)) {
    assert.equal(made[b.id].rematch_crowns, Math.round(b.crowns / 2), b.id + " rematch crowns");
    for (const phase of [1, 2, 3]) for (const n of [1, 2, 3, 4])
      assert.deepEqual(made[b.id].tune_by_phase[phase - 1][n - 1], JSON.parse(JSON.stringify(tune.bossTune(b.id, n, phase))), `${b.id} phase ${phase} party ${n}`);
  }
  const tiers = read("mining_rules").mine_tier_by_z;
  assert.ok(tiers.some((t) => t > 0));
  tiers.forEach((t, z) => assert.equal(t, mining.mineTierAt(z)));
  assert.deepEqual(Object.keys(read("foe_models")), Object.keys((await web("game/play/mobs.ts")).MODELS));
});

test("lines with a value in them are in strings", () => {
  const lines = new Set(Object.values(read("strings")).flatMap((f) => Object.values(f).flat()));
  for (const l of ["Speak to {who}", "Enter {c.name}", "Pick up {drop.count} × {item(drop.def).name}", "Remembered · Journal", "Level ", "2 Bone → Bandage", "{d.crowns} crowns"]) assert.ok(lines.has(l), l);
});

test("every source file is accounted for", () => {
  const account = read("coverage"), index = read("index");
  const files = ["game/data", "game/systems", "game/play", "game/world", "input"].flatMap(sourceFiles);
  assert.deepEqual(Object.keys(account), files);
  for (const [f, v] of Object.entries(account)) {
    assert.ok(v.account || v.tables?.length, f);
    for (const t of v.tables ?? []) assert.ok(index[t], `${f} names a table that does not exist: ${t}`);
  }
  assert.throws(() => coverage(new Map()), /unaccounted/);
});

test("data/ is current", () => {
  execFileSync(process.execPath, [fileURLToPath(new URL("../../tools/export_data.mjs", import.meta.url)), "--check"], { stdio: "pipe" });
});
