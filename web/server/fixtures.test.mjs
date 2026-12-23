// P0-11: saves captured from an earlier build (fixtures/e2e, written by scripts/e2e/capture.mjs) must load into
// today's schema, read back unchanged, and carry on with the step they were on.
//   node --experimental-strip-types --test server/fixtures.test.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { openDb } from "./db.mjs";
import { load, rpcOn, satisfy } from "./fixtures/e2e/lib.mjs";
import { QUESTS } from "../src/game/data/quests.ts";
import { LEVEL_XP } from "../src/game/data/progression.ts";
import { hostedQuestCatalogue } from "../src/game/systems/quests.ts";
import { emptyHomestead, PLOT, snapPiece, pieceKey, pieceTier } from "../src/game/systems/homestead.ts";
import { sleepAtHomestead } from "../src/net/homestead-rest.ts";
import { changeHomestead, craftAtHomestead, loadHomestead } from "../src/net/homestead-save.ts";

const dir = new URL("./fixtures/e2e/", import.meta.url);
const files = readdirSync(dir).filter((f) => /^\d+-.*\.json$/.test(f)).sort();
const read = (f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"));
const bag = (rows) => rows.map((i) => `${i.def}x${i.count}${i.equipped ? "e" : ""}`).sort();

test("every checkpoint save loads, reads back the same, and continues", async () => {
  assert.ok(files.length >= 30, "the fixtures are there");
  const db = await openDb();
  const pg = db.pg;
  const rpc = rpcOn(pg);
  for (const f of files) {
    const fx = read(f);
    const { p, char, world } = fx.ids;
    await pg.exec("delete from vm_worlds; delete from vm_players;");
    await load(pg, fx.tables);
    const was = fx.tables.vm_characters.find((c) => c.id === char);
    const got = await rpc("vm_character", { ...p, p_char: char });
    assert.deepEqual(got.quests, was.quests, f + ": quests");
    assert.equal(got.xp, was.xp, f + ": experience");
    assert.equal(got.name, was.name, f + ": name");
    assert.deepEqual(bag(got.items), bag(fx.tables.vm_items.filter((i) => i.character_id === char)), f + ": bag");
    const entered = await rpc("vm_enter", { ...p, p_world: world, p_char: char });
    const w = fx.tables.vm_worlds.find((x) => x.id === world);
    assert.deepEqual(entered.world.flags, w.flags, f + ": world flags");
    const mem = fx.tables.vm_members.find((m) => m.character_id === char);
    const me = (await pg.query("select x, z, zone from vm_members where world_id = $1 and character_id = $2", [world, char])).rows[0];
    assert.deepEqual([me.x, me.z, me.zone], [mem.x, mem.z, mem.zone], f + ": position");
    if (me.x !== null) {
      const hb = await rpc("vm_heartbeat", { ...p, p_world: world, p_char: char, p_x: me.x, p_z: me.z, p_yaw: 0, p_dungeon: me.zone === "castle", p_zone: me.zone });
      assert.ok(hb, f + ": heartbeat from where it stood");
    }
    for (const g of fx.tables.vm_grants)
      assert.equal((await pg.query("select 1 from vm_grants where world_id = $1 and boss = $2 and character_id = $3", [g.world_id, g.boss, g.character_id])).rows.length, 1, f + ": boss grant " + g.boss);
    if (fx.next) {
      const q = QUESTS.find((x) => x.id === fx.next.quest);
      assert.ok(q, f + ": the quest it was on still exists");
      const args = { ...p, p_world: world, p_char: char, p_quest: q.id };
      if (fx.next.start) {
        const r = await rpc("vm_quest", { ...args, p_op: "start" });
        assert.equal(r.quests[q.id].s, 0, f + ": starts the next quest");
      } else {
        assert.equal(got.quests[q.id].s, fx.next.step, f + ": on the step it was saved on");
        await satisfy(pg, { p, char, world }, q.steps[fx.next.step]);
        const r = await rpc("vm_quest", { ...args, p_op: "step" });
        assert.ok(r.done || r.step === fx.next.step + 1, f + ": the step completes");
      }
    }
  }
});

test("a save survives the schema and seed being applied over it again", async () => {
  const db = await openDb();
  const fx = read(files[files.length - 1]);
  const { p, char } = fx.ids;
  await load(db.pg, fx.tables);
  const rpc = rpcOn(db.pg);
  const before = await rpc("vm_character", { ...p, p_char: char });
  const catalog = async () => (await db.pg.query(`
    select l.n as drops, l.chance, i.heal, r.station, ri.n as needed
    from vm_loot l
    join vm_recipe_inputs ri on ri.item = l.item
    join vm_recipes r on r.id = ri.recipe
    join vm_item_defs i on i.id = r.out_item
    where l.kind = 'boar' and l.item = 'mat_boar_haunch' and r.id = 'recipe_boar_roast'
  `)).rows;
  const recipeBefore = await catalog();
  assert.deepEqual(recipeBefore, [{ drops: 1, chance: 0.5, heal: 90, station: "cook", needed: 1 }]);
  await db.pg.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  await db.pg.exec(readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
  const after = await rpc("vm_character", { ...p, p_char: char });
  assert.deepEqual(after.quests, before.quests);
  assert.deepEqual(bag(after.items), bag(before.items));
  assert.equal(after.xp, before.xp);
  assert.deepEqual(await catalog(), recipeBefore);
  await db.pg.close();
});

test("a pre-mission Act I save keeps its road progress and can take Hearthfen work after reseeding", async () => {
  const { pg } = await openDb();
  try {
    const { ids: { p, char, world }, tables } = read("08-after-boss-cookie.json");
    const rpc = rpcOn(pg);
    await load(pg, tables);
    const before = await rpc("vm_character", { ...p, p_char: char });
    const seed = readFileSync(new URL("./seed.sql", import.meta.url), "utf8");
    await pg.exec(seed);
    await pg.exec(seed);
    for (const id of ["q_first_hearth", "q_stilt_camp", "q_bridge_timber"]) {
      const result = await pg.query("select def from vm_quests where id = $1", [id]);
      assert.deepEqual(result.rows, [{ def: QUESTS.find((q) => q.id === id) }]);
      assert.equal(before.quests[id], undefined);
    }
    await pg.exec("delete from vm_quests where id in ('q_first_hearth', 'q_stilt_camp', 'q_bridge_timber')");
    assert.deepEqual((await pg.query("select to_regprocedure('vm_act1_missions()') as probe")).rows, [{ probe: null }]);
    const migration = readFileSync(new URL("./migrations/GP-missions-act1.sql", import.meta.url), "utf8");
    await pg.exec(migration);
    await pg.exec(migration);
    assert.deepEqual((await pg.query("select vm_act1_missions() as available")).rows, [{ available: true }]);
    for (const id of ["q_first_hearth", "q_stilt_camp", "q_bridge_timber"]) {
      const migrated = await pg.query("select def from vm_quests where id = $1", [id]);
      assert.deepEqual(migrated.rows, [{ def: QUESTS.find((q) => q.id === id) }]);
    }
    await rpc("vm_enter", { ...p, p_world: world, p_char: char });
    const result = await rpc("vm_quest", { ...p, p_world: world, p_char: char, p_quest: "q_first_hearth", p_op: "start" });
    assert.deepEqual(result.quests, { ...before.quests, q_first_hearth: { s: 0, b: 0, done: false } });
    assert.equal(result.xp, before.xp);
  } finally {
    await pg.close();
  }
});

test("a pre-commission Harrenvale checkpoint can start new work without replacing its quests", async (t) => {
  const db = await openDb();
  t.after(() => db.pg.close());
  const fx = read("12-q_collar-step0.json");
  const { p, char, world } = fx.ids;
  const oldQuests = fx.tables.vm_characters.find((c) => c.id === char).quests;
  await load(db.pg, fx.tables);
  await db.pg.query("update vm_characters set xp = $2 where id = $1", [char, LEVEL_XP[4]]);
  const ids = ["q_holt_rivets", "q_odo_board", "q_voss_lamps", "q_wenna_road"];
  await db.pg.exec(readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
  const rpc = rpcOn(db.pg);
  const auth = { ...p, p_char: char, p_world: world };
  const catalogue = async () => [...await hostedQuestCatalogue("supabase", (fn, args) => rpc(fn, { ...auth, ...args }))].sort();
  assert.deepEqual(await catalogue(), ids, "fresh schema and seed");
  await db.pg.query("delete from vm_quests where id = any($1::text[])", [ids]);
  const start = { ...auth, p_quest: "q_wenna_road", p_op: "start" };
  assert.deepEqual(await catalogue(), [], "older realm");
  await assert.rejects(rpc("vm_quest", start), /Unknown quest/);
  const migration = readFileSync(new URL("./migrations/GP-missions-kingdom.sql", import.meta.url), "utf8");
  await db.pg.exec(migration);
  await db.pg.exec(migration);
  await db.pg.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  assert.deepEqual(await catalogue(), ids, "migration and reapplied schema");
  const { rows } = await db.pg.query("select def from vm_quests where id = any($1::text[]) order by id", [ids]);
  assert.deepEqual(rows.map((row) => row.def), ids.map((id) => QUESTS.find((q) => q.id === id)));
  const r = await rpc("vm_quest", start);
  assert.deepEqual(r.quests, { ...oldQuests, q_wenna_road: { s: 0, b: 0, done: false } });
});

test("a Chapter II checkpoint gains the new mission definitions, not new quest progress", async (t) => {
  const db = await openDb();
  t.after(() => db.pg.close());
  const fx = read("30-q_wasteland-step2.json");
  const { p, char, world } = fx.ids;
  const rpc = rpcOn(db.pg);
  const missions = QUESTS.filter((q) => q.chapter === 2);
  assert.equal(missions.length, 3);
  await load(db.pg, fx.tables);
  const seed = readFileSync(new URL("./seed.sql", import.meta.url), "utf8");
  await db.pg.exec(seed);
  await db.pg.exec(seed);
  const rows = (await db.pg.query("select def from vm_quests where def->>'chapter' = '2' order by id")).rows;
  assert.deepEqual(rows.map((r) => r.def), [...missions].sort((a, b) => a.id.localeCompare(b.id)));
  const { quests } = await rpc("vm_character", { ...p, p_char: char });
  assert.deepEqual(quests, fx.tables.vm_characters[0].quests);
  await satisfy(db.pg, { p, char, world }, QUESTS.find((q) => q.id === fx.next.quest).steps[fx.next.step]);
  const r = await rpc("vm_quest", { ...p, p_world: world, p_char: char, p_quest: fx.next.quest, p_op: "step" });
  assert.equal(r.step, fx.next.step + 1);
});

test("the device's own record keeps every field", async () => {
  const { codex } = read("codex.json");
  const store = new Map([["veyrmarch.codex.fixture", JSON.stringify(codex)]]);
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const { loadCodex, saveCodex } = await import("../src/game/data/codex.ts");
  const got = loadCodex("fixture");
  for (const [k, v] of Object.entries(codex)) assert.deepEqual(got[k], v, "codex." + k);
  assert.equal(Object.hasOwn(codex, "survey"), false, "untouched legacy fixture");
  assert.deepEqual(got.survey, {});
  const { revealSurvey } = await import("../src/game/data/discovery.ts");
  assert.equal(revealSurvey(got.survey, "over", 0, 0), true);
  assert.equal(revealSurvey(got.survey, "kingdom", 3000, 0), true);
  saveCodex("fixture", got);
  assert.deepEqual(loadCodex("fixture").survey, got.survey);
  assert.deepEqual(loadCodex("fixture").z, codex.z);
  assert.deepEqual(loadCodex("other-character").survey, {});
});

const soloFiles = readdirSync(new URL("solo/", dir)).filter((f) => f.endsWith(".veyrsave")).sort();

test("an old solo backup defaults to an empty plot; plot, bed and chest round-trip with inventory", async (t) => {
  const { PGlite } = await import("@electric-sql/pglite");
  const raw = readFileSync(new URL("solo/" + soloFiles[0], dir));
  const pg = new PGlite({ loadDataDir: new Blob([raw.subarray(raw.indexOf(10, 9) + 1)]) });
  t.after(() => pg.close());
  await pg.waitReady;
  await pg.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const [{ id }] = (await pg.query("select id from vm_characters")).rows;
  assert.deepEqual(await loadHomestead(pg, id), emptyHomestead());
  for (const item of ["mat_wood", "mat_iron", "mat_fibre"]) await pg.query("select vm_add_item($1, $2, 8)", [id, item]);
  const actor = { x: PLOT.x + 2, z: PLOT.z + 1 };
  const mutate = (action) => pg.transaction((tx) => changeHomestead(tx, id, actor, action));
  const wood = async () => (await pg.query("select vm_count($1, 'mat_wood') as n", [id])).rows[0].n;
  const start = await wood();
  const chest = snapPiece("chest", PLOT.x + 1, actor.z, 0);
  const bed = snapPiece("bed", PLOT.x + 3, actor.z, 0);
  const fence = snapPiece("fence", PLOT.x + 1, PLOT.z, 0);
  // The server has no terrain: every place carries the client's 5 sampled
  // heights (flat here — this fixture has no heightfield). A place with
  // missing, self-admitted-uneven or absurd samples is refused and takes
  // no materials.
  const flat = [0, 0, 0, 0, 0];
  await assert.rejects(mutate({ type: "place", piece: chest }), /Terrain check missing/);
  await assert.rejects(mutate({ type: "place", piece: chest, terrain: [0, 0, 0, 0, 5] }), /uneven/);
  await assert.rejects(mutate({ type: "place", piece: chest, terrain: [0, 0, 0, 0, 100] }), /not possible/);
  assert.equal(await wood(), start);
  await mutate({ type: "place", piece: chest, terrain: flat });
  assert.equal(await wood(), start - 4);
  await assert.rejects(mutate({ type: "place", piece: chest, terrain: flat }), /occupied/);
  assert.equal(await wood(), start - 4);
  await mutate({ type: "place", piece: fence, terrain: flat });
  await mutate({ type: "remove", key: pieceKey(fence) });
  assert.equal(await wood(), start - 5);
  await mutate({ type: "place", piece: bed, terrain: flat });
  await mutate({ type: "rest", key: pieceKey(bed) });
  await mutate({ type: "deposit", key: pieceKey(chest), id: "mat_wood" });
  await assert.rejects(mutate({ type: "remove", key: pieceKey(chest) }), /Empty the chest/);
  await mutate({ type: "withdraw", key: pieceKey(chest), id: "mat_wood" });
  await mutate({ type: "deposit", key: pieceKey(chest), id: "mat_wood" });
  const restored = new PGlite({ loadDataDir: await pg.dumpDataDir("gzip") });
  t.after(() => restored.close());
  assert.deepEqual(await loadHomestead(restored, id), { pieces: [chest, bed], bed: pieceKey(bed), chests: { [pieceKey(chest)]: [{ id: "mat_wood", n: 1 }] } });
  assert.equal((await restored.query("select vm_count($1, 'mat_wood') as n", [id])).rows[0].n, start - 8);
});

test("a built bed only sets home in the open; inside four walls and a roof it mends and brings the morning", async (t) => {
  const { PGlite } = await import("@electric-sql/pglite");
  const raw = readFileSync(new URL("solo/" + soloFiles[0], dir));
  const pg = new PGlite({ loadDataDir: new Blob([raw.subarray(raw.indexOf(10, 9) + 1)]) });
  t.after(() => pg.close());
  await pg.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const [{ id }] = (await pg.query("select id from vm_characters")).rows;
  const [{ world }] = (await pg.query("select world_id as world from vm_members where character_id = $1", [id])).rows;
  for (const item of ["mat_wood", "mat_fibre"]) await pg.query("select vm_put_item($1, $2, 40)", [id, item]);
  const x = PLOT.x + 5, z = PLOT.z + 5, actor = { x, z }; // the middle of a cell
  const place = (kind, dx, dz, turn) => pg.transaction((tx) => changeHomestead(tx, id, actor, { type: "place", piece: snapPiece(kind, x + dx, z + dz, turn), terrain: [0, 0, 0, 0, 0] }));
  const sleep = (key) => pg.transaction((tx) => sleepAtHomestead(tx, id, world, actor, key));
  const state = async () => (await pg.query("select w.hour, w.day, c.hp, c.max_hp from vm_worlds w, vm_characters c where w.id = $1 and c.id = $2", [world, id])).rows[0];
  const bed = pieceKey(snapPiece("bed", x, z, 0));
  await place("bed", 0, 0, 0);
  await pg.query("update vm_worlds set hour = 22, day = 3, clock_at = now() where id = $1", [world]);
  await pg.query("update vm_characters set hp = 5, last_hp_at = clock_timestamp() where id = $1", [id]);
  const out = await sleep(bed);
  assert.equal(out.issue, "a roof overhead");
  assert.equal((await loadHomestead(pg, id)).bed, bed, "home is set all the same");
  assert.ok((await state()).hour > 21 && (await state()).hp < 20, "no sleep in the open");
  for (const [dx, dz, turn] of [[0, -1, 0], [0, 1, 0], [-1, 0, 1], [1, 0, 1]]) await place("wall", dx, dz, turn);
  await place("roof", 0, 0, 0);
  const slept = await sleep(bed);
  assert.equal(slept.issue, null);
  const after = await state();
  assert.ok(Math.abs(after.hour - 6.6) < 0.01);
  assert.equal(after.day, 4);
  assert.equal(after.hp, after.max_hp);
  await assert.rejects(sleep("prop:0:0"), /no longer there/);
});

test("solo station tiers, chest ingredients and crafted items survive a backup; a rejected craft rolls back", async (t) => {
  const { PGlite } = await import("@electric-sql/pglite");
  const raw = readFileSync(new URL("solo/" + soloFiles[0], dir));
  const pg = new PGlite({ loadDataDir: new Blob([raw.subarray(raw.indexOf(10, 9) + 1)]) });
  t.after(() => pg.close());
  await pg.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
  const [{ id, world }] = (await pg.query("select character_id as id, world_id as world from vm_members where left_at is null")).rows;
  const actor = { x: PLOT.x + 2, z: PLOT.z + 1 };
  await pg.query("update vm_members set x = $2, z = $3, zone = 'over' where character_id = $1", [id, actor.x, actor.z]);
  const fund = (def, n) => pg.query("select vm_put_item($1, $2, $3)", [id, def, n]);
  const mutate = (action) => pg.transaction((tx) => changeHomestead(tx, id, actor, action));
  const craft = (recipe) => pg.transaction((tx) => craftAtHomestead(tx, id, world, recipe));
  const forge = snapPiece("base_forge", actor.x - 1, actor.z, 0);
  const chest = snapPiece("chest", actor.x + 1, actor.z, 0);
  const alchemy = snapPiece("base_alchemy", actor.x - 1, actor.z + 2, 0);
  for (const def of ["mat_wood", "mat_stone", "mat_copper", "mat_iron", "mat_coal", "herb_marigold", "mat_fibre"]) await fund(def, 20);
  await assert.rejects(craft("recipe_home_blade"), /Home Forge/);
  const flat = [0, 0, 0, 0, 0];
  await mutate({ type: "place", piece: { ...forge, tier: 2 }, terrain: flat });
  assert.equal(pieceTier((await loadHomestead(pg, id)).pieces[0]), 1);
  await mutate({ type: "upgrade", key: pieceKey(forge) });
  await assert.rejects(mutate({ type: "upgrade", key: pieceKey(forge) }), /already at tier 2/);
  await mutate({ type: "place", piece: chest, terrain: flat });
  await mutate({ type: "place", piece: alchemy, terrain: flat });
  for (let i = 0; i < 4; i++) await mutate({ type: "deposit", key: pieceKey(chest), id: "mat_copper" });
  await pg.query("delete from vm_items where character_id = $1 and def = 'mat_copper'", [id]);
  const blade = await craft("recipe_home_blade");
  assert.equal(blade.made, "wpn_home_forged_blade");
  assert.ok(blade.items.some((s) => s.def === blade.made && s.equipped));
  assert.deepEqual(blade.plot.chests[pieceKey(chest)], []);

  await mutate({ type: "deposit", key: pieceKey(chest), id: "herb_marigold" });
  await pg.query("delete from vm_items where character_id = $1 and def = 'herb_marigold'", [id]);
  await fund("herb_marigold", 2);
  await fund("cons_bandage", 4);
  const inventory = async () => (await pg.query("select vm_items_json($1) as items", [id])).rows[0].items;
  const before = await inventory();
  const plot = await loadHomestead(pg, id);
  await assert.rejects(craft("recipe_home_salve"), /only 4 healing items/);
  assert.deepEqual(await inventory(), before);
  assert.deepEqual(await loadHomestead(pg, id), plot);
  const restored = new PGlite({ loadDataDir: await pg.dumpDataDir("gzip") });
  t.after(() => restored.close());
  assert.deepEqual(await loadHomestead(restored, id), plot);
  assert.equal(pieceTier(plot.pieces[0]), 2);
  assert.equal((await restored.query("select vm_count($1, 'wpn_home_forged_blade') as n", [id])).rows[0].n, 1);
});

for (const file of soloFiles) {
  test(`single-player file ${file}, written by "Save to file", opens under today's schema with its character, bag, place and quests`, async (t) => {
    const { PGlite } = await import("@electric-sql/pglite");
    const want = JSON.parse(readFileSync(new URL("solo/" + file.replace(/\.veyrsave$/, ".json"), dir), "utf8"));
    const raw = readFileSync(new URL("solo/" + file, dir));
    // the same framing the client reads: "VEYRSAVE\n", a line of JSON, then the database
    assert.equal(raw.subarray(0, 9).toString(), "VEYRSAVE\n");
    const end = raw.indexOf(10, 9);
    assert.equal(JSON.parse(raw.subarray(9, end).toString()).veyrmarch, 1);
    const pg = new PGlite({ loadDataDir: new Blob([raw.subarray(end + 1)]) });
    await pg.waitReady;
    t.after(() => pg.close());
    // what the client does when the schema text has changed since the save was written
    await pg.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
    await pg.exec(readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
    const c = (await pg.query("select id, name, xp, quests from vm_characters")).rows;
    assert.equal(c.length, 1);
    if (want.name !== undefined) assert.equal(c[0].name, want.name);
    const m = (await pg.query("select x, z, zone from vm_members where character_id = $1 and left_at is null", [c[0].id])).rows[0];
    if (want.x !== undefined) assert.deepEqual([m.x, m.z, m.zone], [want.x, want.z, want.zone]);
    else assert.equal(m.zone, want.zone);
    if (want.xp !== undefined) assert.equal(c[0].xp, want.xp);
    for (const [id, q] of Object.entries(want.quests ?? {})) {
      assert.equal(c[0].quests[id]?.s, q.s, id + " step");
      assert.equal(!!c[0].quests[id]?.done, q.done, id + " done");
    }
    // an opened cache is kept with the codex in the browser, not in this file; what it gave is in the bag
    const items = (await pg.query("select def, count from vm_items where character_id = $1", [c[0].id])).rows;
    for (const line of want.bag) {
      const [def, n] = line.split(":");
      assert.equal(items.filter((i) => i.def === def).reduce((a, i) => a + i.count, 0), Number(n), def);
    }
  });
}
