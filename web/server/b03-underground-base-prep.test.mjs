// Synthetic integer cell addresses only. PGlite queues submissions on one connection.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { openDb } from "./db.mjs";

const { pg, rpc } = await openDb();
after(() => pg.close());
const rows = async (sql, args) => (await pg.query(sql, args)).rows;

await pg.exec(`
create temp table bases (
  w uuid primary key, holder uuid not null, guest uuid, shared boolean default true
);
create temp table underground (
  w uuid, k int, primary key(w,k),
  claimed boolean not null, protected boolean not null,
  state text not null check(state in ('solid','void','placed','natural_air','reserve')),
  dug boolean not null default false,
  resource text not null check(resource in ('common','rare','terrain')),
  available boolean not null default false,
  version int not null default 0
);
create temp table clocks(w uuid primary key, seq bigint default 0);
create temp table events(w uuid, seq bigint, changes jsonb not null, primary key(w,seq));
create temp table receipts(w uuid, actor uuid, token uuid, body jsonb not null, result jsonb not null,
  primary key(w,actor,token));

create function pg_temp.publish(world uuid, targets int[]) returns bigint language plpgsql as $$
declare n bigint;
begin
  update clocks set seq=seq+1 where w=world returning seq into strict n;
  insert into events select world,n,jsonb_agg(to_jsonb(c) order by k)
    from underground c where w=world and k=any(targets);
  return n;
end $$;

-- Elapsed seconds are supplied by the test clock only. Reserve is an explicit
-- generator refill slot, never produced by excavation or natural cave air.
create function pg_temp.renew(world uuid, elapsed int) returns int[] language plpgsql as $$
declare changed int[];
begin
  perform 1 from vm_worlds where id=world and not deleted for update;
  if not found then raise exception 'missing world'; end if;
  perform 1 from bases where w=world for update;
  perform 1 from underground where w=world order by k for update;
  with restored as (
    update underground set available=true, state='solid', version=version+1
    where w=world and not claimed and not protected and not dug and not available
      and ((resource='terrain' and state='reserve') or (resource<>'terrain' and state='solid'))
      and elapsed >= case resource when 'rare' then 900 else 150 end
    returning k
  ) select array_agg(k order by k) into changed from restored;
  if changed is not null then perform pg_temp.publish(world,changed); end if;
  return coalesce(changed,'{}');
end $$;
`);

async function character(p_name) {
  const p_secret = randomUUID();
  const auth = { p_secret, p_player: await rpc("vm_register", { p_secret }) };
  const { id } = await rpc("vm_create_character", { ...auth, p_name, p_look: {} });
  return { ...auth, p_char: id };
}

async function setup() {
  const owner = await character("Ash");
  const { p_player, p_secret } = owner;
  const { id: w, code } = await rpc("vm_create_world", { p_player, p_secret, p_name: "Below" });
  const { session } = await rpc("vm_enter", { ...owner, p_world: w });
  const a = { ...owner, w, session };
  async function join(name) {
    const auth = await character(name);
    const { session } = await rpc("vm_join", { ...auth, p_code: code });
    return { ...auth, session, w };
  }
  const b = await join("Birch");
  const c = await join("Cedar");
  await rows("insert into bases(w,holder,guest) values($1,$2,$3)", [w, a.p_char, b.p_char]);
  await rows("insert into clocks(w) values($1)", [w]);
  // 1..3 shared base, 4 protected inside, 5..7 open tunnel, 8 protected outside.
  await rows(`insert into underground(w,k,claimed,protected,state,resource,available)
    select $1,k,k<=4,k in (4,8),'solid','terrain',true from generate_series(1,8) k`, [w]);
  return { w, a, b, c };
}

const cells = w => rows("select * from underground where w=$1 order by k", [w]);
const renew = async (w, elapsed) => (await rows("select pg_temp.renew($1,$2) as keys", [w, elapsed]))[0].keys;
const events = (w, mark) => rows("select seq::int,changes from events where w=$1 and seq>$2 order by seq", [w, mark]);

test("B03 common, rare and reserve renewal excludes claims, protection, tunnels, backfill and natural air", async () => {
  const { w } = await setup();
  const eligible = [];
  let k = 10;
  for (const resource of ["common", "rare", "terrain"]) {
    const host = resource === "terrain" ? "reserve" : "solid";
    eligible.push(k);
    for (const [state, claimed, protectedSite, dug] of [
      [host, false, false, false], [host, true, false, false], [host, false, true, false],
      [host, false, false, true], ["void", false, false, true], ["placed", false, false, false],
      ["natural_air", false, false, false],
    ]) {
      await rows("insert into underground(w,k,claimed,protected,state,dug,resource) values($1,$2,$3,$4,$5,$6,$7)",
        [w, k++, claimed, protectedSite, state, dug, resource]);
    }
  }
  const before = await cells(w);
  assert.deepEqual(await renew(w, 149), []);
  assert.deepEqual(await renew(w, 150), [eligible[0], eligible[2]]);
  assert.deepEqual(await renew(w, 899), []);
  assert.deepEqual(await renew(w, 900), [eligible[1]]);
  assert.deepEqual(await renew(w, 1000000), []);
  assert.deepEqual(await cells(w), before.map(cell => eligible.includes(cell.k)
    ? { ...cell, available: true, state: "solid", version: 1 } : cell));
  assert.deepEqual((await events(w, 0)).map(e => e.seq), [1, 2]);
});
