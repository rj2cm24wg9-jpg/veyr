// P05 prep. Real rules and realm SQL run in memory. Only this fixture adds receipts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eatRawFood } from "../../net/food-save.ts";
import { PLAY_ITEMS, RECIPES } from "../data/items.ts";
import { statsFor } from "../data/progression.ts";
import { drainHunger, foodOf, HUNGER_RESPAWN, hungerEffects, hungerState,
  isRawFood, planEat, readHunger, starveHp } from "../systems/hunger.ts";

let db = new PGlite();
after(() => db.close());
for (const file of ["schema.sql", "seed.sql"]) {
  await db.exec(readFileSync(new URL("../../../server/" + file, import.meta.url), "utf8"));
}

async function character(def: string, n: number) {
  const secret = randomUUID();
  const { rows: [user] } = await db.query<{ player: string; actor: string }>(`
    with auth as (select vm_register($1) player)
    select player,vm_create_character(player,$1,'Ash','{}')->>'id' actor from auth`, [secret]);
  await db.query("select vm_add_item($1,$2,$3)", [user.actor, def, n]);
  const { rows: [stack] } = await db.query<{ uid: string; count: number }>(
    "select uid,count from vm_items where character_id=$1 and def=$2", [user.actor, def]);
  assert.equal(stack.count, n);
  return { ...user, secret, uid: stack.uid, def };
}
type User = Awaited<ReturnType<typeof character>>;
const count = async (u: User) => (await db.query<{ n: number }>(
  "select vm_count($1,$2) n", [u.actor, u.def])).rows[0].n;

test("P05 main | hunger changes regeneration, starvation has a floor and raw food cannot heal", () => {
  assert.equal(readHunger(undefined), 80);
  assert.equal(drainHunger(80, 60, true), 76);
  assert.equal(drainHunger(80, 60, false), 77.5);
  assert.deepEqual([75, 40, 15, 0].map(h => hungerEffects(h).stamRegen), [1.1, 1, 0.85, 0.7]);
  assert.equal(starveHp(100, 100, 0, 300), 25);
  assert.equal(starveHp(0, 100, 0, 10), 0);
  assert.equal(HUNGER_RESPAWN, 50);
  assert.equal(planEat("mat_meat", 100, true, false).ok, false);
  assert.equal(planEat("cons_roast", 100, true, true).ok, true);
});

test("P05 main | four healing cook outputs have no hunger entry", () => {
  const cooked = RECIPES.filter(r => r.station === "cook" && PLAY_ITEMS[r.out].heal > 0);
  assert.deepEqual(cooked.filter(r => !foodOf(r.out)).map(r => r.out).sort(),
    ["cons_bone_broth", "cons_jerky", "cons_marrow_pie", "cons_meat_skewer"]);
  assert.equal(foodOf("cons_roast")?.nourish, 28);
});

test("P05 main | two identical calls debit two servings when the same UID still has stock", async () => {
  for (const def of ["mat_meat", "cons_roast"]) {
    const u = await character(def, 3);
    async function use() {
      if (isRawFood(def)) await db.transaction(tx => eatRawFood(tx, u.actor, def, u.uid));
      else await db.query("select vm_use($1,$2,$3,$4)", [u.player, u.secret, u.actor, u.uid]);
    }
    await use();
    assert.equal(await count(u), 2);
    await use();
    assert.equal(await count(u), 1);
  }
});

// Proposed movement slice. Main's private Game.ts loop isn't imported here.
// Retain free travel and the combat rates, adding a recovery threshold.
const max = statsFor(1).maxStam;
function runner(hu: number) {
  return { hu, stamina: max, delay: 0, exhausted: false, sprinting: false, notices: [] as string[] };
}
type Runner = ReturnType<typeof runner>;
function tick(s: Runner, dt: number, sprint: boolean, combat: boolean, blocking = false) {
  const recovering = Math.max(0, dt - s.delay);
  s.delay = Math.max(0, s.delay - dt);
  s.sprinting = sprint && !blocking && (!combat || (!s.exhausted && s.stamina > 5));
  if (s.sprinting && combat) {
    s.stamina = Math.max(0, s.stamina - 11 * dt);
    s.delay = 0.4;
  } else {
    s.stamina = Math.min(max, s.stamina + recovering * (blocking ? 10 : 32) * hungerEffects(s.hu).stamRegen);
  }
  if (!s.exhausted && s.stamina <= 5) {
    s.exhausted = true;
    s.sprinting = false;
    s.notices.push("exhausted");
  } else if (s.exhausted && s.stamina >= max / 4) {
    s.exhausted = false;
    s.notices.push("ready");
  }
  s.hu = drainHunger(s.hu, dt, combat);
}
function rest(s: Runner, accepted: boolean) {
  if (!accepted) return;
  Object.assign(s, { stamina: max, delay: 0, exhausted: false, sprinting: false });
  s.notices.push("rested");
}

test("P05 proposal | held combat sprint stops once, waits, recovers and resumes at 25%", () => {
  for (const hz of [30, 60, 120]) {
    const s = runner(60);
    let frames = 0;
    while (!s.exhausted && frames < 9 * hz) {
      frames++;
      tick(s, 1 / hz, true, true);
      assert.ok(s.stamina >= 0 && s.stamina <= max);
    }
    assert.ok(Math.abs(frames / hz - (max - 5) / 11) <= 1 / hz);
    assert.deepEqual(s.notices, ["exhausted"]);
    const low = s.stamina;
    assert.ok(low <= 5 && !s.sprinting);
    for (let i = 0; i < Math.floor(0.4 * hz) - 1; i++) tick(s, 1 / hz, true, true);
    assert.equal(s.stamina, low);
    for (let i = 0; i < 2 * hz && s.exhausted; i++) {
      tick(s, 1 / hz, true, true);
      assert.equal(s.sprinting, false);
    }
    assert.ok(s.stamina >= max / 4);
    assert.deepEqual(s.notices, ["exhausted", "ready"]);
    tick(s, 1 / hz, true, true);
    assert.equal(s.sprinting, true);
  }
});

test("P05 proposal | travel is free, blocking and hunger slow recovery, refused rest changes nothing", () => {
  const s = runner(80);
  tick(s, 60, true, false);
  assert.equal(s.stamina, max);
  assert.equal(s.hu, 77.5);
  for (const [hu, expected] of [[80, 35.2], [50, 32], [20, 27.2], [0, 22.4]]) {
    const tired = runner(hu);
    tired.stamina = 0;
    tired.exhausted = true;
    tick(tired, 1, false, false);
    assert.ok(Math.abs(tired.stamina - expected) < 1e-6);
  }
  s.stamina = 0;
  s.exhausted = true;
  tick(s, 1, true, true, true);
  assert.equal(s.stamina, 11);
  const before = structuredClone(s);
  rest(s, false);
  assert.deepEqual(s, before);
  rest(s, true);
  assert.equal(s.stamina, max);
  assert.equal(s.hu, before.hu);
  assert.equal(s.exhausted, false);
});

// Persist fixture-only rows in this private in-memory database so they travel
// in the same compressed dump as vm_items. No hosted or repository migration.
await db.exec(`
  create table p05_meter(actor uuid primary key, hu real check(hu between 0 and 100),
    life int default 1, alive boolean default true);
  create table p05_paid(actor uuid, token uuid, payload jsonb, result jsonb, primary key(actor,token));
`);
async function eater(def: string, n: number, hu: number) {
  const u = await character(def, n);
  await db.query("insert into p05_meter(actor,hu) values($1,$2)", [u.actor, hu]);
  return u;
}
const intent = (u: User) => ({ id: randomUUID(), def: u.def, uid: u.uid, life: 1 });
type Intent = ReturnType<typeof intent>;
async function state(u: User) {
  const { rows: [s] } = await db.query<{ hu: number; hp: number; life: number; paid: number }>(`
    select hu,hp,life,(select count(*)::int from p05_paid where actor=$1) paid
    from p05_meter join vm_characters on id=actor where actor=$1`, [u.actor]);
  const stock = await count(u);
  assert.ok(stock >= 0);
  return { ...s, stock };
}

async function eat(u: User, r: Intent, interrupt = false) {
  return db.transaction(async tx => {
    await tx.query("select vm_own_char($1,$2,$3)", [u.player, u.secret, u.actor]);
    await tx.query("select vm_lock_char($1)", [u.actor]);
    const payload = JSON.stringify([r.def, r.uid, r.life]);
    const { rows: [old] } = await tx.query<{ same: boolean; result: { hu: number; id: string } }>(
      "select payload=$3::jsonb as same,result from p05_paid where actor=$1 and token=$2", [u.actor, r.id, payload]);
    if (old) {
      if (!old.same) throw Error("changed request");
      return old.result;
    }
    const { rows: [s] } = await tx.query<{ hu: number; hurt: boolean; alive: boolean; life: number }>(
      "select hu,hp<max_hp hurt,alive,life from p05_meter join vm_characters on id=actor where actor=$1", [u.actor]);
    if (!s.alive || r.life !== s.life) throw Error("inactive life");
    const { rows: [item] } = await tx.query<{ def: string }>(
      "select def from vm_items where character_id=$1 and uid=$2 and count>0", [u.actor, r.uid]);
    if (item?.def !== r.def) throw Error("missing serving");
    const plan = planEat(r.def, s.hu, s.hurt, PLAY_ITEMS[r.def].heal > 0);
    if (!plan.ok) throw Error(plan.reason);
    if (isRawFood(r.def)) await eatRawFood(tx, u.actor, r.def, r.uid);
    else await tx.query("select vm_use($1,$2,$3,$4)", [u.player, u.secret, u.actor, r.uid]);
    await tx.query("update p05_meter set hu=$2 where actor=$1", [u.actor, plan.hunger]);
    if (interrupt) throw Error("interrupted before receipt");
    const result = { hu: plan.hunger, id: r.id };
    await tx.query("insert into p05_paid values($1,$2,$3,$4)", [u.actor, r.id, payload, JSON.stringify(result)]);
    return result;
  });
}

test("P05 proposal | sprint, rest, eat and reopen the database after a lost acknowledgement", async () => {
  const s = runner(20);
  for (let i = 0; i < 540; i++) tick(s, 1 / 60, true, true);
  assert.ok(s.exhausted);
  rest(s, true);
  assert.deepEqual(s.notices, ["exhausted", "rested"]);
  const u = await eater("cons_roast", 3, Math.round(s.hu * 10) / 10);
  const raw = await eater("mat_meat", 3, 20);
  const { rows: [world] } = await db.query<{ id: string }>(
    "select vm_create_world($1,$2,'Camp')->>'id' id", [u.player, u.secret]);
  const enter = async () => (await db.query<{ session: string }>(
    "select vm_enter($1,$2,$3,$4)->>'session' session", [u.player, u.secret, world.id, u.actor])).rows[0].session;
  const originalSession = await enter();
  const pending = JSON.stringify([intent(u), intent(raw)]);
  const [meal, bite] = JSON.parse(pending);
  const first = await eat(u, meal);
  const second = await eat(raw, bite);
  assert.equal(hungerState(first.hu), "satisfied");
  assert.equal(second.hu, 26);
  const saved = await state(u);
  assert.equal(saved.stock, 2);
  assert.equal(saved.paid, 1);
  assert.ok(Math.abs(saved.hu - 47.4) < 0.001);
  const dump = await db.dumpDataDir("gzip");
  await db.close();
  db = new PGlite({ loadDataDir: dump });
  assert.notEqual(await enter(), originalSession);
  const [retry, rawRetry] = JSON.parse(pending);
  assert.deepEqual(await eat(u, retry), first);
  assert.deepEqual(await eat(raw, rawRetry), second);
  assert.deepEqual(await state(u), saved);
  assert.deepEqual(await state(raw), { hp: 100, hu: 26, life: 1, paid: 1, stock: 2 });
  await assert.rejects(eat(u, { ...retry, uid: "changed" }), /changed request/);
  await assert.rejects(eat({ ...u, secret: randomUUID() }, retry), /Not signed in/);
  assert.deepEqual(await state(u), saved);
});

test("P05 proposal | last serving, duplicate dispatch and independent intentional servings", async () => {
  const u = await eater("mat_meat", 2, 10);
  const r = intent(u);
  const [one, replay] = await Promise.all([eat(u, r), eat(u, r)]);
  assert.deepEqual(one, replay);
  assert.equal(await count(u), 1);
  const race = await Promise.allSettled([eat(u, intent(u)), eat(u, intent(u))]);
  assert.equal(race.filter(x => x.status === "fulfilled").length, 1);
  assert.match(race.find(x => x.status === "rejected")!.reason.message, /missing serving/);
  assert.deepEqual(await eat(u, r), one);
  assert.deepEqual(await state(u), { hp: 100, hu: 22, life: 1, paid: 2, stock: 0 });
});

test("P05 proposal | full refusal and interrupted heal roll back before retry", async () => {
  const u = await eater("cons_roast", 2, 100);
  const full = await state(u);
  await assert.rejects(eat(u, intent(u)), /full/);
  assert.deepEqual(await state(u), full);
  await db.query("update vm_characters set hp=25 where id=$1", [u.actor]);
  const before = await state(u);
  const r = intent(u);
  await assert.rejects(eat(u, r, true), /interrupted before receipt/);
  assert.deepEqual(await state(u), before);
  await eat(u, r);
  await eat(u, r);
  assert.deepEqual(await state(u), { hp: 67, hu: 100, life: 1, paid: 1, stock: 1 });
});

test("P05 proposal | death invalidates unsent food but respawn never repeats a paid meal", async () => {
  for (const hu of [5, 75]) {
    const u = await eater("mat_meat", 3, hu);
    const paid = intent(u), pending = intent(u);
    const receipt = await eat(u, paid);
    await db.query("update p05_meter set alive=false where actor=$1", [u.actor]);
    await assert.rejects(eat(u, pending), /inactive life/);
    await db.query("update p05_meter set alive=true,life=life+1,hu=greatest(hu,$2) where actor=$1",
      [u.actor, HUNGER_RESPAWN]);
    await assert.rejects(eat(u, pending), /inactive life/);
    assert.deepEqual(await eat(u, paid), receipt);
    assert.deepEqual(await state(u), { hp: 100, hu: Math.max(hu + 6, 50), life: 2, paid: 1, stock: 2 });
  }
});
