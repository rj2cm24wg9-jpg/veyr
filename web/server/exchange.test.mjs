// MP-60: trading and dropping between players. Runs the real schema in PGlite (one connection, so "at the same
// moment" here means back to back; the row locks that order real concurrent calls are in the functions).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { openDb } from "./db.mjs";
import { SEAMS } from "../src/game/data/mining.ts";
import { ZONES } from "../src/game/data/zones.ts";

const db = await openDb();
const call = (fn, args) => db.rpc(fn, args);
await db.exec("insert into vm_config values ('trading', 'true') on conflict (key) do update set value = excluded.value");

async function player() {
  const secret = "x-secret-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  return { p_player: await call("vm_register", { p_secret: secret }), p_secret: secret };
}
async function place(s, x = 0, z = 0, zone = "over", ago = 0) {
  await db.exec(`update vm_members set zone = '${zone}', x = ${ZONES[zone].ox + x}, z = ${z}, pos_at = now() - interval '${ago} seconds',
    last_seen = now() where character_id = '${s.c.id}' and world_id = '${s.w.id}'`);
}
/** Two (or more) players standing together in one world. */
async function party(n = 2) {
  const p = await player();
  const c = await call("vm_create_character", { ...p, p_name: "A" + Math.random().toString(36).slice(2, 7), p_look: {} });
  const w = await call("vm_create_world", { ...p, p_name: "trade world" });
  await call("vm_enter", { ...p, p_world: w.id, p_char: c.id });
  const out = [{ p, c, w, args: { ...p, p_world: w.id, p_char: c.id } }];
  for (let i = 1; i < n; i++) {
    const q = await player();
    const d = await call("vm_create_character", { ...q, p_name: "B" + Math.random().toString(36).slice(2, 7), p_look: {} });
    await call("vm_join", { ...q, p_code: w.code, p_char: d.id });
    out.push({ p: q, c: d, w, args: { ...q, p_world: w.id, p_char: d.id } });
  }
  for (const [i, s] of out.entries()) await place(s, i, 0);
  return out;
}
const give = (s, def, n = 1) => db.pg.query("select vm_add_item($1::uuid, $2, $3)", [s.c.id, def, n]);
const items = async (s) => (await db.pg.query("select uid, def, count, equipped, mod from vm_items where character_id = $1 order by length(uid), uid", [s.c.id])).rows;
const count = (list, def) => list.filter((i) => i.def === def).reduce((a, i) => a + i.count, 0);
const uidOf = async (s, def) => (await items(s)).find((i) => i.def === def).uid;
/** Everything the given players hold, plus what lies unclaimed on the ground of their world, per item. */
async function total(...ss) {
  const t = {};
  for (const s of ss) for (const i of await items(s)) t[i.def] = (t[i.def] ?? 0) + i.count;
  const g = (await db.pg.query("select def, count from vm_ground where world_id = $1 and claimed_at is null", [ss[0].w.id])).rows;
  for (const i of g) t[i.def] = (t[i.def] ?? 0) + i.count;
  return t;
}
const open = async (a, b) => (await call("vm_xchg_open", { ...a.args, p_target: b.c.id })).trade;
const offer = (s, t, lines) => call("vm_xchg_offer", { ...s.args, p_xchg: t.id, p_offer: lines });
const accept = (s, t, v) => call("vm_xchg_accept", { ...s.args, p_xchg: t.id, p_version: v });
const status = async (s, id) => (await call("vm_xchg_status", { ...s.args, ...(id ? { p_xchg: id } : {}) })).trade;

test("MP-60 a trade moves both offers at once and nothing is made or lost", async () => {
  const [a, b] = await party();
  await give(a, "mat_wood", 30);
  await give(a, "coin_crown", 50);
  await give(b, "mat_flint", 5);
  await give(b, "mat_wood", 95); // b's stack of 99 will fill and spill into a second one
  const before = await total(a, b);
  const t = await open(a, b);
  assert.equal((await status(b)).id, t.id, "the other side sees the request");
  await offer(a, t, [{ uid: await uidOf(a, "mat_wood"), n: 12 }, { uid: await uidOf(a, "coin_crown"), n: 20 }]);
  const o = await offer(b, t, [{ uid: await uidOf(b, "mat_flint"), n: 5 }]);
  assert.deepEqual(o.trade.theirs.map((l) => [l.def, l.n]), [["mat_wood", 12], ["coin_crown", 20]]);
  const first = await accept(a, t, o.trade.version);
  assert.equal(first.trade.state, "open");
  assert.deepEqual(await total(a, b), before, "one acceptance moves nothing");
  assert.equal(count(await items(b), "mat_wood"), 95);
  const done = await accept(b, t, o.trade.version);
  assert.equal(done.ok, true);
  assert.equal(done.trade.state, "done");
  const ia = await items(a), ib = await items(b);
  assert.deepEqual([count(ia, "mat_wood"), count(ia, "coin_crown"), count(ia, "mat_flint")], [18, 30, 5]);
  assert.deepEqual([count(ib, "mat_wood"), count(ib, "coin_crown"), count(ib, "mat_flint")], [107, 20, 0]);
  assert.deepEqual(ib.filter((i) => i.def === "mat_wood").map((i) => i.count).sort((x, y) => y - x), [99, 8], "stacks fill, then spill");
  assert.deepEqual(await total(a, b), before);
  assert.deepEqual(done.items, (await call("vm_character", { ...b.p, p_char: b.c.id })).items);
  const log = (await db.pg.query("select from_char, to_char, def, n from vm_xchg_log where ref = $1 order by id", [t.id])).rows;
  assert.deepEqual(log.map((r) => [r.from_char === a.c.id ? "a" : "b", r.def, r.n]), [["a", "mat_wood", 12], ["a", "coin_crown", 20], ["b", "mat_flint", 5]]);
});

test("MP-60 a replayed or second accept after the trade is done moves nothing more", async () => {
  const [a, b] = await party();
  await give(a, "mat_wood", 10);
  const t = await open(a, b);
  const o = await offer(a, t, [{ uid: await uidOf(a, "mat_wood"), n: 10 }]);
  const answers = await Promise.all([accept(a, t, o.trade.version), accept(b, t, o.trade.version), accept(a, t, o.trade.version), accept(b, t, o.trade.version)]);
  assert.ok(answers.every((r) => r.ok));
  for (let i = 0; i < 3; i++) assert.equal((await accept(i % 2 ? a : b, t, o.trade.version)).trade.state, "done");
  assert.equal(count(await items(a), "mat_wood"), 0);
  assert.equal(count(await items(b), "mat_wood"), 10);
  assert.equal((await db.pg.query("select count(*)::int as n from vm_xchg_log where ref = $1", [t.id])).rows[0].n, 1);
  // and the trade is closed for good
  assert.equal((await offer(a, t, [])).ok, false);
});

test("MP-60 changing an offer clears both acceptances, and an accept of an old version is refused", async () => {
  const [a, b] = await party();
  await give(a, "mat_wood", 10);
  await give(b, "coin_crown", 100);
  const t = await open(a, b);
  await offer(a, t, [{ uid: await uidOf(a, "mat_wood"), n: 10 }]);
  const fair = await offer(b, t, [{ uid: await uidOf(b, "coin_crown"), n: 100 }]);
  assert.equal((await accept(a, t, fair.trade.version)).trade.my_ok, true);
  // b swaps the price for one crown after a accepted: a's acceptance must not carry over
  const bait = await offer(b, t, [{ uid: await uidOf(b, "coin_crown"), n: 1 }]);
  assert.equal(bait.trade.their_ok, false);
  const stale = await accept(b, t, fair.trade.version);
  assert.deepEqual([stale.ok, stale.why], [false, "changed"]);
  const lone = await accept(b, t, bait.trade.version);
  assert.equal(lone.trade.state, "open", "b alone cannot complete it");
  assert.equal(count(await items(a), "mat_wood"), 10);
  assert.equal(count(await items(b), "coin_crown"), 100);
});

test("MP-60 an offered stack spent before the trade completes cancels it, whole", async () => {
  const [a, b] = await party();
  await give(a, "mat_wood", 10);
  await give(b, "mat_flint", 4);
  const before = await total(a, b);
  const t = await open(a, b);
  await offer(a, t, [{ uid: await uidOf(a, "mat_wood"), n: 10 }]);
  const o = await offer(b, t, [{ uid: await uidOf(b, "mat_flint"), n: 4 }]);
  await accept(a, t, o.trade.version);
  await db.pg.query("select vm_take_item($1::uuid, 'mat_wood', 3)", [a.c.id]); // a crafts with it meanwhile
  const r = await accept(b, t, o.trade.version);
  assert.deepEqual([r.ok, r.why, r.trade.state], [false, "items", "cancelled"]);
  assert.equal(count(await items(b), "mat_flint"), 4, "b keeps the flint");
  assert.equal(count(await items(a), "mat_wood"), 7);
  before.mat_wood -= 3;
  assert.deepEqual(await total(a, b), before);
});

test("MP-60 an enchanted piece keeps its enchantment across a trade, as its own row", async () => {
  const [a, b] = await party();
  await give(a, "wpn_iron_sword");
  await give(b, "wpn_iron_sword");
  const uid = await uidOf(a, "wpn_iron_sword");
  await db.pg.query("update vm_items set mod = 'keen' where character_id = $1 and uid = $2", [a.c.id, uid]);
  const t = await open(a, b);
  const o = await offer(a, t, [{ uid, n: 1 }]);
  assert.equal(o.trade.mine[0].mod, "keen");
  await accept(a, t, o.trade.version);
  await accept(b, t, o.trade.version);
  assert.deepEqual((await items(b)).filter((i) => i.def === "wpn_iron_sword").map((i) => i.mod).sort(), ["keen", null].sort());
  assert.equal(count(await items(a), "wpn_iron_sword"), 0);
});

test("MP-60 what may not change hands is refused: soulbound, keys, worn gear, more than held, another's stack, bad shapes", async () => {
  const [a, b] = await party();
  await give(a, "wpn_cookie_blade");
  await give(a, "key_red_collar");
  await give(a, "wpn_iron_sword");
  await give(a, "mat_wood", 5);
  await give(b, "mat_flint", 5);
  await db.pg.query("select vm_equip_def($1::uuid, 'wpn_iron_sword')", [a.c.id]);
  const t = await open(a, b);
  const bad = (lines, re) => assert.rejects(offer(a, t, lines), re);
  await bad([{ uid: await uidOf(a, "wpn_cookie_blade"), n: 1 }], /cannot change hands/);
  await bad([{ uid: await uidOf(a, "key_red_collar"), n: 1 }], /cannot change hands/);
  await bad([{ uid: await uidOf(a, "wpn_iron_sword"), n: 1 }], /off first/);
  const wood = await uidOf(a, "mat_wood");
  await bad([{ uid: wood, n: 6 }], /do not have/);
  await bad([{ uid: wood, n: 0 }], /do not have/);
  await bad([{ uid: wood, n: -1 }], /Bad offer/);
  await bad([{ uid: wood, n: 1.5 }], /Bad offer/);
  await bad([{ uid: wood, n: 2 }, { uid: wood, n: 3 }], /Bad offer/);
  await bad([{ uid: await uidOf(b, "mat_flint") + "x", n: 1 }], /do not have/);
  await bad({ uid: wood, n: 1 }, /Bad offer/);
  await bad(Array.from({ length: 9 }, () => ({ uid: wood, n: 1 })), /at most 8/);
  // a stack worn after it was offered stops the trade
  await give(a, "wpn_iron_axe");
  const axe = await uidOf(a, "wpn_iron_axe");
  const o = await offer(a, t, [{ uid: axe, n: 1 }]);
  await accept(a, t, o.trade.version);
  await call("vm_equip", { ...a.p, p_char: a.c.id, p_uid: axe });
  const r = await accept(b, t, o.trade.version);
  assert.deepEqual([r.ok, r.why], [false, "items"]);
  assert.equal(count(await items(a), "wpn_iron_axe"), 1);
});

test("MP-60 only the two in a trade can touch it, with their own keys", async () => {
  const [a, b, c] = await party(3);
  await give(a, "mat_wood", 5);
  const t = await open(a, b);
  const o = await offer(a, t, [{ uid: await uidOf(a, "mat_wood"), n: 5 }]);
  await assert.rejects(accept(c, t, o.trade.version), /No such trade/);
  await assert.rejects(offer(c, t, []), /No such trade/);
  await assert.rejects(call("vm_xchg_cancel", { ...c.args, p_xchg: t.id }), /No such trade/);
  assert.equal(await status(c, t.id), null);
  await assert.rejects(call("vm_xchg_accept", { ...c.p, p_world: a.w.id, p_char: b.c.id, p_xchg: t.id, p_version: o.trade.version }), /not yours/);
  await assert.rejects(open(a, a), /another player/);
  await assert.rejects(open(c, a), /already trading/);
  await assert.rejects(open(a, c), /already trading/);
  assert.equal((await call("vm_xchg_cancel", { ...b.args, p_xchg: t.id })).trade.state, "cancelled");
  assert.equal((await call("vm_xchg_cancel", { ...b.args, p_xchg: t.id })).trade.state, "cancelled");
  assert.equal((await accept(a, t, o.trade.version)).ok, false);
  assert.equal(count(await items(a), "mat_wood"), 5);
  assert.equal((await open(c, a)).state, "open", "free to trade again once it ended");
});

test("MP-60 trading needs both in reach, awake and present, at the start and at the end", async () => {
  const [a, b] = await party();
  await give(a, "mat_wood", 5);
  await place(b, 40, 0);
  await assert.rejects(open(a, b), /closer/);
  await place(b, 1, 0, "kingdom");
  await assert.rejects(open(a, b), /closer/);
  await place(b, 1, 0);
  await db.exec(`update vm_members set last_seen = now() - interval '60 seconds' where character_id = '${b.c.id}'`);
  await assert.rejects(open(a, b), /not here/);
  await place(b, 1, 0);
  const t = await open(a, b);
  const o = await offer(a, t, [{ uid: await uidOf(a, "mat_wood"), n: 5 }]);
  await accept(a, t, o.trade.version);
  await place(b, 60, 0); // b walks off before accepting
  const r = await accept(b, t, o.trade.version);
  assert.deepEqual([r.ok, r.why, r.trade.state], [false, "far", "cancelled"]);
  assert.equal(count(await items(a), "mat_wood"), 5);
  // a downed player cannot trade
  await place(b, 1, 0);
  await db.exec(`update vm_members set downed_at = now(), down_x = x, down_z = z, down_zone = zone, down_bleed = 60 where character_id = '${b.c.id}'`);
  await assert.rejects(open(a, b), /down/);
});

test("MP-60 the healing limit holds across a trade, counting what is handed away", async () => {
  const [a, b] = await party();
  await give(a, "cons_bandage", 4);
  await give(b, "cons_bandage", 3);
  await give(b, "cons_draught", 1);
  let t = await open(a, b);
  let o = await offer(a, t, [{ uid: await uidOf(a, "cons_bandage"), n: 1 }]);
  await accept(a, t, o.trade.version);
  let r = await accept(b, t, o.trade.version);
  assert.deepEqual([r.ok, r.why], [false, "full"]);
  assert.equal(count(await items(a), "cons_bandage"), 4);
  // a straight swap of one for one is within the limit
  t = await open(a, b);
  await offer(a, t, [{ uid: await uidOf(a, "cons_bandage"), n: 1 }]);
  o = await offer(b, t, [{ uid: await uidOf(b, "cons_draught"), n: 1 }]);
  await accept(a, t, o.trade.version);
  r = await accept(b, t, o.trade.version);
  assert.equal(r.trade.state, "done");
  assert.deepEqual([count(await items(a), "cons_bandage"), count(await items(a), "cons_draught"), count(await items(b), "cons_bandage")], [3, 1, 4]);
});

test("MP-60 a trade lapses after its time, and endless offer changes or requests are stopped", async () => {
  const [a, b, c] = await party(3);
  await give(a, "mat_wood", 5);
  const t = await open(a, b);
  const o = await offer(a, t, [{ uid: await uidOf(a, "mat_wood"), n: 5 }]);
  await db.pg.query("update vm_exchanges set expires_at = now() - interval '1 second' where id = $1", [t.id]);
  assert.equal(await status(a), null);
  assert.equal((await status(a, t.id)).state, "expired");
  assert.equal((await accept(a, t, o.trade.version)).ok, false);
  const t2 = await open(a, c); // the lapsed one does not hold a busy
  await db.pg.query("update vm_exchanges set version = 200 where id = $1", [t2.id]);
  const r = await offer(a, t2, []);
  assert.deepEqual([r.ok, r.trade.state, r.trade.why], [false, "cancelled", "changes"]);
  for (let i = 0; i < 4; i++) await call("vm_xchg_cancel", { ...a.args, p_xchg: (await open(a, b)).id });
  await assert.rejects(open(a, b), /Too many/);
});

test("MP-60 a dropped stack leaves the pack, lies where the server saw the player, and one player gets it", async () => {
  const [a, b, c] = await party(3);
  await give(a, "mat_wood", 20);
  const before = await total(a, b, c);
  const d = await call("vm_drop", { ...a.args, p_uid: await uidOf(a, "mat_wood"), p_n: 8 });
  assert.equal(count(d.items, "mat_wood"), 12);
  assert.deepEqual([d.drop.def, d.drop.count, d.drop.zone, d.drop.x], ["mat_wood", 8, "over", ZONES.over.ox + 0]);
  assert.deepEqual(await total(a, b, c), before);
  const seen = (await call("vm_ground_near", b.args)).ground;
  assert.deepEqual(seen.map((g) => [g.id, g.count, g.mine, g.free_in > 0]), [[d.drop.id, 8, false, true]]);
  // for 30 seconds it is the dropper's alone
  const early = await call("vm_pickup", { ...b.args, p_id: d.drop.id });
  assert.deepEqual([early.ok, early.why], [false, "grace"]);
  await db.pg.query("update vm_ground set dropped_at = now() - interval '31 seconds' where id = $1", [d.drop.id]);
  const grabs = await Promise.all([call("vm_pickup", { ...b.args, p_id: d.drop.id }), call("vm_pickup", { ...c.args, p_id: d.drop.id }), call("vm_pickup", { ...b.args, p_id: d.drop.id })]);
  assert.deepEqual(grabs.map((g) => g.ok), [true, false, false]);
  assert.deepEqual(grabs.slice(1).map((g) => g.why), ["gone", "gone"]);
  assert.equal(count(await items(b), "mat_wood"), 8);
  assert.equal(count(await items(c), "mat_wood"), 0);
  assert.deepEqual(await total(a, b, c), before);
  assert.deepEqual((await call("vm_ground_near", a.args)).ground, []);
  const log = (await db.pg.query("select kind, n from vm_xchg_log where ref = $1 order by id", [d.drop.id])).rows;
  assert.deepEqual(log, [{ kind: "drop", n: 8 }, { kind: "pickup", n: 8 }]);
});

test("co-op pickup transfers one gathered stone once into an occupied backpack", async () => {
  const [a, b] = await party();
  const { rows: [{ stack }] } = await db.pg.query("select stack from vm_item_defs where id = 'mat_stone'");
  // BAG-20: the backpack holds 20 stacks, so B carries 19 full ones and the pickup takes the last slot
  const filled = 19 * stack;
  await give(b, "mat_stone", filled);
  const gathered = await call("vm_gather", { ...a.args, p_node: "stone_0" });
  assert.equal(count(gathered.items, "mat_stone"), 1);
  const before = await total(a, b);
  const dropped = await call("vm_drop", { ...a.args, p_uid: await uidOf(a, "mat_stone"), p_n: 1 });
  assert.deepEqual(await total(a, b), before);
  assert.equal((await call("vm_pickup", { ...b.args, p_id: dropped.drop.id })).why, "grace");
  await db.pg.query("update vm_ground set dropped_at = now() - interval '31 seconds' where id = $1", [dropped.drop.id]);
  const pickup = (s) => call("vm_pickup", { ...s.args, p_id: dropped.drop.id });
  const [got, duplicate] = await Promise.all([pickup(b), pickup(a)]);
  assert.deepEqual(got.got, { def: "mat_stone", count: 1, mod: null });
  assert.equal(count(got.items, "mat_stone"), filled + 1);
  assert.deepEqual([duplicate.ok, duplicate.why], [false, "gone"]);
  assert.equal(count(await items(a), "mat_stone"), 0);
  assert.deepEqual(await total(a, b), before);
});

test("terrain overflow rolls back on failure, survives death and reload, and is claimable once with trading off", async (t) => {
  const [a, b] = await party();
  await give(a, "wpn_copper_pick");
  await db.pg.query("update vm_items set equipped = true where character_id = $1 and def = 'wpn_copper_pick'", [a.c.id]);
  await give(a, "mat_wood");
  const manualDrop = await call("vm_drop", { ...a.args, p_uid: await uidOf(a, "mat_wood"), p_n: 1 });
  const { rows: [{ ddl }] } = await db.pg.query("select pg_get_functiondef('vm_room_for(uuid,text)'::regprocedure) as ddl");
  t.after(async () => {
    await db.pg.exec(ddl);
    await db.pg.exec("update vm_config set value = 'true' where key = 'trading'");
  });
  await db.pg.exec(`
    update vm_config set value = 'false' where key = 'trading';
    create or replace function vm_room_for(p_char uuid, p_def text) returns int
    language sql stable security definer set search_path = public as $$
      select case
        when p_char = '${a.c.id}' and p_def = 'mat_flint' then 0
        when p_char = '${a.c.id}' and p_def = 'mat_stone' then greatest(0, 1 - (
          select coalesce(sum(count), 0)::int from vm_items where character_id = p_char and def = p_def))
        when vm_is_heal(p_def) then greatest(0, vm_heal_cap() - vm_heal_count(p_char))
        else 1000000 end
    $$;
  `);
  await assert.rejects(call("vm_pickup", { ...b.args, p_id: manualDrop.drop.id }), /not open yet/);
  await assert.rejects(call("vm_drop", { ...a.args, p_uid: await uidOf(a, "wpn_copper_pick"), p_n: 1 }), /not open yet/);
  await assert.rejects(open(a, b), /not open yet/);
  const gathered = await call("vm_gather", { ...a.args, p_node: "flint_0" });
  assert.equal(gathered.node.left, 2);
  assert.equal(count(gathered.items, "mat_flint"), 0);
  const ground = (s) => call("vm_ground_near", s.args);
  const flint = (await ground(a)).ground.filter(({ def }) => def === "mat_flint");
  assert.deepEqual(flint.map(({ count }) => count), [1]);
  assert.equal(flint[0].terrain, true);
  assert.equal((await ground(a)).ground.find(({ id }) => id === manualDrop.drop.id)?.terrain, false);
  await assert.rejects(call("vm_gather", { ...a.args, p_node: "flint_0" }), /too fast/);

  const seam = SEAMS.find(({ ore, zone }) => ore === "stone" && zone === "over");
  await place(a, seam.x, seam.z, seam.zone);
  await place(b, seam.x + 1, seam.z, seam.zone);
  const strike = (p_strike) => call("vm_mine", { ...a.args, p_node: seam.id, p_strike });
  assert.equal((await strike(randomUUID())).node.left, 1);
  await db.pg.query("update vm_characters set flags = flags - 'mine_at' where id = $1", [a.c.id]);
  const receipt = randomUUID();
  const before = await total(a, b);
  await db.pg.exec("alter table vm_ground add constraint test_reject_overflow check (count <> 2) not valid");
  try {
    await assert.rejects(strike(receipt), /test_reject_overflow/);
  } finally {
    await db.pg.exec("alter table vm_ground drop constraint test_reject_overflow");
  }
  assert.deepEqual(await total(a, b), before, "rejected pickup insert rolls back bag credit");
  assert.equal((await call("vm_mine", { ...a.args, p_node: null, p_strike: null })).nodes.find(({ id }) => id === seam.id).left, 1);
  const [mined, replay] = await Promise.all([strike(receipt), strike(receipt)]);
  assert.equal(mined.node.left, 0);
  assert.deepEqual(mined.drops, [["mat_stone", 1]]);
  assert.deepEqual(replay.drops, []);
  assert.deepEqual(replay.items, mined.items);
  assert.equal(count(mined.items, "mat_stone"), 1);
  const stone = (await ground(b)).ground.filter(({ def }) => def === "mat_stone");
  assert.deepEqual(stone.map(({ count }) => count), [2]);
  assert.equal((await total(a, b)).mat_stone, 3);
  assert.equal((await call("vm_pickup", { ...b.args, p_id: stone[0].id })).why, "grace");
  assert.deepEqual((await call("vm_died", a.args)).items, mined.items);
  assert.deepEqual((await call("vm_enter", a.args)).character.items, mined.items);
  await db.pg.query("update vm_ground set dropped_at = now() - interval '31 seconds' where id = $1", [stone[0].id]);

  const restored = new PGlite({ loadDataDir: await db.pg.dumpDataDir("gzip") });
  t.after(() => restored.close());
  const restoredCall = async (fn, { p_player, p_secret, p_world, p_char }, id) => {
    const args = [p_player, p_secret, p_world, p_char];
    if (id) args.push(id);
    const { rows: [{ result }] } = await restored.query(`select ${fn}($1, $2, $3, $4${id ? ", $5" : ""}) as result`, args);
    return result;
  };
  const afterReload = await restoredCall("vm_ground_near", b.args);
  assert.equal(afterReload.on, false);
  assert.deepEqual(afterReload.ground.filter(({ def }) => def === "mat_stone").map(({ id, count }) => [id, count]), [[stone[0].id, 2]]);
  const pickup = () => restoredCall("vm_pickup", b.args, stone[0].id);
  const [claimed, duplicate] = await Promise.all([pickup(), pickup()]);
  assert.deepEqual(claimed.got, { def: "mat_stone", count: 2, mod: null });
  assert.equal(count(claimed.items, "mat_stone"), 2);
  assert.deepEqual(duplicate, { ok: false, why: "gone" });
  assert.ok(!(await restoredCall("vm_ground_near", b.args)).ground.some(({ id }) => id === stone[0].id));
});

test("MP-60 the dropper can take it straight back; reach, zone, expiry and the healing limit are the server's", async () => {
  const [a, b] = await party();
  await give(a, "mat_wood", 5);
  await give(a, "cons_bandage", 2);
  await give(b, "cons_bandage", 3);
  const wood = await call("vm_drop", { ...a.args, p_uid: await uidOf(a, "mat_wood"), p_n: 5 });
  const back = await call("vm_pickup", { ...a.args, p_id: wood.drop.id });
  assert.equal(back.ok, true);
  assert.equal(count(back.items, "mat_wood"), 5);
  const band = await call("vm_drop", { ...a.args, p_uid: await uidOf(a, "cons_bandage"), p_n: 2 });
  await db.pg.query("update vm_ground set dropped_at = now() - interval '31 seconds' where id = $1", [band.drop.id]);
  assert.equal((await call("vm_pickup", { ...b.args, p_id: band.drop.id })).why, "full");
  await place(b, 30, 0, "over", 10);
  assert.equal((await call("vm_pickup", { ...b.args, p_id: band.drop.id })).why, "far");
  await place(b, 0, 0, "kingdom");
  assert.equal((await call("vm_pickup", { ...b.args, p_id: band.drop.id })).why, "far");
  assert.deepEqual((await call("vm_ground_near", b.args)).ground, [], "another zone's ground is not listed");
  await db.pg.query("update vm_ground set expires_at = now() - interval '1 second' where id = $1", [band.drop.id]);
  assert.equal((await call("vm_pickup", { ...a.args, p_id: band.drop.id })).why, "gone");
  assert.deepEqual((await call("vm_ground_near", a.args)).ground, []);
});

test("MP-60 dropping refuses what trading refuses, and is capped per player", async () => {
  const [a] = await party(1);
  await give(a, "wpn_cookie_blade");
  await give(a, "key_red_collar");
  await give(a, "wpn_iron_sword");
  await give(a, "mat_wood", 20);
  await db.pg.query("select vm_equip_def($1::uuid, 'wpn_iron_sword')", [a.c.id]);
  const drop = async (def, n = 1) => call("vm_drop", { ...a.args, p_uid: await uidOf(a, def), p_n: n });
  await assert.rejects(drop("wpn_cookie_blade"), /cannot change hands/);
  await assert.rejects(drop("key_red_collar"), /cannot change hands/);
  await assert.rejects(drop("wpn_iron_sword"), /off first/);
  await assert.rejects(drop("mat_wood", 21), /do not have/);
  await assert.rejects(drop("mat_wood", 0), /do not have/);
  await assert.rejects(call("vm_drop", { ...a.args, p_uid: "nope", p_n: 1 }), /do not have/);
  for (let i = 0; i < 12; i++) await drop("mat_wood");
  await assert.rejects(drop("mat_wood"), /Pick up what you dropped/);
  assert.equal(count(await items(a), "mat_wood"), 8);
});

test("solo gather and seam yield above 40 materials go to the ground, with the gather starter exception", async (t) => {
  await db.pg.exec("create table vm_solo_meta (k text primary key, v text not null)");
  t.after(() => db.pg.exec("drop table vm_solo_meta"));
  const [a, b] = await party();
  await give(a, "mat_fibre", 40);
  await give(b, "mat_fibre", 39);
  const gather = () => call("vm_gather", { ...a.args, p_node: "flint_0" });
  const starter = await gather();
  assert.equal(starter.got, 1);
  assert.equal(count(starter.items, "mat_flint"), 1);
  await give(a, "wpn_stone_knife");
  await db.pg.query("update vm_characters set flags = flags - 'gather_at' where id = $1", [a.c.id]);
  const full = await gather();
  assert.equal(full.got, 0);
  assert.equal(full.node.left, starter.node.left - 1);
  const { ground } = await call("vm_ground_near", a.args);
  assert.deepEqual(ground.map(({ def, count, terrain }) => ({ def, count, terrain })), [{ def: "mat_flint", count: 1, terrain: true }]);
  const claim = (id) => call("vm_pickup", { ...a.args, p_id: id });
  assert.equal(count((await claim(ground[0].id)).items, "mat_flint"), 2);
  assert.deepEqual(await claim(ground[0].id), { ok: false, why: "gone" });
  assert.deepEqual((await call("vm_ground_near", b.args)).ground, []);

  await give(b, "wpn_copper_pick");
  await db.pg.query("update vm_items set equipped = true where character_id = $1 and def = 'wpn_copper_pick'", [b.c.id]);
  const seam = SEAMS.find(({ ore, zone }) => ore === "stone" && zone === "over");
  await place(b, seam.x, seam.z, seam.zone);
  const strike = () => call("vm_mine", { ...b.args, p_node: seam.id, p_strike: randomUUID() });
  assert.equal((await strike()).node.left, 1);
  await db.pg.query("update vm_characters set flags = flags - 'mine_at' where id = $1", [b.c.id]);
  const mined = await strike();
  assert.equal(mined.node.left, 0);
  assert.deepEqual(mined.drops, [["mat_stone", 1]]);
  assert.deepEqual((await call("vm_ground_near", b.args)).ground.map(({ def, count }) => [def, count]), [["mat_stone", 2]]);
});

test("MP-60 with the switch off nothing moves, and the status calls say so", async () => {
  const [a, b] = await party();
  await give(a, "mat_wood", 5);
  await db.exec("update vm_config set value = 'false' where key = 'trading'");
  try {
    await assert.rejects(open(a, b), /not open yet/);
    await assert.rejects(call("vm_drop", { ...a.args, p_uid: await uidOf(a, "mat_wood"), p_n: 1 }), /not open yet/);
    assert.deepEqual(await call("vm_xchg_status", a.args), { on: false, trade: null });
    assert.deepEqual(await call("vm_ground_near", a.args), { on: false, ground: [] });
    await db.exec("delete from vm_config where key = 'trading'");
    await assert.rejects(open(a, b), /not open yet/, "off is the default");
  } finally {
    await db.exec("insert into vm_config values ('trading', 'true') on conflict (key) do update set value = excluded.value");
  }
});

test("MP-60 runs twice and leaves the helpers closed to clients", async () => {
  const mig = readFileSync(new URL("./migrations/MP-60_trading.sql", import.meta.url), "utf8");
  try {
    await db.pg.exec(mig);
    await db.pg.exec(mig);
    const internal = ["vm_trading_on", "vm_xchg_blocker", "vm_xchg_check", "vm_xchg_give", "vm_xchg_json", "vm_xchg_lock", "vm_terrain_overflow"];
    for (const fn of internal) await assert.rejects(call(fn, {}), undefined, fn + " is not callable through the API");
    const rls = (await db.pg.query("select relname from pg_class where relname in ('vm_exchanges', 'vm_xchg_log', 'vm_ground') and relrowsecurity order by 1")).rows;
    assert.deepEqual(rls.map((r) => r.relname), ["vm_exchanges", "vm_ground", "vm_xchg_log"]);
  } finally {
    await db.pg.exec(readFileSync(new URL("./migrations/GP-terrain_overflow.sql", import.meta.url), "utf8"));
  }
});
