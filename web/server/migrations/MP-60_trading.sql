-- MP-60: trading and dropping between players, checked on the server (see the section of the same name in
-- web/server/schema.sql, from which this is copied). Adds three tables (vm_exchanges, vm_xchg_log, vm_ground)
-- and the vm_xchg_* / vm_drop / vm_pickup / vm_ground_near functions, plus the terrain overflow helper.
-- Safe to run more than once. Trading stays OFF until this is run:
--   insert into vm_config values ('trading', 'true') on conflict (key) do update set value = excluded.value;
-- and goes off again with 'false' (open trades then lapse; nothing is lost, a dropped stack still on the
-- ground when it is turned off expires as it would have).
begin;

-- ------------------------------------------------------------------ MP-60: trading and dropping between players
-- Nothing here moves an item on a client's word. A trade is a row both sides can see; each side sets what it
-- offers, any change bumps the version and clears both acceptances, and an acceptance must name the version it
-- saw. When both have accepted the same version, one transaction locks both characters (lower id first) and the
-- trade row, checks every offered stack again, takes from both and gives to both, and proves that the pair hold
-- exactly what they held before, per item. A replayed or simultaneous accept finds the trade already done.
-- A dropped item leaves the dropper at once and lies in vm_ground until one character claims it under a row lock.
-- Off until vm_config 'trading' is true (the UI lane turns it on); status and listing still answer when off.
create table if not exists vm_exchanges (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references vm_worlds on delete cascade,
  a uuid not null references vm_characters on delete cascade,
  b uuid not null references vm_characters on delete cascade,
  offer_a jsonb not null default '[]'::jsonb,
  offer_b jsonb not null default '[]'::jsonb,
  version int not null default 1,
  ok_a boolean not null default false,
  ok_b boolean not null default false,
  state text not null default 'open' check (state in ('open', 'done', 'cancelled', 'expired')),
  why text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '120 seconds',
  check (a <> b)
);
-- a character is in at most one open trade, on either side (vm_xchg_open also checks across the two columns)
create unique index if not exists vm_exchanges_open_a on vm_exchanges (a) where state = 'open';
create unique index if not exists vm_exchanges_open_b on vm_exchanges (b) where state = 'open';
create index if not exists vm_exchanges_world on vm_exchanges (world_id, created_at);
-- every item that changed hands or touched the ground, never updated or deleted by the functions below
create table if not exists vm_xchg_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  world_id uuid not null,
  kind text not null check (kind in ('trade', 'drop', 'pickup')),
  ref uuid not null,
  from_char uuid,
  to_char uuid,
  def text not null,
  n int not null check (n > 0),
  mod text
);
create index if not exists vm_xchg_log_ref on vm_xchg_log (ref);
create table if not exists vm_ground (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references vm_worlds on delete cascade,
  zone text not null,
  x real not null,
  z real not null,
  def text not null references vm_item_defs,
  count int not null check (count > 0),
  mod text,
  dropper uuid not null,
  dropped_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 minutes',
  claimed_by uuid,
  claimed_at timestamptz
);
create index if not exists vm_ground_live on vm_ground (world_id, zone) where claimed_at is null;
alter table vm_exchanges enable row level security;
alter table vm_xchg_log enable row level security;
alter table vm_ground enable row level security;

-- The ledger records no inventory sender for terrain yield; dropper still owns the pickup grace period.
create or replace function vm_terrain_overflow(p_m vm_members, p_def text, p_n int) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into vm_ground (world_id, zone, x, z, def, count, dropper)
    values (p_m.world_id, p_m.zone, p_m.x, p_m.z, p_def, p_n, p_m.character_id)
    returning id into v_id;
  insert into vm_xchg_log (world_id, kind, ref, def, n)
    values (p_m.world_id, 'drop', v_id, p_def, p_n);
end $$;

create or replace function vm_trading_on() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((vm_cfg('trading') #>> '{}')::boolean, false)
$$;

-- Both stand in the same zone of this world, seen lately, within reach of each other, and neither is downed.
-- Returns null when they may trade, else the reason. Internal.
create or replace function vm_xchg_blocker(p_world uuid, p_a uuid, p_b uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_a vm_members; v_b vm_members;
begin
  select * into v_a from vm_members where world_id = p_world and character_id = p_a and left_at is null;
  if not found then return 'gone'; end if;
  select * into v_b from vm_members where world_id = p_world and character_id = p_b and left_at is null;
  if not found then return 'gone'; end if;
  if now() - v_a.last_seen > interval '40 seconds' or now() - v_b.last_seen > interval '40 seconds' then return 'away'; end if;
  if vm_is_downed(v_a) or vm_is_downed(v_b) then return 'downed'; end if;
  if v_a.x is null or v_b.x is null or v_a.zone is distinct from v_b.zone or vm_dist(v_a.x, v_a.z, v_b.x, v_b.z) > 14 then return 'far'; end if;
  return null;
end $$;

-- One side's offer, checked against what that character holds now: [{uid, n}] in, the same with def and mod out.
-- Raises on anything that may not change hands. Internal; the caller holds the character lock.
create or replace function vm_xchg_check(p_char uuid, p_offer jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_e jsonb; v_uid text; v_n int; v_i vm_items; v_d vm_item_defs; v_out jsonb := '[]'::jsonb; v_seen text[] := '{}'; v_alt text;
begin
  if p_offer is null or jsonb_typeof(p_offer) <> 'array' then raise exception 'Bad offer'; end if;
  if jsonb_array_length(p_offer) > 8 then raise exception 'A trade holds at most 8 stacks a side'; end if;
  select alt_uid into v_alt from vm_characters where id = p_char;
  for v_e in select * from jsonb_array_elements(p_offer) loop
    if jsonb_typeof(v_e) <> 'object' or jsonb_typeof(v_e -> 'uid') is distinct from 'string'
       or jsonb_typeof(v_e -> 'n') is distinct from 'number' or (v_e ->> 'n') !~ '^[0-9]{1,6}$' then raise exception 'Bad offer'; end if;
    v_uid := v_e ->> 'uid';
    v_n := (v_e ->> 'n')::int;
    if v_uid = any (v_seen) then raise exception 'Bad offer'; end if;
    v_seen := v_seen || v_uid;
    select * into v_i from vm_items where character_id = p_char and uid = v_uid;
    if not found or v_n < 1 or v_n > v_i.count then raise exception 'You do not have that'; end if;
    select * into v_d from vm_item_defs where id = v_i.def;
    if v_i.soulbound or v_d.soulbound or v_d.kind = 'key' then raise exception '% cannot change hands', v_d.name; end if;
    if v_i.equipped or v_uid is not distinct from v_alt then raise exception 'Take % off first', v_d.name; end if;
    v_out := v_out || jsonb_build_object('uid', v_uid, 'n', v_n, 'def', v_i.def, 'mod', v_i.mod);
  end loop;
  return v_out;
end $$;

-- Hands p_n of an item to a character, keeping its enchantment: a plain stack merges as any gain does, an
-- enchanted piece arrives as its own row. Internal; never used for soulbound items, and the caller has
-- already checked the healing limit.
create or replace function vm_xchg_give(p_char uuid, p_def text, p_n int, p_mod text) returns void
language plpgsql security definer set search_path = public as $$
declare v_seq int;
begin
  if p_mod is null then
    if vm_put_item(p_char, p_def, p_n) <> p_n then raise exception 'Could not hand that over'; end if;
  else
    update vm_characters set seq = seq + 1 where id = p_char returning seq into v_seq;
    insert into vm_items (character_id, uid, def, count, mod) values (p_char, 'i' || v_seq, p_def, p_n, p_mod);
  end if;
end $$;

-- What the caller sees of a trade. Internal.
create or replace function vm_xchg_json(p_x vm_exchanges, p_char uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p_x.id, 'state', case when p_x.state = 'open' and p_x.expires_at < now() then 'expired' else p_x.state end,
    'why', p_x.why, 'version', p_x.version,
    'with', case when p_x.a = p_char then p_x.b else p_x.a end,
    'with_name', (select name from vm_characters where id = case when p_x.a = p_char then p_x.b else p_x.a end),
    'opened_by_me', p_x.a = p_char,
    'mine', case when p_x.a = p_char then p_x.offer_a else p_x.offer_b end,
    'theirs', case when p_x.a = p_char then p_x.offer_b else p_x.offer_a end,
    'my_ok', case when p_x.a = p_char then p_x.ok_a else p_x.ok_b end,
    'their_ok', case when p_x.a = p_char then p_x.ok_b else p_x.ok_a end,
    'expires_in', greatest(0, round(extract(epoch from p_x.expires_at - now()))::int))
$$;

-- Locks both characters of a trade (lower id first) and then the trade row, and lets it lapse if its time is up.
-- Every trade function goes through here, so two of them never wait on each other in a ring. Internal.
create or replace function vm_xchg_lock(p_xchg uuid, p_char uuid) returns vm_exchanges
language plpgsql security definer set search_path = public as $$
declare v_x vm_exchanges;
begin
  select * into v_x from vm_exchanges where id = p_xchg;
  if not found or p_char not in (v_x.a, v_x.b) then raise exception 'No such trade'; end if;
  perform vm_lock_char(least(v_x.a, v_x.b));
  perform vm_lock_char(greatest(v_x.a, v_x.b));
  select * into v_x from vm_exchanges where id = p_xchg for update;
  if v_x.state = 'open' and v_x.expires_at < now() then
    update vm_exchanges set state = 'expired', why = 'time', updated_at = now() where id = p_xchg returning * into v_x;
  end if;
  return v_x;
end $$;

-- Ask another player in reach to trade. The other side sees it in vm_xchg_status and answers by offering,
-- accepting or cancelling.
create or replace function vm_xchg_open(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_target uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_why text; v_x vm_exchanges;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  if not vm_trading_on() then raise exception 'Trading is not open yet'; end if;
  if p_target is null or p_target = p_char then raise exception 'Pick another player'; end if;
  if not exists (select 1 from vm_characters where id = p_target and not deleted) then raise exception 'Pick another player'; end if;
  perform vm_lock_char(least(p_char, p_target));
  perform vm_lock_char(greatest(p_char, p_target));
  v_why := vm_xchg_blocker(p_world, p_char, p_target);
  if v_why is not null then
    raise exception '%', case v_why when 'far' then 'Stand closer to trade' when 'downed' then 'Not while one of you is down' else 'They are not here' end;
  end if;
  update vm_exchanges set state = 'expired', why = 'time', updated_at = now()
   where state = 'open' and expires_at < now() and (a in (p_char, p_target) or b in (p_char, p_target));
  if exists (select 1 from vm_exchanges where state = 'open' and (a = p_char or b = p_char)) then raise exception 'You are already trading'; end if;
  if exists (select 1 from vm_exchanges where state = 'open' and (a = p_target or b = p_target)) then raise exception 'They are already trading'; end if;
  if (select count(*) from vm_exchanges where a = p_char and created_at > now() - interval '60 seconds') >= 6 then
    raise exception 'Too many trade requests, wait a moment';
  end if;
  insert into vm_exchanges (world_id, a, b) values (p_world, p_char, p_target) returning * into v_x;
  return jsonb_build_object('ok', true, 'trade', vm_xchg_json(v_x, p_char));
end $$;

-- Set everything the caller offers (replacing what it offered before). Any change clears both acceptances.
create or replace function vm_xchg_offer(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_xchg uuid, p_offer jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_x vm_exchanges; v_offer jsonb;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  if not vm_trading_on() then raise exception 'Trading is not open yet'; end if;
  v_x := vm_xchg_lock(p_xchg, p_char);
  if v_x.world_id <> p_world then raise exception 'No such trade'; end if;
  if v_x.state <> 'open' then return jsonb_build_object('ok', false, 'trade', vm_xchg_json(v_x, p_char)); end if;
  if v_x.version >= 200 then
    update vm_exchanges set state = 'cancelled', why = 'changes', updated_at = now() where id = p_xchg returning * into v_x;
    return jsonb_build_object('ok', false, 'trade', vm_xchg_json(v_x, p_char));
  end if;
  v_offer := vm_xchg_check(p_char, p_offer);
  update vm_exchanges set offer_a = case when a = p_char then v_offer else offer_a end,
                          offer_b = case when b = p_char then v_offer else offer_b end,
                          version = version + 1, ok_a = false, ok_b = false, updated_at = now(), expires_at = now() + interval '120 seconds'
   where id = p_xchg returning * into v_x;
  return jsonb_build_object('ok', true, 'trade', vm_xchg_json(v_x, p_char));
end $$;

-- Accept the trade as the caller saw it (p_version). When both have accepted the same version the items move,
-- all of them or none.
create or replace function vm_xchg_accept(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_xchg uuid, p_version int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_x vm_exchanges; v_why text; v_oa jsonb; v_ob jsonb; v_e jsonb; v_before jsonb; v_after jsonb; v_in int; v_out int;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  if not vm_trading_on() then raise exception 'Trading is not open yet'; end if;
  v_x := vm_xchg_lock(p_xchg, p_char);
  if v_x.world_id <> p_world then raise exception 'No such trade'; end if;
  if v_x.state <> 'open' then
    return jsonb_build_object('ok', v_x.state = 'done', 'trade', vm_xchg_json(v_x, p_char), 'items', vm_items_json(p_char));
  end if;
  if p_version is distinct from v_x.version then
    return jsonb_build_object('ok', false, 'why', 'changed', 'trade', vm_xchg_json(v_x, p_char));
  end if;
  update vm_exchanges set ok_a = ok_a or a = p_char, ok_b = ok_b or b = p_char, updated_at = now() where id = p_xchg returning * into v_x;
  if not (v_x.ok_a and v_x.ok_b) then return jsonb_build_object('ok', true, 'trade', vm_xchg_json(v_x, p_char)); end if;

  -- both accepted this version: check everything again, under the locks, then move
  v_why := vm_xchg_blocker(v_x.world_id, v_x.a, v_x.b);
  if v_why is null then
    begin
      v_oa := vm_xchg_check(v_x.a, v_x.offer_a);
      v_ob := vm_xchg_check(v_x.b, v_x.offer_b);
      if v_oa is distinct from v_x.offer_a or v_ob is distinct from v_x.offer_b then v_why := 'items'; end if;
    exception when raise_exception then v_why := 'items';
    end;
  end if;
  if v_why is null then
    -- the healing limit, for each receiver, counting what they hand away
    select coalesce(sum((e ->> 'n')::int), 0) into v_in from jsonb_array_elements(v_oa) e where vm_is_heal(e ->> 'def');
    select coalesce(sum((e ->> 'n')::int), 0) into v_out from jsonb_array_elements(v_ob) e where vm_is_heal(e ->> 'def');
    if (v_in > 0 and vm_heal_count(v_x.b) - v_out + v_in > vm_heal_cap()) or (v_out > 0 and vm_heal_count(v_x.a) - v_in + v_out > vm_heal_cap()) then v_why := 'full'; end if;
  end if;
  if v_why is not null then
    update vm_exchanges set state = 'cancelled', why = v_why, ok_a = false, ok_b = false, updated_at = now() where id = p_xchg returning * into v_x;
    return jsonb_build_object('ok', false, 'why', v_why, 'trade', vm_xchg_json(v_x, p_char), 'items', vm_items_json(p_char));
  end if;

  select coalesce(jsonb_object_agg(def, n), '{}'::jsonb) into v_before
    from (select def, sum(count) as n from vm_items where character_id in (v_x.a, v_x.b) group by def) t;
  for v_e in select * from jsonb_array_elements(v_oa) loop perform vm_take_item(v_x.a, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'uid'); end loop;
  for v_e in select * from jsonb_array_elements(v_ob) loop perform vm_take_item(v_x.b, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'uid'); end loop;
  for v_e in select * from jsonb_array_elements(v_oa) loop
    perform vm_xchg_give(v_x.b, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'mod');
    insert into vm_xchg_log (world_id, kind, ref, from_char, to_char, def, n, mod) values (v_x.world_id, 'trade', v_x.id, v_x.a, v_x.b, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'mod');
  end loop;
  for v_e in select * from jsonb_array_elements(v_ob) loop
    perform vm_xchg_give(v_x.a, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'mod');
    insert into vm_xchg_log (world_id, kind, ref, from_char, to_char, def, n, mod) values (v_x.world_id, 'trade', v_x.id, v_x.b, v_x.a, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'mod');
  end loop;
  select coalesce(jsonb_object_agg(def, n), '{}'::jsonb) into v_after
    from (select def, sum(count) as n from vm_items where character_id in (v_x.a, v_x.b) group by def) t;
  -- nothing made, nothing lost: a mismatch undoes the whole call
  if v_after is distinct from v_before then raise exception 'Trade did not balance'; end if;
  update vm_exchanges set state = 'done', updated_at = now() where id = p_xchg returning * into v_x;
  return jsonb_build_object('ok', true, 'trade', vm_xchg_json(v_x, p_char), 'items', vm_items_json(p_char));
end $$;

-- Either side walks away. Asking twice, or after the trade ended, changes nothing.
create or replace function vm_xchg_cancel(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_xchg uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_x vm_exchanges;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_x := vm_xchg_lock(p_xchg, p_char);
  if v_x.state = 'open' then
    update vm_exchanges set state = 'cancelled', why = 'cancelled', ok_a = false, ok_b = false, updated_at = now() where id = p_xchg returning * into v_x;
  end if;
  return jsonb_build_object('ok', true, 'trade', vm_xchg_json(v_x, p_char));
end $$;

-- The caller's open trade (or the one named, to learn how it ended), and whether trading is on. Reads only.
create or replace function vm_xchg_status(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_xchg uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_x vm_exchanges;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  if p_xchg is not null then
    select * into v_x from vm_exchanges where id = p_xchg and world_id = p_world and p_char in (a, b);
  else
    select * into v_x from vm_exchanges where world_id = p_world and state = 'open' and expires_at >= now() and p_char in (a, b);
  end if;
  return jsonb_build_object('on', vm_trading_on(), 'trade', case when v_x.id is null then null else vm_xchg_json(v_x, p_char) end);
end $$;

-- Put p_n of one stack on the ground where the server last saw the caller. It leaves the pack at once.
create or replace function vm_drop(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_uid text, p_n int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_o jsonb; v_e jsonb; v_g vm_ground;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  if not vm_trading_on() then raise exception 'Trading is not open yet'; end if;
  if v_m.x is null then raise exception 'You are not in the world yet'; end if;
  if vm_is_downed(v_m) then raise exception 'Not while you are down'; end if;
  perform vm_lock_char(p_char);
  if p_uid is null or p_n is null or p_n < 1 or p_n > 999999 then raise exception 'You do not have that'; end if;
  v_o := vm_xchg_check(p_char, jsonb_build_array(jsonb_build_object('uid', p_uid, 'n', p_n)));
  v_e := v_o -> 0;
  delete from vm_ground where world_id = p_world and (expires_at < now() - interval '1 minute' or claimed_at < now() - interval '1 minute');
  if (select count(*) from vm_ground where world_id = p_world and dropper = p_char and claimed_at is null and expires_at >= now()) >= 12 then
    raise exception 'Pick up what you dropped first';
  end if;
  if (select count(*) from vm_ground where world_id = p_world and claimed_at is null and expires_at >= now()) >= 200 then
    raise exception 'The ground here is full';
  end if;
  perform vm_take_item(p_char, v_e ->> 'def', p_n, p_uid);
  insert into vm_ground (world_id, zone, x, z, def, count, mod, dropper) values (p_world, v_m.zone, v_m.x, v_m.z, v_e ->> 'def', p_n, v_e ->> 'mod', p_char)
    returning * into v_g;
  insert into vm_xchg_log (world_id, kind, ref, from_char, def, n, mod) values (p_world, 'drop', v_g.id, p_char, v_g.def, p_n, v_g.mod);
  return jsonb_build_object('ok', true, 'items', vm_items_json(p_char),
    'drop', jsonb_build_object('id', v_g.id, 'def', v_g.def, 'count', v_g.count, 'mod', v_g.mod, 'zone', v_g.zone, 'x', v_g.x, 'z', v_g.z));
end $$;

-- Take a dropped stack. One character gets it: the row is locked, and claimed before the item is handed over.
-- For its first 30 seconds only whoever dropped it may take it back; after 5 minutes it is gone.
create or replace function vm_pickup(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_g vm_ground;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  if not vm_trading_on() and not exists (
    select 1 from vm_xchg_log where world_id = p_world and ref = p_id and kind = 'drop' and from_char is null
  ) then raise exception 'Trading is not open yet'; end if;
  if vm_is_downed(v_m) then raise exception 'Not while you are down'; end if;
  perform vm_lock_char(p_char);
  select * into v_g from vm_ground where id = p_id and world_id = p_world for update;
  if not found or v_g.claimed_at is not null or v_g.expires_at < now() then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if v_m.x is null or v_m.zone is distinct from v_g.zone
     or vm_dist(v_m.x, v_m.z, v_g.x, v_g.z) > 6 + 9.5 * least(extract(epoch from now() - v_m.pos_at), 2) then
    return jsonb_build_object('ok', false, 'why', 'far');
  end if;
  if v_g.dropper <> p_char and now() < v_g.dropped_at + interval '30 seconds' then
    return jsonb_build_object('ok', false, 'why', 'grace', 'wait', ceil(extract(epoch from v_g.dropped_at + interval '30 seconds' - now()))::int);
  end if;
  if vm_room_for(p_char, v_g.def) < v_g.count then return jsonb_build_object('ok', false, 'why', 'full'); end if;
  update vm_ground set claimed_by = p_char, claimed_at = now() where id = p_id and claimed_at is null;
  if not found then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  perform vm_xchg_give(p_char, v_g.def, v_g.count, v_g.mod);
  insert into vm_xchg_log (world_id, kind, ref, from_char, to_char, def, n, mod) values (p_world, 'pickup', v_g.id, v_g.dropper, p_char, v_g.def, v_g.count, v_g.mod);
  return jsonb_build_object('ok', true, 'items', vm_items_json(p_char), 'got', jsonb_build_object('def', v_g.def, 'count', v_g.count, 'mod', v_g.mod));
end $$;

-- What lies on the ground in the caller's zone. Reads only; the broadcast a client sends is only a hint to ask.
create or replace function vm_ground_near(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_m vm_members;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  return jsonb_build_object('on', vm_trading_on(), 'ground', coalesce((
    select jsonb_agg(jsonb_build_object('id', g.id, 'def', g.def, 'count', g.count, 'mod', g.mod, 'x', g.x, 'z', g.z, 'mine', g.dropper = p_char,
      'free_in', greatest(0, ceil(extract(epoch from g.dropped_at + interval '30 seconds' - now()))::int),
      'gone_in', greatest(0, ceil(extract(epoch from g.expires_at - now()))::int)) order by g.dropped_at)
    from (select * from vm_ground where world_id = p_world and zone = v_m.zone and claimed_at is null and expires_at >= now() order by dropped_at limit 200) g), '[]'::jsonb));
end $$;

revoke execute on function public.vm_xchg_open(uuid, text, uuid, uuid, uuid) from public;
revoke execute on function public.vm_xchg_offer(uuid, text, uuid, uuid, uuid, jsonb) from public;
revoke execute on function public.vm_xchg_accept(uuid, text, uuid, uuid, uuid, int) from public;
revoke execute on function public.vm_xchg_cancel(uuid, text, uuid, uuid, uuid) from public;
revoke execute on function public.vm_xchg_status(uuid, text, uuid, uuid, uuid) from public;
revoke execute on function public.vm_drop(uuid, text, uuid, uuid, text, int) from public;
revoke execute on function public.vm_pickup(uuid, text, uuid, uuid, uuid) from public;
revoke execute on function public.vm_ground_near(uuid, text, uuid, uuid) from public;
revoke execute on function public.vm_terrain_overflow(public.vm_members, text, int) from public;
revoke execute on function public.vm_trading_on() from public;
revoke execute on function public.vm_xchg_blocker(uuid, uuid, uuid) from public;
revoke execute on function public.vm_xchg_check(uuid, jsonb) from public;
revoke execute on function public.vm_xchg_give(uuid, text, int, text) from public;
revoke execute on function public.vm_xchg_json(vm_exchanges, uuid) from public;
revoke execute on function public.vm_xchg_lock(uuid, uuid) from public;
do $$
declare r text; f text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      foreach f in array array['public.vm_trading_on()',
        'public.vm_terrain_overflow(public.vm_members, text, int)',
        'public.vm_xchg_blocker(uuid, uuid, uuid)',
        'public.vm_xchg_check(uuid, jsonb)',
        'public.vm_xchg_give(uuid, text, int, text)',
        'public.vm_xchg_json(vm_exchanges, uuid)',
        'public.vm_xchg_lock(uuid, uuid)'] loop
        execute format('revoke execute on function %s from %I', f, r);
      end loop;
      foreach f in array array['public.vm_xchg_open(uuid, text, uuid, uuid, uuid)',
        'public.vm_xchg_offer(uuid, text, uuid, uuid, uuid, jsonb)',
        'public.vm_xchg_accept(uuid, text, uuid, uuid, uuid, int)',
        'public.vm_xchg_cancel(uuid, text, uuid, uuid, uuid)',
        'public.vm_xchg_status(uuid, text, uuid, uuid, uuid)',
        'public.vm_drop(uuid, text, uuid, uuid, text, int)',
        'public.vm_pickup(uuid, text, uuid, uuid, uuid)',
        'public.vm_ground_near(uuid, text, uuid, uuid)'] loop
        execute format('grant execute on function %s to %I', f, r);
      end loop;
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
