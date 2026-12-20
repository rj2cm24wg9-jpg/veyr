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
