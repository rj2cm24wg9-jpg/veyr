import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

// Trusted terminal events only. Combat, session validation and eligibility belong upstream.
const db = new PGlite();
before(async () => {
  await db.exec(`
    create temp table realm(w int primary key, cleared int default 0);
    create temp table party(w int, actor text, present boolean default true, alive boolean default true,
      eligible boolean default true, quests jsonb default '{"q_bell":"done","q_cookie":"active","side":4}',
      primary key(w,actor));
    create temp table victory(w int, tier int, event uuid, primary key(w,tier));
    create temp table access_rule(w int, feature text, primary key(w,feature));
    create temp table payout(w int, actor text, tier int, item text, primary key(w,actor,tier));
    create temp table receipt(w int, event uuid, payload jsonb, result text, primary key(w,event));
  `);
});
after(() => db.close());
beforeEach(async () => {
  await db.exec(`
    truncate realm,party,victory,access_rule,payout,receipt;
    insert into realm(w) values(1),(2);
    insert into party(w,actor) values(1,'a'),(1,'b'),(2,'a');
  `);
});

const rows = async (tx, sql, args = []) => (await tx.query(sql, args)).rows;
const blow = (actor = "a", tier = 1) => ({ actor, tier, id: randomUUID() });

function resolve({ actor, tier, id }, w = 1, abort = false) {
  return db.transaction(async tx => {
    const [world] = await rows(tx, "select * from realm where w=$1 for update", [w]);
    const payload = JSON.stringify({ actor, tier });
    const [prior] = await rows(tx,
      "select result,payload=$3::jsonb as matches from receipt where w=$1 and event=$2", [w,id,payload]);
    if (prior) {
      if (!prior.matches) throw Error("event mismatch");
      return prior.result;
    }
    const members = await rows(tx, "select * from party where w=$1 order by actor for update", [w]);
    if (!members.some(m => m.actor === actor && m.present && m.eligible && m.alive)) throw Error("invalid blow");
    if (!Number.isInteger(tier) || tier < 1 || tier > 15 || tier > world.cleared + 1) throw Error("order");
    const fresh = tier === world.cleared + 1;
    if (fresh) {
      await tx.query("insert into victory values($1,$2,$3)", [w,tier,id]);
      await tx.query("update realm set cleared=$2 where w=$1", [w,tier]);
      if (tier === 1) {
        await tx.query(`insert into access_rule values
          ($1,'material:cookie_alloy'),($1,'recipe:cookie_alloy'),($1,'deposit:iron_0'),($1,'deposit:iron_1')`, [w]);
        for (const m of members.filter(m => m.present && m.eligible)) {
          await tx.query("insert into payout values($1,$2,1,'wpn_cookie_pick')", [w,m.actor]);
          await tx.query(`update party set quests=quests || '{"cookie":true}'::jsonb
            where w=$1 and actor=$2`, [w,m.actor]);
        }
      }
    }
    const result = fresh ? "won" : "already cleared";
    await tx.query("insert into receipt values($1,$2,$3,$4)", [w,id,payload,result]);
    if (abort) throw Error("injected rollback");
    return result;
  });
}

// Rebuild an empty client view from committed rows on each read.
async function snapshot(actor, w = 1) {
  const [view] = await rows(db, `select quests, cleared,
    array(select feature from access_rule where w=p.w order by feature) as access,
    array(select item from payout where w=p.w and actor=p.actor) as items
    from party p join realm using(w) where w=$1 and actor=$2 and present`, [w,actor]);
  return view;
}

const access = ["deposit:iron_0","deposit:iron_1","material:cookie_alloy","recipe:cookie_alloy"];
const original = { q_bell: "done", q_cookie: "active", side: 4 };
const won = { cleared: 1, access, items: ["wpn_cookie_pick"], quests: { ...original, cookie: true } };

test("both fighters gain the Cookie exit, preserving active, completed and side quests", async () => {
  const initial = await snapshot("a");
  assert.deepEqual(initial, { cleared: 0, access: [], items: [], quests: original });
  assert.equal(await resolve(blow()), "won");
  for (const actor of ["a","b"]) assert.deepEqual(await snapshot(actor), won);
  assert.deepEqual(await snapshot("a", 2), initial);
});

async function reconnect(actor) {
  await db.query("update party set present=true where w=1 and actor=$1", [actor]);
  return snapshot(actor);
}

test("absent nonparticipant gets realm access on re-entry but no personal loot or quest credit", async () => {
  await db.exec("update party set present=false, eligible=false where w=1 and actor='b'");
  await resolve(blow());
  assert.equal(await snapshot("b"), undefined);
  assert.deepEqual(await reconnect("b"), { cleared: 1, access, items: [], quests: original });
  assert.equal(await resolve(blow()), "already cleared");
  assert.deepEqual((await snapshot("b")).items, []);
});

test("lost acknowledgement survives disconnect, reload and changed-payload attempts", async () => {
  const event = blow();
  assert.deepEqual(await Promise.all([resolve(event), resolve(event)]), ["won","won"]);
  await db.exec("update party set present=false where w=1 and actor='a'");
  assert.deepEqual(await reconnect("a"), won);
  assert.equal(await resolve(event), "won");
  await assert.rejects(resolve({ ...event, tier: 2 }), /event mismatch/);
  await assert.rejects(resolve({ ...event, actor: "b" }), /event mismatch/);
  assert.deepEqual(await snapshot("a"), won);
  assert.equal((await rows(db, "select * from receipt")).length, 1);
  assert.equal(await resolve(event, 2), "won");
});

test("two submitted killing blows and a later repeat produce one victory", async () => {
  const results = await Promise.all([resolve(blow()), resolve(blow("b"))]);
  assert.deepEqual(results.sort(), ["already cleared","won"]);
  assert.equal(await resolve(blow()), "already cleared");
  assert.equal((await rows(db, "select * from victory")).length, 1);
  for (const actor of ["a","b"]) assert.deepEqual(await snapshot(actor), won);
});

const die = () => db.transaction(async tx => {
  await tx.query("select * from realm where w=1 for update");
  await tx.query("update party set alive=false where w=1 and actor='a'");
});

test("death first invalidates a pending blow, a surviving ally can finish for eligible fighters", async () => {
  await die();
  await assert.rejects(resolve(blow()), /invalid blow/);
  assert.deepEqual((await snapshot("a")).access, []);
  assert.equal(await resolve(blow("b")), "won");
  assert.deepEqual(await snapshot("a"), won);
});

test("kill first survives death and replay, a dead actor cannot start a new kill", async () => {
  const event = blow();
  await resolve(event);
  await die();
  assert.equal(await resolve(event), "won");
  await assert.rejects(resolve(blow()), /invalid blow/);
  assert.deepEqual(await snapshot("a"), won);
});

test("abort after receipt rolls back grants, flags, access, victory and retry state", async () => {
  const event = blow();
  const initial = await snapshot("a");
  await assert.rejects(resolve(event, 1, true), /injected rollback/);
  for (const actor of ["a","b"]) assert.deepEqual(await snapshot(actor), initial);
  for (const table of ["receipt","victory"]) assert.deepEqual(await rows(db, "select * from " + table), []);
  assert.equal(await resolve(event), "won");
  assert.deepEqual(await snapshot("b"), won);
});

test("a tool alone cannot bypass the seal, and recipe permission is independent of pick power", async () => {
  async function allowed(feature, power) {
    const view = await snapshot("a");
    return view.access.includes(feature) && (!feature.startsWith("deposit:") || power >= 4);
  }
  for (const feature of access) assert.equal(await allowed(feature, 7), false);
  await resolve(blow());
  for (const feature of access) {
    assert.equal(await allowed(feature, 4), true);
    assert.equal(await allowed(feature, 3), !feature.startsWith("deposit:"));
  }
});

test("strict predecessor chain ends at Stevie without requiring a Stevie reward for entry", async () => {
  for (let tier = 1; tier <= 15; tier++) {
    await assert.rejects(resolve(blow("a", tier + 1)), /order/);
    if (tier === 15) {
      assert.equal((await snapshot("a")).cleared, 14);
      assert.deepEqual((await snapshot("a")).items, ["wpn_cookie_pick"]);
    }
    assert.equal(await resolve(blow("a", tier)), "won");
    assert.equal((await snapshot("a")).cleared, tier);
  }
  assert.equal(await resolve(blow("a", 15)), "already cleared");
});
