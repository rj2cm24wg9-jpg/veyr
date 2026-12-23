// BAG-20: the backpack holds 20 stacks, in the realm's own rules (schema.sql) and the client's (rules.ts).
//   node --experimental-strip-types --test server/bag-slots.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { openDb } from "./db.mjs";
import { BAG_SLOTS } from "../src/game/rules.ts";

const db = await openDb();
const call = (fn, args) => db.rpc(fn, args);
const q = async (sql, args = []) => (await db.pg.query(sql, args)).rows;

async function setup(name) {
  const secret = "test-secret-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const p = { p_player: await call("vm_register", { p_secret: secret }), p_secret: secret };
  const c = await call("vm_create_character", { ...p, p_name: name, p_look: {} });
  const w = await call("vm_create_world", { ...p, p_name: name + "'s world" });
  await call("vm_enter", { ...p, p_world: w.id, p_char: c.id });
  const args = { ...p, p_world: w.id, p_char: c.id };
  await call("vm_heartbeat", { ...args, p_x: 1.5, p_z: -22, p_yaw: 0, p_zone: "over", p_hp: 90, p_play: 1 });
  return { c, w, args };
}
const used = async (char) => (await q("select vm_bag_used($1::uuid) as n", [char]))[0].n;
const count = async (char, def) => (await q("select coalesce(sum(count), 0)::int as n from vm_items where character_id = $1::uuid and def = $2", [char, def]))[0].n;
/** Fill the pack to 20 stacks with one-of weapons (each needs its own slot). */
async function fill(char) {
  const defs = (await q("select id from vm_item_defs where stack = 1 and kind = 'weapon' and not soulbound order by id limit 40")).map((r) => r.id);
  for (const d of defs) {
    if ((await used(char)) >= BAG_SLOTS) break;
    await q("select vm_add_item($1::uuid, $2, 1)", [char, d]);
  }
}

test("BAG-20: the realm and the client agree on 20 slots", async () => {
  assert.equal((await q("select vm_bag_slots() as n"))[0].n, BAG_SLOTS);
});

test("BAG-20: a full pack takes no new stack, tops up what it has, and says why", async () => {
  const { c } = await setup("Packer");
  await q("select vm_add_item($1::uuid, 'mat_wood', 1)", [c.id]);
  await fill(c.id);
  assert.equal(await used(c.id), BAG_SLOTS);
  assert.equal((await q("select vm_add_item($1::uuid, 'mat_flint', 3) as n", [c.id]))[0].n, 0, "no twenty-first stack");
  assert.equal(await count(c.id, "mat_flint"), 0);
  assert.equal((await q("select vm_add_item($1::uuid, 'mat_wood', 2) as n", [c.id]))[0].n, 2, "the wood stack still tops up");
  await assert.rejects(q("select vm_need_room($1::uuid, 'mat_flint', 1)", [c.id]), /Your backpack is full \(20\/20 slots\)/);
  // crowns and worn gear take no slot
  assert.equal((await q("select vm_add_item($1::uuid, 'coin_crown', 50) as n", [c.id]))[0].n, 50);
  assert.equal(await used(c.id), BAG_SLOTS);
});

test("BAG-20: gathering with a full pack drops the yield on the ground, and nothing is lost", async () => {
  // Terrain overflow (main): a full backpack no longer refuses the gather; what does not fit lands on the ground for the
  // gatherer to pick up. The 20-slot rule decides what fits.
  const { c, w, args } = await setup("Gatherer");
  await fill(c.id);
  const ground = async () => (await q("select coalesce(sum(count), 0)::int as n from vm_ground where world_id = $1::uuid and dropper = $2::uuid and def = 'mat_flint'", [w.id, c.id]))[0].n;
  assert.equal(await ground(), 0);
  const r = await call("vm_gather", { ...args, p_node: "flint_0" });
  assert.equal(r.item, "mat_flint");
  assert.equal(r.got, 0, "nothing went into the full backpack");
  assert.equal(await count(c.id, "mat_flint"), 0);
  assert.equal(await used(c.id), BAG_SLOTS, "still twenty stacks");
  assert.equal(await ground(), 1, "the flint lies on the ground instead");
  // free one stack and the next gather lands in the backpack
  const one = (await q("select uid from vm_items where character_id = $1::uuid and not equipped order by uid limit 1", [c.id]))[0].uid;
  await q("delete from vm_items where character_id = $1::uuid and uid = $2", [c.id, one]);
  await q("update vm_characters set flags = flags - 'gather_at' where id = $1::uuid", [c.id]);
  const again = await call("vm_gather", { ...args, p_node: "flint_0" });
  assert.equal(again.got, 1);
  assert.equal(await count(c.id, "mat_flint"), 1);
  assert.equal(await ground(), 1);
});

test("BAG-20: rewards nothing can refuse overfill rather than vanish, and then nothing new fits", async () => {
  const { c } = await setup("Rewarded");
  await fill(c.id);
  assert.equal((await q("select vm_grant_item($1::uuid, 'mat_iron', 3) as n", [c.id]))[0].n, 3);
  assert.equal(await count(c.id, "mat_iron"), 3);
  assert.equal(await used(c.id), BAG_SLOTS + 1);
  assert.equal((await q("select vm_add_item($1::uuid, 'mat_flint', 1) as n", [c.id]))[0].n, 0);
  // the healing limit still holds for grants
  assert.equal((await q("select vm_grant_item($1::uuid, 'cons_bandage', 9) as n", [c.id]))[0].n, 4);
});

test("BAG-20: a list is judged whole, counting what each item opens for the next", async () => {
  const { c } = await setup("Lister");
  await fill(c.id);
  const del = (await q("select uid from vm_items where character_id = $1::uuid and not equipped order by uid limit 1", [c.id]))[0].uid;
  await q("delete from vm_items where character_id = $1::uuid and uid = $2", [c.id, del]);
  const why = async (list) => (await q("select vm_list_room_why($1::uuid, $2::jsonb) as w", [c.id, JSON.stringify(list)]))[0].w;
  assert.equal(await why([["mat_iron", 2], ["mat_iron", 3]]), null, "one free slot holds both iron lots");
  assert.match(await why([["mat_iron", 2], ["mat_coal", 1]]), /Your backpack is full/, "two new kinds need two slots");
  assert.equal(await why([["mat_iron", 1], ["coin_crown", 40]]), null, "crowns need no slot");
});

test("BAG-20: the owner's migration is the schema's own functions, and runs twice", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(new URL("./migrations/GP-bag_slots.sql", import.meta.url), "utf8");
  const src = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  const fns = [...sql.matchAll(/create or replace function (vm_\w+)\([\s\S]*?\$\$[\s\S]*?\$\$;\n/g)];
  assert.equal(fns.length, 16);
  for (const m of fns) assert.ok(src.includes(m[0]), m[1] + " differs from schema.sql");
  await db.pg.exec(sql);
  await db.pg.exec(sql);
  const { c } = await setup("Migrated");
  await fill(c.id);
  assert.equal((await q("select vm_add_item($1::uuid, 'mat_flint', 1) as n", [c.id]))[0].n, 0);
});
