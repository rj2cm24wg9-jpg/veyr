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
