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

await pg.exec(`
create function pg_temp.dig(world uuid, player uuid, secret text, who uuid, sid uuid,
  token_id uuid, targets int[], expected jsonb) returns jsonb language plpgsql as $$
declare m vm_members; base bases; keys int[]; body_in jsonb; prior receipts;
  current_versions jsonb; n bigint; answer jsonb; amount int;
begin
  perform vm_own_char(player,secret,who);
  perform 1 from vm_worlds where id=world and not deleted for update;
  if not found then raise exception 'missing world'; end if;
  select * into m from vm_members where world_id=world and character_id=who and left_at is null for update;
  if not found or m.player_id is distinct from player then raise exception 'non-member'; end if;
  if sid is null or m.session is distinct from sid or m.last_seen <= clock_timestamp()-interval '40 seconds'
    then raise exception 'expired session'; end if;
  select * into strict base from bases where w=world for update;
  select array_agg(distinct k order by k) into keys from unnest(targets) k;
  amount := cardinality(keys);
  if token_id is null or keys is null or amount <> cardinality(targets)
     or amount <> (select count(*) from underground where w=world and k=any(keys))
    then raise exception 'invalid targets'; end if;
  if exists(select from underground where w=world and k=any(keys) and protected)
    then raise exception 'protected site'; end if;
  if base.holder <> who and (not base.shared or base.guest is distinct from who)
     and exists(select from underground where w=world and k=any(keys) and claimed)
    then raise exception 'claim denied'; end if;

  perform vm_lock_char(who);
  body_in := jsonb_build_array('dig',keys,expected);
  select * into prior from receipts where w=world and actor=who and token=token_id;
  if found then
    if prior.body <> body_in then raise exception 'changed payload'; end if;
    return prior.result;
  end if;
  perform 1 from underground where w=world and k=any(keys) order by k for update;
  select jsonb_object_agg(k,version) into current_versions from underground where w=world and k=any(keys);
  if expected is distinct from current_versions then raise exception 'version conflict'; end if;
  if exists(select from underground where w=world and k=any(keys) and (state<>'solid' or not available or dug))
    then raise exception 'not mineable'; end if;
  update underground set state='void',dug=true,available=false,version=version+1 where w=world and k=any(keys);
  -- One synthetic stone unit per removed solid. No ore economy or geometry here.
  if vm_add_item(who,'mat_stone',amount) <> amount then raise exception 'short credit'; end if;
  n := pg_temp.publish(world,keys);
  answer := jsonb_build_object('seq',n,'cells',keys,'yield',amount);
  insert into receipts values(world,who,token_id,body_in,answer);
  return answer;
end $$;
`);

const edit = (keys, version = 0) => ({
  id: randomUUID(), keys, versions: Object.fromEntries(keys.map(k => [k, version])),
});
async function dig(u, request) {
  const { w, p_player, p_secret, p_char, session } = u;
  return (await rows("select pg_temp.dig($1,$2,$3,$4,$5,$6,$7,$8) result",
    [w, p_player, p_secret, p_char, session, request.id, request.keys, JSON.stringify(request.versions)]))[0].result;
}

async function snapshot({ w, a, b, c }) {
  const [meta] = await rows(`select seq::int, vm_count($2,'mat_stone') ash, vm_count($3,'mat_stone') birch,
    vm_count($4,'mat_stone') cedar, (select count(*)::int from receipts where w=$1) paid
    from clocks where w=$1`, [w, a.p_char, b.p_char, c.p_char]);
  const view = await cells(w);
  assert.equal(meta.ash + meta.birch + meta.cedar, view.filter(cell => cell.dug).length);
  const log = await events(w, 0);
  assert.deepEqual(log.map(e => e.seq), Array.from({ length: meta.seq }, (_, i) => i + 1));
  return { ...meta, view, log };
}

test("B03 claim boundary checks every cell and protected sites override all roles", async () => {
  const group = await setup();
  const { w, a, b, c } = group;
  const before = await snapshot(group);
  for (const u of [a, b, c]) {
    for (const site of [4, 8]) await assert.rejects(dig(u, edit([5, site])), /protected site/);
  }
  await assert.rejects(dig(c, edit([5, 1])), /claim denied/);
  await assert.rejects(dig(a, edit([1, 1])), /invalid targets/);
  await assert.rejects(dig(a, edit([1, 99])), /invalid targets/);
  await rows("update bases set shared=false where w=$1", [w]);
  await assert.rejects(dig(b, edit([1])), /claim denied/);
  assert.deepEqual(await snapshot(group), before);
  await dig(a, edit([1]));
  await rows("update bases set shared=true where w=$1", [w]);
  await dig(b, edit([2]));
  await dig(c, edit([5]));
  const saved = await snapshot(group);
  assert.deepEqual([saved.ash, saved.birch, saved.cedar], [1, 1, 1]);
});

test("B03 revoked and expired members lose access to pending edits and prior receipts", async () => {
  const group = await setup();
  const { w, a, b } = group;
  const prior = edit([1]);
  const pending = edit([2]);
  await dig(b, prior);
  const saved = await snapshot(group);
  await rows("update bases set guest=null where w=$1", [w]);
  for (const r of [prior, pending]) await assert.rejects(dig(b, r), /claim denied/);
  await rows("update vm_members set last_seen=now()-interval '41 seconds' where character_id=$1", [a.p_char]);
  await assert.rejects(dig(a, pending), /expired session/);
  assert.deepEqual(await snapshot(group), saved);
});

test("B03 duplicate tunnel request pays once and binds footprint and versions", async () => {
  const group = await setup();
  const r = edit([3, 2]);
  const [first, replay] = await Promise.all([dig(group.a, r), dig(group.a, { ...r, keys: [2, 3] })]);
  assert.deepEqual(first, { seq: 1, cells: [2, 3], yield: 2 });
  assert.deepEqual(replay, first);
  for (const changed of [edit([1]), edit([2, 3], 1)]) {
    await assert.rejects(dig(group.a, { ...changed, id: r.id }), /changed payload/);
  }
  await assert.rejects(dig(group.a, edit([2], 1)), /not mineable/);
  const s = await snapshot(group);
  assert.deepEqual([s.ash, s.seq, s.paid], [2, 1, 1]);
});

for (const [name, left, right] of [
  ["same cell", [1], [1]],
  ["overlapping tunnels", [1, 2], [3, 2]],
]) {
  test("B03 simultaneous " + name + " commit exactly one complete footprint", async () => {
    const group = await setup();
    const race = await Promise.allSettled([dig(group.a, edit(left)), dig(group.b, edit(right))]);
    assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
    assert.match(race.find(r => r.status === "rejected").reason.message, /version conflict/);
    const winner = race[0].status === "fulfilled" ? left : right;
    const s = await snapshot(group);
    assert.deepEqual(s.view.filter(cell => cell.dug).map(cell => cell.k), [...winner].sort());
    assert.deepEqual([s.ash, s.birch], winner === left ? [left.length, 0] : [0, right.length]);
    assert.equal(s.paid, 1);
    assert.equal(s.seq, 1);
  });
}

test("B03 late receipt failure rolls back inventory, cells, versions, delta and clock", async () => {
  const group = await setup();
  const pending = edit([1, 2, 3]);
  const before = await snapshot(group);
  await pg.exec("alter table receipts add constraint reject_receipt check(false) not valid");
  try {
    await assert.rejects(dig(group.a, pending), /reject_receipt/);
  } finally {
    await pg.exec("alter table receipts drop constraint reject_receipt");
  }
  assert.deepEqual(await snapshot(group), before);
  assert.equal((await dig(group.a, pending)).seq, 1);
  assert.equal((await snapshot(group)).ash, 3);
});

test("B03 reload a serialized base and tunnel, resume missed deltas and reconcile a lost ack", async () => {
  const group = await setup();
  const { w, a, b } = group;
  const pending = JSON.stringify(edit([1, 2]));
  const lost = await dig(b, JSON.parse(pending));
  await dig(a, edit([5, 6]));
  const saved = await snapshot(group);
  const checkpoint = JSON.stringify({ view: saved.view, watermark: saved.seq });
  // Restore the cell projection from JSON. Auth, receipts and inventory remain
  // on the same connection. This is not a database restart.
  await pg.transaction(async tx => {
    await tx.query("delete from underground where w=$1", [w]);
    await tx.query("insert into underground select * from jsonb_populate_recordset(null::underground,$1::jsonb->'view')",
      [checkpoint]);
  });
  assert.deepEqual(await snapshot(group), saved);
  await rows("update vm_members set last_seen=now()-interval '41 seconds' where character_id=$1", [b.p_char]);
  await dig(a, edit([3]));
  await dig(a, edit([7]));
  assert.deepEqual(await renew(w, 1000000), []);
  const { session, w: world, ...auth } = b;
  const fresh = await rpc("vm_enter", { ...auth, p_world: world });
  assert.notEqual(fresh.session, session);
  await assert.rejects(dig(b, JSON.parse(pending)), /expired session/);
  assert.deepEqual(await dig({ ...b, session: fresh.session }, JSON.parse(pending)), lost);
  const client = JSON.parse(checkpoint);
  const apply = event => {
    if (event.seq <= client.watermark) return;
    assert.equal(event.seq, client.watermark + 1);
    for (const cell of event.changes) client.view[client.view.findIndex(old => old.k === cell.k)] = cell;
    client.watermark = event.seq;
  };
  const [latest] = await events(w, 3);
  assert.equal(latest.seq, client.watermark + 2);
  (await events(w, client.watermark)).forEach(apply);
  apply(latest);
  const current = await snapshot(group);
  assert.deepEqual(client.view, current.view);
  assert.deepEqual(current.view.filter(cell => cell.state === "void").map(cell => cell.k), [1, 2, 3, 5, 6, 7]);
  assert.deepEqual([client.watermark, current.seq, current.paid, current.ash, current.birch], [4, 4, 4, 4, 2]);
});

test("B03 releasing a claim never makes excavated space renewable", async () => {
  const group = await setup();
  const { w, a } = group;
  await dig(a, edit([1, 2, 3]));
  // Simulate release and a subsequent generator pass assigning all three
  // renewal classes. The permanent excavation record outlives the claim.
  await rows(`update underground set claimed=false,
    resource=case k when 1 then 'common' when 2 then 'rare' else 'terrain' end
    where w=$1 and k in (1,2,3)`, [w]);
  const before = await snapshot(group);
  assert.deepEqual(await renew(w, 1000000), []);
  assert.deepEqual(await snapshot(group), before);
  assert.equal(before.ash, 3);
});
