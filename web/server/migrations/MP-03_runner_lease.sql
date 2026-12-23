-- MP-03 runner lease: what a realm built before it needs. Cut from web/server/schema.sql by

-- web/server/migrations/build.mjs; do not edit by hand. Safe to run more than once. Running the

-- whole of schema.sql does the same and more.

begin;

alter table vm_members add column if not exists run_zone text;

alter table vm_members add column if not exists run_cid text;

alter table vm_members add column if not exists run_until timestamptz;

create or replace function vm_lease_ms() returns int language sql immutable set search_path = pg_catalog as $$ select 6000 $$;

create or replace function vm_lease_of(p_world uuid, p_zone text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('zone', m.run_zone, 'cid', m.run_cid, 'ch', m.character_id,
                            'ms', ceil(extract(epoch from m.run_until - now()) * 1000)::int)
    from vm_members m
   where m.world_id = p_world and m.run_zone = p_zone and m.run_until > now() and m.left_at is null
   order by m.run_until desc limit 1
$$;

create or replace function vm_claim_runner(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_zone text, p_cid text,
                                           p_release boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_held jsonb;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  if p_cid is null or length(p_cid) < 4 or length(p_cid) > 40 then raise exception 'Bad connection id'; end if;
  -- one claim at a time per world, so two claimants cannot both be granted
  perform 1 from vm_worlds where id = p_world for update;
  select * into v_m from vm_members where world_id = p_world and character_id = p_char and left_at is null for update;
  if not found then raise exception 'Not in this world'; end if;
  if p_release then
    update vm_members set run_zone = null, run_cid = null, run_until = null
      where world_id = p_world and character_id = p_char and run_zone = p_zone and run_cid = p_cid;
    return jsonb_build_object('granted', false, 'lease', vm_lease_of(p_world, p_zone));
  end if;
  -- only a zone the server has this member standing in (the heartbeat's position check decides that)
  if v_m.zone is distinct from p_zone then
    return jsonb_build_object('granted', false, 'why', 'zone', 'lease', vm_lease_of(p_world, p_zone));
  end if;
  select vm_lease_of(p_world, p_zone) into v_held;
  if v_held is not null and (v_held->>'ch')::uuid <> p_char then
    return jsonb_build_object('granted', false, 'lease', v_held);
  end if;
  -- the same character on another connection: a reopened tab takes its own lease over once the old
  -- connection has stopped renewing (it renews every 2 s); two live tabs do not take it from each other
  if v_held is not null and v_held->>'cid' <> p_cid and (v_held->>'ms')::int > vm_lease_ms() - 2500 then
    return jsonb_build_object('granted', false, 'lease', v_held);
  end if;
  -- free, lapsed, or mine
  update vm_members set run_zone = p_zone, run_cid = p_cid, run_until = now() + vm_lease_ms() * interval '1 millisecond'
    where world_id = p_world and character_id = p_char;
  return jsonb_build_object('granted', true, 'lease', vm_lease_of(p_world, p_zone));
end $$;

create or replace function vm_heartbeat(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_x real, p_z real, p_yaw real,
                                        p_dungeon boolean default null, p_hp real default null, p_play int default 0,
                                        p_zone text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_dt double precision; v_ok boolean := true; v_w vm_worlds; v_zone text; v_z vm_zones;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_tick(p_world);
  select * into v_w from vm_worlds where id = p_world;
  select * into v_m from vm_members where world_id = p_world and character_id = p_char and left_at is null for update;
  if not found then raise exception 'Not in this world'; end if;
  v_zone := coalesce(p_zone, case when coalesce(p_dungeon, false) then 'castle' else 'over' end);
  v_dt := greatest(0.2, extract(epoch from now() - v_m.pos_at));
  select * into v_z from vm_zones where id = v_zone;
  if not found or p_x is null or p_z is null
     or p_x - v_z.ox < v_z.min_x - 30 or p_x - v_z.ox > v_z.max_x + 30 or p_z < v_z.min_z - 30 or p_z > v_z.max_z + 30 then
    -- an unknown zone, or a position that is not in the zone it claims
    v_ok := false;
  elsif v_m.x is null then
    -- a first entry or a wake after a fall: only at a place you can wake (the bedroll and the
    -- start of the road, a shrine you know, or a doorway of the zone you wake in)
    if not (
         (v_zone = 'over' and least(vm_dist(p_x, p_z, 1.5, -22), vm_dist(p_x, p_z, -7.4, -11.9)) < 25)
      or exists (select 1 from vm_shrines s where s.zone = v_zone and vm_shrine_known(v_m.flags, s.id) and vm_dist(p_x, p_z, s.x, s.z) < 25)
      -- the front door of a dungeon, out in a zone this world has opened the way to
      or (not v_z.indoor and exists (
            with recursive open_zones(z) as (
              select 'over'::text
              union
              select p2.to_zone from vm_portals p2 join open_zones o on p2.from_zone = o.z
                where p2.flag is null or coalesce((v_w.flags->>p2.flag)::boolean, false))
            select 1 from vm_portals p join vm_zones tz on tz.id = p.to_zone
              where p.from_zone = v_zone and tz.indoor and vm_dist(p_x, p_z, p.x, p.z) < p.r + 20
                and v_zone in (select z from open_zones)))) then
      v_ok := false;
    end if;
  elsif v_m.zone = v_zone then
    if vm_dist(p_x, p_z, v_m.x, v_m.z) > 9.5 * v_dt + 8 then v_ok := false; end if;
  elsif not exists (select 1 from vm_portals p
                    where p.from_zone = v_m.zone and p.to_zone = v_zone
                      and vm_dist(v_m.x, v_m.z, p.x, p.z) < p.r + 12 + 9.5 * least(v_dt, 6)
                      and (p.flag is null or coalesce((v_w.flags->>p.flag)::boolean, false))) then
    v_ok := false;
  end if;
  if v_ok then
    update vm_members set x = p_x, z = p_z, yaw = coalesce(p_yaw, yaw), zone = v_zone, dungeon = (v_zone = 'castle'),
                          pos_at = now(), last_seen = now()
      where world_id = p_world and character_id = p_char;
  else
    update vm_members set last_seen = now() where world_id = p_world and character_id = p_char;
  end if;
  update vm_characters set hp = least(greatest(coalesce(p_hp, hp), 0), max_hp),
                           play_seconds = play_seconds + least(greatest(coalesce(p_play, 0), 0), 60), updated_at = now()
    where id = p_char;
  -- MP-03: a lease on a zone this member has left is given up. The heartbeat does not renew a lease: it does
  -- not know which connection is calling, and a second tab would keep a closed tab's lease alive.
  if v_m.run_zone is not null and v_m.run_zone is distinct from (case when v_ok then v_zone else v_m.zone end) then
    update vm_members set run_zone = null, run_cid = null, run_until = null where world_id = p_world and character_id = p_char;
  end if;
  select * into v_w from vm_worlds where id = p_world;
  return jsonb_build_object('ok', v_ok, 'zone', case when v_ok then v_zone else v_m.zone end,
    'hour', v_w.hour, 'day', v_w.day, 'flags', v_w.flags, 'boss', v_w.boss, 'now', now(),
    'lease', vm_lease_of(p_world, case when v_ok then v_zone else v_m.zone end),
    'online', (select count(*) from vm_members where world_id = p_world and last_seen > now() - interval '40 seconds'));
end $$;

create or replace function vm_leave(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  update vm_members set last_seen = now() - interval '10 minutes', run_zone = null, run_cid = null, run_until = null
    where world_id = p_world and character_id = p_char;
end $$;

-- the client may call vm_claim_runner; everything internal stays closed

do $$
declare f record; api text[] := array['vm_register','vm_profile','vm_create_character','vm_import_character','vm_delete_character','vm_character',
  'vm_create_world','vm_join','vm_enter','vm_heartbeat','vm_leave','vm_gather','vm_craft','vm_equip','vm_use','vm_trade','vm_loot',
  'vm_world_flag','vm_char_flag','vm_member_flag','vm_boss_hit','vm_boss_reset','vm_died','vm_leave_world','vm_kick','vm_rest','vm_delete_world','vm_enchant',
  'vm_quest','vm_quest_sync','vm_buy','vm_sell','vm_travel','vm_shrine_rest','vm_mine','vm_claim_runner','vm_peer_sessions','vm_mob_engage','vm_mob_killed','vm_mob_reward','vm_boss_rules','vm_down','vm_revive_start','vm_revive_finish','vm_revive_cancel','vm_down_status','vm_encounter_join','vm_parry','vm_content',
  'vm_xchg_open','vm_xchg_offer','vm_xchg_accept','vm_xchg_cancel','vm_xchg_status','vm_drop','vm_pickup','vm_ground_near',
  'vm_talent','vm_mark_note','vm_progress_sync',
  'vm_pantry_list','vm_pantry'];
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'vm\_%' loop
    execute format('revoke execute on function %s from public', f.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke execute on function %s from anon', f.sig); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke execute on function %s from authenticated', f.sig); end if;
    if f.proname = any (api) then
      if exists (select 1 from pg_roles where rolname = 'anon') then execute format('grant execute on function %s to anon', f.sig); end if;
      if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('grant execute on function %s to authenticated', f.sig); end if;
    end if;
  end loop;
end $$;

commit;

