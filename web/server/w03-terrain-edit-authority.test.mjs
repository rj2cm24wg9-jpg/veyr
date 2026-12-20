// Contract experiment only. Real realm identity and membership, synthetic version
// counters and balances. PGlite executes overlapping submissions serially.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { openDb } from "./db.mjs";

const { pg, rpc } = await openDb();
after(() => pg.close());
const query = async (sql, args) => (await pg.query(sql, args)).rows;

await pg.exec(`
create temp table clocks(world_id uuid primary key, seq bigint default 0);
create temp table balances(character_id uuid primary key, stock int default 10, earned int default 0);
create temp table versions(world_id uuid, k int, v bigint default 0, primary key(world_id,k));
create temp table receipts(world_id uuid, character_id uuid, edit_id uuid, digest bytea, result jsonb,
  primary key(world_id,character_id,edit_id));
create temp table deltas(world_id uuid, seq bigint, changes jsonb, primary key(world_id,seq));

create function pg_temp.edit(w uuid, player uuid, secret text, actor uuid, sid uuid,
  eid uuid, targets int[], expected jsonb, material text) returns jsonb language plpgsql as $$
declare
  m vm_members; keys int[]; fingerprint bytea; prior receipts;
  actual jsonb; changes jsonb; n bigint; answer jsonb;
begin
  perform vm_own_char(player,secret,actor);
  perform 1 from vm_worlds where id=w and not deleted for update;
  if not found then raise exception 'world unavailable'; end if;
  select * into m from vm_members where world_id=w and character_id=actor and left_at is null for update;
  if not found or m.player_id is distinct from player then raise exception 'non-member'; end if;
  if sid is null or m.session is distinct from sid or m.last_seen <= clock_timestamp()-interval '40 seconds'
    then raise exception 'expired session'; end if;
  perform vm_lock_char(actor);

  -- One synthetic operation per target. Reject duplicates and extra/missing version keys.
  select array_agg(distinct k order by k) into keys from unnest(targets) k;
  if keys is null or cardinality(keys) <> cardinality(targets) or array_position(keys,null) is not null
     or material is null or material not in ('sand','clay') or eid is null
     or jsonb_typeof(expected) is distinct from 'object'
     or expected - keys::text[] <> '{}'::jsonb
     or exists(select from unnest(keys) k where jsonb_typeof(expected->k::text) is distinct from 'number'
       or expected->>k::text !~ '^(0|[1-9][0-9]*)$')
    then raise exception 'invalid edit'; end if;
  fingerprint := sha256(convert_to(jsonb_build_array('dig',keys,expected,material)::text,'UTF8'));
  select * into prior from receipts where world_id=w and character_id=actor and edit_id=eid;
  if found then
    if prior.digest <> fingerprint then raise exception 'changed payload'; end if;
    return prior.result;
  end if;

  if m.x is null or m.z is null or m.pos_at is null or m.pos_at <= clock_timestamp()-interval '10 seconds'
    then raise exception 'stale position'; end if;
  perform 1 from versions where world_id=w and k=any(keys) order by k for update;
  select jsonb_object_agg(k,v) into actual from versions where world_id=w and k=any(keys);
  if actual is distinct from expected then
    return jsonb_build_object('status','conflict','current',actual);
  end if;
  update balances set stock=stock-1, earned=earned+2 where character_id=actor and stock>=1;
  if not found then raise exception 'insufficient stock'; end if;
  update versions set v=v+1 where world_id=w and k=any(keys);
  select jsonb_object_agg(k,v) into changes from versions where world_id=w and k=any(keys);
  update clocks set seq=seq+1 where world_id=w returning seq into strict n;
  answer := jsonb_build_object('status','committed','seq',n,'versions',changes,'cost',1,'yield',2);
  insert into receipts values(w,actor,eid,fingerprint,answer);
  insert into deltas values(w,n,changes);
  return answer;
end $$;
`);

async function character(p_name) {
  const p_secret = randomUUID();
  const auth = { p_secret, p_player: await rpc("vm_register", { p_secret }) };
  const { id } = await rpc("vm_create_character", { ...auth, p_name, p_look: {} });
  await query("insert into balances(character_id) values($1)", [id]);
  return { ...auth, p_char: id };
}

async function enter(args) {
  const { session } = await rpc("vm_enter", args);
  return { ...args, session };
}

async function setup() {
  const owner = await character("Aster");
  const { p_player, p_secret } = owner;
  const { id, code } = await rpc("vm_create_world", { p_player, p_secret, p_name: "Vale" });
  await query("insert into clocks(world_id) values($1)", [id]);
  await query("insert into versions(world_id,k) select $1,generate_series(1,3)", [id]);
  const a = await enter({ ...owner, p_world: id });
  const guest = await character("Birch");
  const { session } = await rpc("vm_join", { ...guest, p_code: code });
  const b = { ...guest, p_world: id, session };
  for (const { session, ...args } of [a, b]) {
    assert.ok((await rpc("vm_heartbeat", { ...args, p_x: 1.5, p_z: -22, p_yaw: 0 })).ok);
  }
  return { a, b };
}

function intent(keys = [1], expected = Object.fromEntries(keys.map(k => [k, 0]))) {
  return { id: randomUUID(), keys, expected, material: "sand" };
}

async function submit(a, edit) {
  const [row] = await query("select pg_temp.edit($1,$2,$3,$4,$5,$6,$7,$8,$9) as result",
    [a.p_world, a.p_player, a.p_secret, a.p_char, a.session, edit.id,
      edit.keys, JSON.stringify(edit.expected), edit.material]);
  return row.result;
}

async function state(a) {
  const [row] = await query(`select seq::int,stock,earned,
    (select array_agg(v::int order by k) from versions where world_id=$1) as versions,
    (select count(*)::int from receipts where world_id=$1) as receipts,
    (select count(*)::int from deltas where world_id=$1) as deltas
    from clocks cross join balances where world_id=$1 and character_id=$2`, [a.p_world, a.p_char]);
  return row;
}

test("duplicate with ample stock returns the same receipt and one economic effect", async () => {
  const { a } = await setup();
  const edit = intent([2, 1]);
  const [first, second] = await Promise.all([submit(a, edit), submit(a, edit)]);
  assert.deepEqual(first, { status: "committed", seq: 1, versions: { 1: 1, 2: 1 }, cost: 1, yield: 2 });
  assert.deepEqual(second, first);
  assert.deepEqual(await submit(a, { ...edit, keys: [1, 2] }), first);
  assert.deepEqual(await state(a), { seq: 1, stock: 9, earned: 2, versions: [1, 1, 0], receipts: 1, deltas: 1 });
});
