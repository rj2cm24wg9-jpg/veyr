// B02 proposal. Only the in-memory test connection sees the temporary objects.
// Concurrent callers queue on one PGlite connection. No terrain writes.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { openDb } from "./db.mjs";

const { pg, rpc } = await openDb();
after(() => pg.close());
const rows = async (sql, args) => (await pg.query(sql, args)).rows;

await pg.exec(`
create temp table claims (
  w uuid, id uuid, holder uuid not null, shared boolean not null, revision int default 1,
  primary key(w,id)
);
create temp table cells (
  w uuid, cell int, base uuid not null, primary key(w,cell),
  foreign key(w,base) references claims
);
create temp table grants_b02 (
  w uuid, base uuid, actor uuid, primary key(w,base,actor),
  foreign key(w,base) references claims
);

create function pg_temp.authenticate(world uuid, player uuid, secret text, actor uuid, sid uuid)
returns void language plpgsql as $$
declare m vm_members;
begin
  perform vm_own_char(player,secret,actor);
  perform 1 from vm_worlds where id=world and not deleted for update;
  if not found then raise exception 'world unavailable'; end if;
  select * into m from vm_members where world_id=world and character_id=actor
    and left_at is null for update;
  if not found or m.player_id is distinct from player then raise exception 'non-member'; end if;
  if sid is null or sid is distinct from m.session or m.last_seen <= clock_timestamp()-interval '40 seconds'
    then raise exception 'expired session'; end if;
end $$;

create function pg_temp.claim(world uuid, player uuid, secret text, actor uuid, sid uuid,
  target uuid, communal boolean, footprint int[]) returns uuid language plpgsql as $$
begin
  perform pg_temp.authenticate(world,player,secret,actor,sid);
  if coalesce(cardinality(footprint),0)=0 or array_position(footprint,null) is not null
    then raise exception 'invalid footprint'; end if;
  -- Cell zero represents a protected site in this fixture.
  if 0=any(footprint) then raise exception 'protected site'; end if;
  insert into claims(w,id,holder,shared) values(world,target,actor,communal);
  insert into cells select world,k,target from unnest(footprint) k order by k;
  return target;
end $$;

create function pg_temp.access_base(world uuid, player uuid, secret text, who uuid, sid uuid,
  target uuid, op text) returns int language plpgsql as $$
declare c claims;
begin
  perform pg_temp.authenticate(world,player,secret,who,sid);
  select * into strict c from claims where w=world and id=target for update;
  if op is null or op not in ('terrain','place','remove','deposit','withdraw','admin')
    then raise exception 'unknown operation'; end if;
  if c.holder <> who and (op='admin' or not c.shared or not exists
    (select from grants_b02 where w=world and base=target and actor=who))
    then raise exception 'permission denied'; end if;
  return c.revision;
end $$;

create function pg_temp.manage(world uuid, player uuid, secret text, who uuid, sid uuid,
  target uuid, op text, recipient uuid) returns int language plpgsql as $$
declare rev int;
begin
  perform pg_temp.access_base(world,player,secret,who,sid,target,'admin');
  if op='revoke' then
    delete from grants_b02 where w=world and base=target and actor=recipient;
  else
    if who=recipient or not exists(select from vm_members where world_id=world and character_id=recipient
      and left_at is null and last_seen > clock_timestamp()-interval '40 seconds')
      then raise exception 'invalid recipient'; end if;
    if op='grant' and (select shared from claims where w=world and id=target) then
      insert into grants_b02 values(world,target,recipient);
    elsif op='transfer' and exists(select from grants_b02 where w=world and base=target and actor=recipient) then
      update claims set holder=recipient where w=world and id=target;
      delete from grants_b02 where w=world and base=target;
    else raise exception 'invalid grant or transfer'; end if;
  end if;
  update claims set revision=revision+1 where w=world and id=target returning revision into rev;
  return rev;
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
  const { id: world, code } = await rpc("vm_create_world", { p_player, p_secret, p_name: "Vale" });
  const { session } = await rpc("vm_enter", { ...owner, p_world: world });
  const a = { ...owner, world, session };
  async function join(name) {
    const guest = await character(name);
    const { session } = await rpc("vm_join", { ...guest, p_code: code });
    return { ...guest, world, session };
  }
  return { a, b: await join("Birch"), c: await join("Cedar"), base: randomUUID() };
}

async function call(fn, user, ...params) {
  const args = [user.world, user.p_player, user.p_secret, user.p_char, user.session, ...params];
  const placeholders = args.map((_, i) => "$" + (i + 1)).join(",");
  return (await rows(`select pg_temp.${fn}(${placeholders}) as result`, args))[0].result;
}
const claim = (user, base, shared, cells) => call("claim", user, base, shared, cells);
const access = (user, base, op) => call("access_base", user, base, op);
const manage = (user, base, op, member) => call("manage", user, base, op, member.p_char);

test("B02 same footprint has one winner and partial overlap leaves no orphan claim or cell", async () => {
  const { a, b, base } = await setup();
  const race = await Promise.allSettled([claim(a, base, false, [2, 3]), claim(b, randomUUID(), true, [3, 2])]);
  assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(race.find(r => r.status === "rejected").reason.constraint, "cells_pkey");
  await assert.rejects(claim(b, randomUUID(), true, [1, 2]), /cells_pkey/);
  await assert.rejects(claim(a, randomUUID(), false, [0, 4]), /protected site/);
  assert.deepEqual(await rows("select cell,base from cells where w=$1 order by cell", [a.world]),
    [2, 3].map(cell => ({ cell, base: race.find(r => r.status === "fulfilled").value })));
  assert.equal((await rows("select * from claims where w=$1", [a.world])).length, 1);
  await claim(b, randomUUID(), false, [1]);
});

test("B02 individual and shared permissions distinguish owner, invitee and other world member", async () => {
  const { a, b, c, base } = await setup();
  const personal = await claim(a, randomUUID(), false, [1]);
  await claim(a, base, true, [2]);
  await assert.rejects(manage(a, personal, "grant", b), /invalid grant/);
  await manage(a, base, "grant", b);
  for (const op of ["terrain", "place", "remove", "deposit", "withdraw"]) {
    assert.equal(await access(a, personal, op), 1);
    assert.equal(await access(a, base, op), 2);
    assert.equal(await access(b, base, op), 2);
    for (const guest of [b, c]) await assert.rejects(access(guest, personal, op), /permission denied/);
    await assert.rejects(access(c, base, op), /permission denied/);
  }
  await assert.rejects(manage(b, base, "grant", c), /permission denied/);
  await assert.rejects(access(a, base, "other"), /unknown operation/);
});

await pg.exec(`
create temp table chests (
  w uuid, base uuid, units int not null, capacity int not null, version int default 0,
  primary key(w,base), foreign key(w,base) references claims,
  check(units between 0 and capacity)
);
create temp table receipts (
  w uuid, actor uuid, action uuid, payload jsonb not null, result jsonb not null,
  primary key(w,actor,action)
);

-- One wood chest per claim. Use real realm bag operations and a synthetic
-- ten-unit bag limit so both overflow paths can be exercised deterministically.
create function pg_temp.move_stock(world uuid, player uuid, secret text, who uuid, sid uuid,
  target uuid, op text, token uuid, item text, qty int, expected int)
returns jsonb language plpgsql as $$
declare rev int; chest chests; prior receipts; body jsonb; answer jsonb; delta int;
begin
  rev := pg_temp.access_base(world,player,secret,who,sid,target,op);
  if op not in ('deposit','withdraw') or token is null or qty is null or qty <= 0
    then raise exception 'invalid transfer'; end if;
  body := jsonb_build_array(target,op,item,qty,expected);
  select * into prior from receipts where w=world and actor=who and action=token;
  if found then
    if body <> prior.payload then raise exception 'changed payload'; end if;
    return prior.result;
  end if;
  if rev is distinct from expected then raise exception 'stale grant'; end if;
  if item is distinct from 'mat_wood' then raise exception 'unsupported item'; end if;
  select * into strict chest from chests where w=world and base=target for update;
  perform vm_lock_char(who);
  if op='deposit' then
    if qty > vm_count(who,item) then raise exception 'insufficient bag'; end if;
    if not vm_take_item(who,item,qty) then raise exception 'insufficient bag'; end if;
    -- Deliberately check after debit to exercise transactional rollback.
    if qty > chest.capacity-chest.units then raise exception 'chest full'; end if;
    delta := qty;
  else
    if qty > chest.units then raise exception 'insufficient chest'; end if;
    if qty > 10-vm_count(who,item) then raise exception 'bag full'; end if;
    if vm_add_item(who,item,qty) <> qty then raise exception 'short credit'; end if;
    delta := -qty;
  end if;
  update chests set units=units+delta, version=version+1 where w=world and base=target
    returning jsonb_build_object('action',token,'version',version,'units',units,'delta',delta) into answer;
  insert into receipts values(world,who,token,body,answer);
  return answer;
end $$;
`);

async function stock(units = 5, capacity = 10) {
  const group = await setup();
  const { a, b, c, base } = group;
  await claim(a, base, true, [1]);
  const revision = await manage(a, base, "grant", b);
  await rows("insert into chests(w,base,units,capacity) values($1,$2,$3,$4)", [a.world, base, units, capacity]);
  for (const u of [a, b]) await rows("select vm_add_item($1,'mat_wood',5)", [u.p_char]);
  const action = (op, qty = 1) => ({ base, op, token: randomUUID(), item: "mat_wood", qty, revision });
  async function state() {
    const [s] = await rows(`select units,version,vm_count($3,'mat_wood') as ash,
      vm_count($4,'mat_wood') as birch,vm_count($5,'mat_wood') as cedar,
      (select count(*)::int from receipts where w=$1) as paid
      from chests where w=$1 and base=$2`, [a.world, base, a.p_char, b.p_char, c.p_char]);
    assert.equal(s.units + s.ash + s.birch + s.cedar, units + 10);
    assert.equal(s.version, s.paid);
    return s;
  }
  return { ...group, action, state };
}

const move = (u, r) => call("move_stock", u, r.base, r.op, r.token, r.item, r.qty, r.revision);

test("B02 two eligible actors withdraw the last unit once", async () => {
  const { a, b, action, state } = await stock(1);
  const race = await Promise.allSettled([move(a, action("withdraw")), move(b, action("withdraw"))]);
  assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
  assert.match(race.find(r => r.status === "rejected").reason.message, /insufficient chest/);
  const s = await state();
  assert.equal(s.version, 1);
  assert.equal(s.units, 0);
  assert.deepEqual([s.ash, s.birch].sort(), [5, 6]);
});

for (const op of ["deposit", "withdraw"]) {
  test("B02 ample-stock " + op + " binds the UUID and returns the original receipt after other writes", async () => {
    const { a, b, action, state } = await stock();
    const r = action(op, 2);
    const [first, duplicate] = await Promise.all([move(b, r), move(b, r)]);
    const delta = op === "deposit" ? 2 : -2;
    assert.deepEqual(first, { action: r.token, units: 5 + delta, version: 1, delta });
    assert.deepEqual(duplicate, first);
    assert.deepEqual(await state(), { ash: 5, birch: 5 - delta, cedar: 0, units: 5 + delta, version: 1, paid: 1 });
    await move(a, { ...r, qty: 1 }); // same UUID, distinct character
    const saved = await state();
    assert.equal(saved.version, 2);
    assert.deepEqual(await move(b, r), first);
    for (const change of [{ qty: 1 }, { item: "mat_stone" }, { revision: 3 },
      { op: op === "deposit" ? "withdraw" : "deposit" }]) {
      await assert.rejects(move(b, { ...r, ...change }), /changed payload/);
    }
    assert.deepEqual(await state(), saved);
  });
}

test("B02 refusals including overflow after debit leave no partial credit or receipt", async () => {
  const { a, b, c, action, state } = await stock(9);
  const before = await state();
  await assert.rejects(move(a, action("deposit", 2)), /chest full/);
  await assert.rejects(move(a, action("deposit", 6)), /insufficient bag/);
  await assert.rejects(move(b, action("withdraw", 6)), /bag full/);
  await assert.rejects(move(c, action("withdraw")), /permission denied/);
  for (const n of [0, -1, null]) await assert.rejects(move(a, action("deposit", n)), /invalid transfer/);
  assert.deepEqual(await state(), before);
  await move(b, action("deposit"));
  assert.equal((await state()).units, 10);
});

test("B02 pending IDs survive expiry and re-entry while old sessions cannot read receipts", async () => {
  const { b, action, state } = await stock();
  const pending = JSON.stringify([action("withdraw"), action("deposit")]);
  const lost = await move(b, JSON.parse(pending)[0]);
  await rows("update vm_members set last_seen=now()-interval '41 seconds' where character_id=$1", [b.p_char]);
  for (const r of JSON.parse(pending)) await assert.rejects(move(b, r), /expired session/);
  const { world, session, ...auth } = b;
  const fresh = await rpc("vm_enter", { ...auth, p_world: world });
  assert.notEqual(fresh.session, session);
  const current = { ...b, session: fresh.session };
  const [retry, unsent] = JSON.parse(pending);
  for (const r of [retry, unsent]) await assert.rejects(move(b, r), /expired session/);
  await assert.rejects(move({ ...current, p_secret: "wrong" }, retry), /Not signed in/);
  assert.deepEqual(await move(current, retry), lost);
  assert.equal((await move(current, unsent)).version, 2);
  assert.deepEqual(await state(), { ash: 5, birch: 5, cedar: 0, units: 5, version: 2, paid: 2 });
});

test("B02 revocation after preview stops submission and regrant cannot revive stale intent", async () => {
  const { a, b, base, action, state } = await stock();
  const pending = action("withdraw");
  assert.equal(await access(b, base, pending.op), pending.revision);
  const before = await state();
  await manage(a, base, "revoke", b);
  await assert.rejects(move(b, pending), /permission denied/);
  const revision = await manage(a, base, "grant", b);
  await assert.rejects(move(b, pending), /stale grant/);
  assert.deepEqual(await state(), before);
  await move(b, { ...action("withdraw"), revision });
  assert.equal((await state()).birch, 6);
});

test("B02 transfer preserves stock and claim, clears grants and retires old authority", async () => {
  const { a, b, c, base, action, state } = await stock();
  const committed = action("deposit");
  await move(a, committed);
  const before = await state();
  await assert.rejects(manage(a, base, "transfer", c), /invalid grant or transfer/);
  await manage(a, base, "grant", c);
  const revision = await manage(a, base, "transfer", b);
  assert.equal(await access(b, base, "admin"), revision);
  for (const u of [a, c]) {
    await assert.rejects(access(u, base, "terrain"), /permission denied/);
    await assert.rejects(move(u, committed), /permission denied/);
  }
  await assert.rejects(manage(a, base, "grant", c), /permission denied/);
  await assert.rejects(move(b, action("withdraw")), /stale grant/);
  await assert.rejects(claim(c, randomUUID(), false, [1]), /cells_pkey/);
  assert.deepEqual(await state(), before);
  await move(b, { ...action("withdraw"), revision });
  assert.equal((await state()).version, 2);
});

test("B02 ownership alone cannot bypass world membership or device identity", async () => {
  const { a, b, base, state, action } = await stock();
  const before = await state();
  await assert.rejects(move({ ...b, p_char: a.p_char }, action("deposit")), /not yours/);
  await rows("update vm_members set left_at=now() where world_id=$1 and character_id=$2", [a.world, a.p_char]);
  await assert.rejects(move(a, action("withdraw")), /non-member/);
  await assert.rejects(manage(a, base, "transfer", b), /non-member/);
  await assert.rejects(claim(a, randomUUID(), false, [3]), /non-member/);
  assert.deepEqual(await state(), before);
});
