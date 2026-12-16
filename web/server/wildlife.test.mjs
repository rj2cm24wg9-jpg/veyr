// WILDLIFE-01: dressing a carcass is the realm's own corpse claim (vm_loot), run against the real
// schema and seed in PGlite: meat, hide and bone are paid once per animal per world, whoever asks,
// however often, and a new animal after the claim window pays again.
import assert from "node:assert/strict";
import { test } from "node:test";
import { openDb } from "./db.mjs";
import { MOB_LOOT, MOB_SPAWNS } from "../src/game/data/world.ts";
import { MOB_XP } from "../src/game/data/progression.ts";
import { ZONES } from "../src/game/data/zones.ts";

const db = await openDb();
const call = (fn, args) => db.rpc(fn, args);

async function player() {
  const secret = "wild-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  return { p_player: await call("vm_register", { p_secret: secret }), p_secret: secret };
}
async function setup(name) {
  const p = await player();
  const c = await call("vm_create_character", { ...p, p_name: name, p_look: {} });
  const w = await call("vm_create_world", { ...p, p_name: name + "'s world" });
  await call("vm_enter", { ...p, p_world: w.id, p_char: c.id });
  return { p, c, w, args: { ...p, p_world: w.id, p_char: c.id } };
}
async function joiner(w, name) {
  const p = await player();
  const c = await call("vm_create_character", { ...p, p_name: name, p_look: {} });
  await call("vm_join", { ...p, p_code: w.code, p_char: c.id });
  return { p, c, args: { ...p, p_world: w.id, p_char: c.id } };
}
/** Kneel by the carcass of spawn `key`. */
async function standBy(s, key) {
  const [, , x, z, zone] = MOB_SPAWNS.find((m) => m[0] === key);
  await db.exec(`update vm_members set zone = '${zone}', dungeon = false, x = ${ZONES[zone].ox + x}, z = ${z}, pos_at = now(), last_seen = now()
    where character_id = '${s.c.id}' and world_id = '${s.args.p_world}'`);
}
const dress = (s, key) => call("vm_loot", { ...s.args, p_mob: key });
const HARVEST_ITEMS = new Set(["mat_meat", "mat_leather", "mat_bone"]);

test("the realm knows every wild spawn, its kind's experience and its harvest", async () => {
  for (const [key, kind] of MOB_SPAWNS.filter(([, k]) => k === "rabbit" || k === "deer" || k === "wolf")) {
    const row = (await db.pg.query("select kind, respawns from vm_mob_spawns where key = $1", [key])).rows[0];
    assert.equal(row?.kind, kind, key);
    assert.equal(row.respawns, true, key + " breeds back");
  }
  const xp = (await db.pg.query("select xp from vm_mob_kinds where kind = 'rabbit'")).rows[0];
  assert.equal(xp?.xp, MOB_XP.rabbit);
  const loot = (await db.pg.query("select item, n, chance from vm_loot where kind = 'rabbit' order by item")).rows;
  assert.deepEqual(loot.map((r) => [r.item, r.n, Math.round(r.chance * 100) / 100]), [...MOB_LOOT.rabbit].sort().map(([i, n, c]) => [i, n, c]));
});

test("two players dressing one deer together: exactly one is paid, and nobody twice", async () => {
  const a = await setup("Hunter");
  const b = await joiner(a.w, "Friend");
  await standBy(a, "d1");
  await standBy(b, "d1");
  const replies = await Promise.all([dress(a, "d1"), dress(b, "d1"), dress(a, "d1"), dress(b, "d1")]);
  const paid = replies.filter((r) => !r.dup);
  assert.equal(paid.length, 1, "one payout between them");
  for (const d of paid[0].drops) assert.ok(HARVEST_ITEMS.has(d.item), d.item);
  assert.ok(paid[0].drops.some((d) => d.item === "mat_meat"), "a deer always gives meat");
  assert.equal(paid[0].xp_gained, MOB_XP.deer);
  // and again later: still the same one carcass
  assert.equal((await dress(b, "d1")).dup, true);
});

test("a rabbit pays once, then pays again only as a new animal after the claim window", async () => {
  const s = await setup("Trapper");
  await standBy(s, "r1");
  const first = await dress(s, "r1");
  assert.equal(first.dup, false);
  assert.ok(first.drops.every((d) => HARVEST_ITEMS.has(d.item)));
  assert.equal((await dress(s, "r1")).dup, true);
  // the realm forgets the claim once the window passes (the client only breeds a new rabbit after it)
  await db.exec(`update vm_worlds set dead_mobs = jsonb_set(dead_mobs, '{r1}', to_jsonb((now() - interval '1 second')::text)) where id = '${s.args.p_world}'`);
  assert.equal((await dress(s, "r1")).dup, false);
});

test("dressing a wolf still counts the kill for the wolf hunt", async () => {
  const s = await setup("Warden");
  await standBy(s, "w1");
  await dress(s, "w1");
  const c = await call("vm_character", { ...s.p, p_char: s.c.id });
  assert.equal(c.kill_counts.wolf, 1);
});

test("nobody can dress a carcass from across the land", async () => {
  const s = await setup("Faraway");
  await standBy(s, "r6");
  await assert.rejects(dress(s, "kr1"), /not near you/i);
});
