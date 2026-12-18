// PROG-01: the level road to 100, and Talents and Mark evidence kept by the realm. Runs the real schema and seed
// in PGlite, as rpc.test.mjs does.
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { openDb } from "./db.mjs";
import { DEVICE_SRC, MARKS, markRank, progressPayload, readRealmMarks, realmCodex } from "../src/game/data/marks.ts";
import { freshCodex } from "../src/game/data/codex.ts";
import { LEVEL_CAP, LEVEL_XP, TOTAL_XP, levelOf, statsFor } from "../src/game/data/progression.ts";
import { TALENTS, TALENT_LEVEL_CAP, cleanTalents, talentPoints } from "../src/game/data/talents.ts";
import { ZONES } from "../src/game/data/zones.ts";

const db = await openDb();
const call = (fn, args) => db.rpc(fn, args);

async function setup(name) {
  // a full UUID: two Math.random fragments can come out under vm_register's 24-character minimum
  const secret = "prog-" + randomUUID();
  const p = { p_player: await call("vm_register", { p_secret: secret }), p_secret: secret };
  const c = await call("vm_create_character", { ...p, p_name: name, p_look: {} });
  const w = await call("vm_create_world", { ...p, p_name: name + "'s world" });
  await call("vm_enter", { ...p, p_world: w.id, p_char: c.id });
  return { p, c, w, me: { ...p, p_char: c.id }, args: { ...p, p_world: w.id, p_char: c.id } };
}
async function setXp(id, xp) {
  await db.exec(`update vm_characters set xp = ${xp} where id = '${id}'`);
  await db.pg.query("select vm_sync_stats($1::uuid)", [id]);
}
const char = (s) => call("vm_character", s.me);
const one = async (sql, params = []) => (await db.pg.query(sql, params)).rows[0];

test("the level road: 100 levels, the first 25 as they always were, 1,261,330 in all", async () => {
  assert.equal(LEVEL_CAP, 100);
  assert.equal(LEVEL_XP.length, 100);
  assert.deepEqual(LEVEL_XP.slice(0, 25), [0, 100, 260, 490, 800, 1200, 1700, 2310, 3040, 3900, 4900, 6050, 7360, 8840, 10500, 12350, 14400, 16660, 19140, 21850, 24800, 28000, 31460, 35190, 39200]);
  assert.equal(LEVEL_XP[99], TOTAL_XP);
  for (let l = 2; l < 100; l++) assert.ok(LEVEL_XP[l] - LEVEL_XP[l - 1] > LEVEL_XP[l - 1] - LEVEL_XP[l - 2], "each level asks more than the last (" + l + ")");
  assert.equal(levelOf(39200), 25);
  assert.equal(levelOf(39200 + 4299), 25);
  assert.equal(levelOf(TOTAL_XP - 1), 99);
  assert.equal(levelOf(TOTAL_XP), 100);
  // the realm's table is the same one
  assert.deepEqual((await one("select value from vm_config where key = 'level_xp'")).value, LEVEL_XP);
  for (const xp of [0, 99, 100, 39199, 39200, 43500, 500000, TOTAL_XP - 1, TOTAL_XP, 2_000_000_000]) {
    assert.equal((await one("select vm_level_of($1) as l", [xp])).l, levelOf(xp), "level at " + xp);
  }
});

test("a level-25 character keeps its level, experience and health; past 25 it grows on", async () => {
  const s = await setup("Veteran");
  await setXp(s.c.id, 39200);
  let c = await char(s);
  assert.deepEqual([c.level, c.xp, c.max_hp, c.xp_lo, c.xp_hi], [25, 39200, statsFor(25).maxHp, 39200, LEVEL_XP[25]]);
  await db.pg.query("select vm_add_xp($1::uuid, $2)", [s.c.id, LEVEL_XP[25] - 39200]);
  c = await char(s);
  assert.deepEqual([c.level, c.max_hp], [26, statsFor(26).maxHp]);
  await setXp(s.c.id, TOTAL_XP + 50000);
  c = await char(s);
  assert.deepEqual([c.level, c.max_hp, c.xp_lo, c.xp_hi], [100, statsFor(100).maxHp, TOTAL_XP, TOTAL_XP]);
});

test("vm_talent spends points the level has, one rank at a time, and refuses the rest", async () => {
  const s = await setup("Learner");
  assert.deepEqual((await char(s)).talents, {});
  await assert.rejects(call("vm_talent", { ...s.me, p_id: "edge" }), /No talent point/);
  await setXp(s.c.id, LEVEL_XP[3]); // level 4: three points
  await assert.rejects(call("vm_talent", { ...s.me, p_id: "nonsense" }), /Unknown talent/);
  let r = await call("vm_talent", { ...s.me, p_id: "edge" });
  assert.deepEqual(r, { talents: { edge: 1 }, free: 2 });
  r = await call("vm_talent", { ...s.me, p_id: "edge" });
  r = await call("vm_talent", { ...s.me, p_id: "hardy" });
  assert.deepEqual(r, { talents: { edge: 2, hardy: 1 }, free: 0 });
  await assert.rejects(call("vm_talent", { ...s.me, p_id: "hardy" }), /No talent point/);
  await setXp(s.c.id, LEVEL_XP[9]);
  await call("vm_talent", { ...s.me, p_id: "edge" });
  await assert.rejects(call("vm_talent", { ...s.me, p_id: "edge" }), /highest rank/);
  assert.deepEqual((await char(s)).talents, { edge: 3, hardy: 1 });
  // someone else's character is not yours to teach
  const other = await setup("Stranger");
  await assert.rejects(call("vm_talent", { ...other.p, p_char: s.c.id, p_id: "eye" }), /not yours/);
});

test("talent points stop at level 25, in the client and in the realm alike", async () => {
  assert.equal(talentPoints(25), 24);
  assert.equal(talentPoints(100), 24);
  assert.ok(TALENTS.reduce((n, t) => n + t.max, 0) > talentPoints(LEVEL_CAP), "more ranks than points: a book is a choice");
  for (const l of [1, 2, 24, 25, 26, 60, 100]) assert.equal((await one("select vm_talent_points($1) as n", [l])).n, talentPoints(l));
  assert.equal((await one("select value from vm_config where key = 'talents'")).value.cap_level, TALENT_LEVEL_CAP);
  const s = await setup("Capped");
  await setXp(s.c.id, TOTAL_XP);
  let free = 24;
  for (const t of TALENTS) for (let i = 0; i < t.max && free > 0; i++, free--) await call("vm_talent", { ...s.me, p_id: t.id });
  // 24 points spent at level 100: a talent with every rank still open is refused all the same
  await assert.rejects(call("vm_talent", { ...s.me, p_id: TALENTS[TALENTS.length - 1].id }), /No talent point/);
  assert.equal(Object.values((await char(s)).talents).reduce((n, v) => n + v, 0), 24);
});

test("vm_talents_clean cleans a book exactly as the client does", async () => {
  const books = [{}, { edge: 3, eye: 3, exec: 3, hardy: 3 }, { edge: 99, wind: -2, nope: 3, hardy: 1.9 }, { wind: 3, feet: 3, fleet: 3, wild: 3, breath: 3, kindle: 3, riposte: 3, bulwark: 3, hardy: 3, exec: 3, eye: 3, edge: 3 }];
  for (const b of books) for (const l of [1, 3, 8, 25, 70]) {
    const got = (await one("select vm_talents_clean($1::jsonb, $2) as b", [JSON.stringify(b), l])).b;
    assert.deepEqual(got, cleanTalents(b, l), JSON.stringify(b) + " at level " + l);
  }
});

test("vm_progress_sync takes the device's record in once: talents rank for rank, counts only upward", async () => {
  const s = await setup("Migrant");
  await setXp(s.c.id, LEVEL_XP[11]); // level 12
  await db.exec(`update vm_characters set kill_counts = '{"wolf": 30, "goblin": 2}'::jsonb, deaths = 4 where id = '${s.c.id}'`);
  const codex = { ...freshCodex(), k: { wolf: 25, goblin: 40, skeleton: 21, boss_cookie: 1, dragon: 500 }, z: ["over", "hunt", "atlantis"], parries: 36, dodges: 12, falls: 2, crafts: 80, tal: { edge: 3, hardy: 3, wind: 3, feet: 3 } };
  const before = await one("select quests, kill_counts, crafts from vm_characters where id = $1", [s.c.id]);
  const c = await call("vm_progress_sync", { ...s.me, p_payload: progressPayload(codex, 4) });
  assert.equal(c.prog_synced, true);
  assert.deepEqual(c.talents, cleanTalents(codex.tal, 12));
  // the realm's own higher wolf count stands; the device's higher goblin count is taken; unknown kinds and zones are dropped
  assert.deepEqual(c.marks, { k: { wolf: 30, goblin: 40, skeleton: 21, boss_cookie: 1 }, parries: 36, dodges: 12, falls: 4, crafts: 0, z: ["hunt", "over"], burns: 0, gathers: 0, arrows: 0 });
  const after = await one("select quests, kill_counts, crafts from vm_characters where id = $1", [s.c.id]);
  assert.deepEqual(after, before, "kill_counts (quest steps) and crafts (Maker's Hands heals) are never raised by a device");
  // the ranks the realm computes are the ranks the client shows for the same evidence
  const x = { c: realmCodex(freshCodex(), readRealmMarks(c.marks)), deaths: c.deaths };
  for (const m of MARKS) {
    assert.equal((await one("select vm_mark_count($1::uuid, $2) as n", [s.c.id, m.id])).n, m.count(x), m.id + " count");
    assert.equal((await one("select vm_mark_rank($1::uuid, $2) as r", [s.c.id, m.id])).r, markRank(m, m.count(x)), m.id + " rank");
  }
  assert.equal((await one("select vm_mark_rank($1::uuid, 'hand') as r", [s.c.id])).r, 2);
  // a second hand-over, however generous, changes nothing
  const again = await call("vm_progress_sync", { ...s.me, p_payload: { tal: { eye: 3 }, k: { wolf: 999999 }, parries: 5000, dodges: 5000, falls: 900, z: Object.keys(ZONES) } });
  assert.deepEqual([again.talents, again.marks], [c.talents, c.marks]);
  // nonsense is taken as nothing
  const t = await setup("Garbage");
  const g = await call("vm_progress_sync", { ...t.me, p_payload: { tal: "x", k: [1, 2], z: "over", parries: "many", dodges: -5, falls: 1e99 } });
  assert.deepEqual([g.talents, g.marks.k, g.marks.parries, g.marks.dodges, g.marks.z], [{}, {}, 0, 0, []]);
  assert.equal(g.marks.falls, 1000000, "a count is capped");
});

test("a book the realm already holds is not replaced by a device's", async () => {
  const s = await setup("Keeper");
  await setXp(s.c.id, LEVEL_XP[5]);
  await call("vm_talent", { ...s.me, p_id: "fleet" });
  const c = await call("vm_progress_sync", { ...s.me, p_payload: { tal: { edge: 3 } } });
  assert.deepEqual(c.talents, { fleet: 1 });
});

test("vm_mark_note counts parries and dodges at a human pace, and a zone only where the realm saw you stand", async () => {
  const s = await setup("Noter");
  let r = await call("vm_mark_note", { ...s.args, p_what: "parry" });
  assert.deepEqual([r.ok, r.marks.parries], [true, 1]);
  r = await call("vm_mark_note", { ...s.args, p_what: "dodge" });
  assert.deepEqual([r.ok, r.marks.parries, r.marks.dodges], [false, 1, 0], "a second note inside 0.4 s is not counted");
  await db.exec(`update vm_characters set mark_note_at = now() - interval '1 second' where id = '${s.c.id}'`);
  r = await call("vm_mark_note", { ...s.args, p_what: "dodge" });
  assert.deepEqual([r.ok, r.marks.dodges], [true, 1]);
  await assert.rejects(call("vm_mark_note", { ...s.args, p_what: "kill" }), /Unknown mark note/);
  // no saved position yet: no zone
  r = await call("vm_mark_note", { ...s.args, p_what: "zone" });
  assert.deepEqual([r.ok, r.marks.z], [false, []]);
  await db.exec(`update vm_members set zone = 'hunt', x = ${ZONES.hunt.ox}, z = 0, pos_at = now(), last_seen = now() where character_id = '${s.c.id}'`);
  r = await call("vm_mark_note", { ...s.args, p_what: "zone" });
  assert.deepEqual([r.ok, r.marks.z], [true, ["hunt"]]);
  r = await call("vm_mark_note", { ...s.args, p_what: "zone" });
  assert.deepEqual([r.ok, r.marks.z], [false, ["hunt"]], "a zone counts once");
  // a member who has not been seen for a minute is not parrying anything
  await db.exec(`update vm_members set last_seen = now() - interval '5 minutes' where character_id = '${s.c.id}'`);
  await db.exec(`update vm_characters set mark_note_at = null where id = '${s.c.id}'`);
  r = await call("vm_mark_note", { ...s.args, p_what: "parry" });
  assert.equal(r.ok, false);
  // only in a world you are in
  const other = await setup("Elsewhere");
  await assert.rejects(call("vm_mark_note", { ...s.me, p_world: other.w.id, p_what: "parry" }), /Not in this world/);
});

test("the realm's own kills and falls feed the Marks without the client saying anything", async () => {
  const s = await setup("Hunter");
  await db.exec(`update vm_characters set kill_counts = '{"wolf": 15, "boar": 5, "skeleton": 3}'::jsonb, deaths = 3, crafts = 8 where id = '${s.c.id}'`);
  await db.exec(`insert into vm_grants (world_id, boss, character_id) values ('${s.w.id}', 'cookie', '${s.c.id}')`);
  const rank = async (m) => (await one("select vm_mark_rank($1::uuid, $2) as r", [s.c.id, m])).r;
  assert.deepEqual([await rank("beast"), await rank("grave"), await rank("buried"), await rank("warden"), await rank("maker"), await rank("way")], [1, 0, 1, 1, 1, 0]);
  const c = await char(s);
  assert.equal(c.marks.k.boss_cookie, 1);
  assert.equal(c.marks.falls, 3);
});

test("the seeded Mark sources are the client's Marks", async () => {
  const cfg = (await one("select value from vm_config where key = 'marks'")).value;
  // MARKS-02: no Mark is left to the device alone; the realm is seeded with every one
  assert.deepEqual(DEVICE_SRC, []);
  const kept = MARKS.filter((m) => !DEVICE_SRC.includes(m.src));
  assert.equal(kept.length, MARKS.length);
  assert.deepEqual(Object.keys(cfg).sort(), kept.map((m) => m.id).sort());
  for (const m of kept) assert.deepEqual(cfg[m.id].at, m.at);
});

test("PROG-01 migration brings a realm from before it up to date, twice over, losing nothing", async () => {
  const { readFileSync } = await import("node:fs");
  const { PGlite } = await import("@electric-sql/pglite");
  const sql = readFileSync(new URL("./migrations/PROG-01_levels_talents_marks.sql", import.meta.url), "utf8");
  const old = new PGlite();
  // a realm as it stood before PROG-01: today's schema with the PROG-01 parts and the new config rows taken out
  await old.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  await old.exec(readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
  await old.exec(`
    drop function vm_talent(uuid, text, uuid, text); drop function vm_mark_note(uuid, text, uuid, uuid, text); drop function vm_progress_sync(uuid, text, uuid, jsonb);
    delete from vm_config where key in ('talents', 'marks');
    update vm_config set value = (select jsonb_agg(v order by o) from jsonb_array_elements(value) with ordinality t(v, o) where o <= 25) where key = 'level_xp';`);
  const secret = "old-realm-secret-0123456789";
  const pid = (await old.query("select vm_register($1) as r", [secret])).rows[0].r;
  const cid = (await old.query("select vm_create_character($1, $2, 'Old', '{}') as r", [pid, secret])).rows[0].r.id;
  await old.exec(`update vm_characters set xp = 60000, kill_counts = '{"wolf": 22}'::jsonb where id = '${cid}'; select vm_sync_stats('${cid}');`);
  assert.equal((await old.query("select vm_level_of(xp) as l from vm_characters where id = $1", [cid])).rows[0].l, 25, "capped at 25 before");
  await old.exec(sql);
  await old.exec(sql);
  const c = (await old.query("select vm_character($1, $2, $3) as r", [pid, secret, cid])).rows[0].r;
  assert.equal(c.xp, 60000);
  assert.equal(c.level, levelOf(60000));
  assert.ok(c.level > 25);
  assert.equal(c.max_hp, statsFor(c.level).maxHp);
  assert.equal(c.marks.k.wolf, 22);
  const t = (await old.query("select vm_talent($1, $2, $3, 'edge') as r", [pid, secret, cid])).rows[0].r;
  assert.deepEqual(t.talents, { edge: 1 });
  await old.close();
});

// ---------------------------------------------------------------- MARKS-02: Ember-Touched, Trail-Counted, Deadeye
const rankOf = async (id, m) => (await one("select vm_mark_rank($1::uuid, $2) as r", [id, m])).r;

test("MARKS-02: vm_mark_note counts burns and arrows, each at most once every 0.3 s, without crowding a parry", async () => {
  const s = await setup("Archer");
  let r = await call("vm_mark_note", { ...s.args, p_what: "arrow" });
  assert.deepEqual([r.ok, r.marks.arrows], [true, 1]);
  r = await call("vm_mark_note", { ...s.args, p_what: "arrow" });
  assert.deepEqual([r.ok, r.marks.arrows], [false, 1], "a second arrow inside 0.3 s is not counted");
  // other kinds keep their own clocks
  r = await call("vm_mark_note", { ...s.args, p_what: "burn" });
  assert.deepEqual([r.ok, r.marks.burns], [true, 1]);
  r = await call("vm_mark_note", { ...s.args, p_what: "parry" });
  assert.deepEqual([r.ok, r.marks.parries], [true, 1]);
  await db.exec(`update vm_characters set marks = jsonb_set(marks, '{t,arrow}', to_jsonb(now() - interval '1 second')) where id = '${s.c.id}'`);
  r = await call("vm_mark_note", { ...s.args, p_what: "arrow" });
  assert.deepEqual([r.ok, r.marks.arrows], [true, 2]);
  // the note times are kept by the realm, never shown as evidence
  assert.equal(r.marks.t, undefined);
  // Deadeye's rank is the realm's, from its own count
  const deadeye = MARKS.find((m) => m.id === "deadeye");
  await db.exec(`update vm_characters set marks = marks || '{"arrows": ${deadeye.at[0]}}'::jsonb where id = '${s.c.id}'`);
  assert.equal(await rankOf(s.c.id, "deadeye"), 1);
  // a member who has not been seen for a minute is not loosing arrows
  await db.exec(`update vm_members set last_seen = now() - interval '5 minutes' where character_id = '${s.c.id}'`);
  await db.exec(`update vm_characters set marks = marks - 't' where id = '${s.c.id}'`);
  r = await call("vm_mark_note", { ...s.args, p_what: "burn" });
  assert.deepEqual([r.ok, r.marks.burns], [false, 1]);
});

test("MARKS-02: the realm counts a gather toward Trail-Counted only once per gather it granted", async () => {
  const s = await setup("Forager");
  await call("vm_heartbeat", { ...s.args, p_x: 1.5, p_z: -22, p_yaw: 0, p_zone: "over", p_hp: 90, p_play: 1 });
  // no gather granted: nothing to count, however often the client says so
  let r = await call("vm_mark_note", { ...s.args, p_what: "gather" });
  assert.deepEqual([r.ok, r.marks.gathers], [false, 0]);
  await call("vm_gather", { ...s.args, p_node: "flint_0" });
  r = await call("vm_mark_note", { ...s.args, p_what: "gather" });
  assert.deepEqual([r.ok, r.marks.gathers], [true, 1]);
  r = await call("vm_mark_note", { ...s.args, p_what: "gather" });
  assert.deepEqual([r.ok, r.marks.gathers], [false, 1], "one gather counts once");
  await assert.rejects(call("vm_gather", { ...s.args, p_node: "flint_0" }), /too fast/);
  r = await call("vm_mark_note", { ...s.args, p_what: "gather" });
  assert.deepEqual([r.ok, r.marks.gathers], [false, 1], "a refused gather is not counted");
  await db.exec(`update vm_characters set flags = flags - 'gather_at' where id = '${s.c.id}'`);
  await call("vm_gather", { ...s.args, p_node: "flint_0" });
  r = await call("vm_mark_note", { ...s.args, p_what: "gather" });
  assert.deepEqual([r.ok, r.marks.gathers], [true, 2]);
  // a grant long past is not counted late
  await db.exec(`update vm_characters set flags = flags || jsonb_build_object('gather_at', now() - interval '1 minute'), marks = marks - 't' where id = '${s.c.id}'`);
  r = await call("vm_mark_note", { ...s.args, p_what: "gather" });
  assert.deepEqual([r.ok, r.marks.gathers], [false, 2]);
  const trail = MARKS.find((m) => m.id === "trail");
  await db.exec(`update vm_characters set marks = marks || '{"gathers": ${trail.at[1]}}'::jsonb where id = '${s.c.id}'`);
  assert.equal(await rankOf(s.c.id, "trail"), 2);
});

test("MARKS-02: a character synced before it hands its burns, gathers and arrows over once, and nothing else", async () => {
  const s = await setup("Early");
  // as PROG-01 left it: synced, with no device-only counts taken
  await db.exec(`update vm_characters set prog_synced = true, marks = '{"parries": 4, "gathers": 9}'::jsonb where id = '${s.c.id}'`);
  assert.equal((await char(s)).prog_synced, false, "the client is asked to hand the new counts over");
  // an older client's payload, without the new counts, is not taken as the hand-over
  let c = await call("vm_progress_sync", { ...s.me, p_payload: { parries: 500 } });
  assert.deepEqual([c.prog_synced, c.marks.parries], [false, 4]);
  const codex = { ...freshCodex(), parries: 900, em: 70, ga: 5, bo: 45 };
  c = await call("vm_progress_sync", { ...s.me, p_payload: progressPayload(codex, 0) });
  assert.equal(c.prog_synced, true);
  // the device's higher burns and arrows are taken; the realm's own higher gathers stand; parries are not raised
  assert.deepEqual([c.marks.burns, c.marks.gathers, c.marks.arrows, c.marks.parries], [70, 9, 45, 4]);
  assert.equal(await rankOf(s.c.id, "ember"), 2);
  assert.equal(await rankOf(s.c.id, "deadeye"), 1);
  // and only once
  const again = await call("vm_progress_sync", { ...s.me, p_payload: { burns: 99999, gathers: 99999, arrows: 99999 } });
  assert.deepEqual(again.marks, c.marks);
  // the client reads the same ranks off the realm's answer
  const x = { c: realmCodex(codex, readRealmMarks(c.marks)), deaths: 0 };
  for (const id of ["ember", "trail", "deadeye"]) {
    const m = MARKS.find((mk) => mk.id === id);
    assert.equal(markRank(m, m.count(x)), await rankOf(s.c.id, id), id);
  }
});

test("MARKS-02: a realm answer without the new counts leaves the device's own to stand", () => {
  const codex = { ...freshCodex(), em: 20, ga: 50, bo: 41 };
  const older = readRealmMarks({ k: {}, parries: 0, dodges: 0, falls: 0, crafts: 0, z: [] });
  assert.deepEqual([older.burns, older.gathers, older.arrows], [undefined, undefined, undefined]);
  const c = realmCodex(codex, older);
  assert.deepEqual([c.em, c.ga, c.bo], [20, 50, 41]);
  const newer = realmCodex(codex, readRealmMarks({ k: {}, parries: 0, dodges: 0, falls: 0, crafts: 0, z: [], burns: 3, gathers: 0, arrows: 7 }));
  assert.deepEqual([newer.em, newer.ga, newer.bo], [3, 0, 7]);
});

test("MARKS-02 migration brings a PROG-01 realm up to date, twice over, losing nothing", async () => {
  const { readFileSync } = await import("node:fs");
  const { PGlite } = await import("@electric-sql/pglite");
  const sql = readFileSync(new URL("./migrations/MARKS-02_realm_marks.sql", import.meta.url), "utf8");
  const old = new PGlite();
  await old.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  await old.exec(readFileSync(new URL("./seed.sql", import.meta.url), "utf8"));
  // as a PROG-01 realm stood: no config for the three Marks, and a synced character with evidence
  await old.exec(`update vm_config set value = value - 'ember' - 'trail' - 'deadeye' where key = 'marks'`);
  const secret = "old-realm-secret-marks02-xyz";
  const pid = (await old.query("select vm_register($1) as r", [secret])).rows[0].r;
  const cid = (await old.query("select vm_create_character($1, $2, 'Old', '{}') as r", [pid, secret])).rows[0].r.id;
  await old.exec(`update vm_characters set prog_synced = true, talents = '{"edge": 1}'::jsonb, xp = 800,
    marks = '{"parries": 12, "z": ["over"]}'::jsonb, kill_counts = '{"wolf": 22}'::jsonb where id = '${cid}'`);
  await old.exec(sql);
  await old.exec(sql);
  const cfg = (await old.query("select value from vm_config where key = 'marks'")).rows[0].value;
  assert.deepEqual(Object.keys(cfg).sort(), MARKS.map((m) => m.id).sort());
  const c = (await old.query("select vm_character($1, $2, $3) as r", [pid, secret, cid])).rows[0].r;
  assert.deepEqual([c.talents, c.marks.parries, c.marks.z, c.marks.k.wolf, c.marks.burns], [{ edge: 1 }, 12, ["over"], 22, 0]);
  assert.equal(c.prog_synced, false, "the device is asked for its burns, gathers and arrows");
  await old.close();
});
