-- MP-06 bounded HP persistence; apply after MP-03. Generated from schema.sql by build.mjs.

-- Safe to run more than once; no existing saved HP is changed.

begin;

alter table vm_characters add column if not exists last_hp_at timestamptz not null default now();

alter table vm_characters add column if not exists hp_heal_overflow double precision not null default 0;

create or replace function vm_sync_stats(p_char uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_l int; v_max_hp int;
begin
  select vm_level_of(xp) into v_l from vm_characters where id = p_char;
  if v_l is null then return null; end if;
  v_max_hp := 100 + 9 * (v_l - 1);
  update vm_characters set max_hp = v_max_hp,
                           hp = case when max_hp < v_max_hp then v_max_hp else hp end,
                           last_hp_at = case when max_hp < v_max_hp then clock_timestamp() else last_hp_at end,
                           hp_heal_overflow = case when max_hp < v_max_hp then 0 else hp_heal_overflow end,
                           mana_max = case when mana_max > 0 then 30 + 2 * (v_l - 1) else 0 end
    where id = p_char and (max_hp <> v_max_hp or (mana_max > 0 and mana_max <> 30 + 2 * (v_l - 1)));
  return v_l;
end $$;

create or replace function vm_save_health(p_char uuid, p_hp real, p_play int) returns void
language plpgsql set search_path = public as $$
declare v_c vm_characters; v_at timestamptz; v_cap double precision; v_hp real;
begin
  select * into strict v_c from vm_characters where id = p_char for update;
  v_at := greatest(v_c.last_hp_at, clock_timestamp());
  v_hp := least(v_c.hp, v_c.max_hp);
  if p_hp is not null then
    -- Passive heal is at most 2 HP/sec (Game.ts); vm_use already credits its heal to hp.
    v_cap := least(v_c.max_hp, v_c.hp + v_c.hp_heal_overflow + 2 * extract(epoch from v_at - v_c.last_hp_at));
    v_hp := least(greatest(p_hp, 0), v_cap);
    if p_hp > v_cap then
      raise log 'MP-06 HP clamped for character %: reported %, allowed %', p_char, p_hp, v_cap;
    end if;
  end if;
  update vm_characters set hp = v_hp,
    last_hp_at = case when p_hp is null then last_hp_at else v_at end,
    hp_heal_overflow = case when p_hp is null then hp_heal_overflow else 0 end,
    play_seconds = play_seconds + least(greatest(coalesce(p_play, 0), 0), 60), updated_at = now()
    where id = p_char;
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
  perform vm_save_health(p_char, p_hp, p_play);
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

create or replace function vm_rest(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_w vm_worlds; v_h real;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  select * into v_w from vm_worlds where id = p_world for update;
  select * into v_m from vm_members
    where world_id = p_world and character_id = p_char and left_at is null
      and last_seen > now() - interval '40 seconds' for update;
  if not found then raise exception 'Not active in this world'; end if;
  if v_m.zone <> 'over' or v_m.x is null or vm_dist(v_m.x, v_m.z, -7.4, -11.9) > 16 then raise exception 'Your bedroll is in Hearthfen'; end if;
  perform vm_tick(p_world);
  select * into v_w from vm_worlds where id = p_world;
  perform vm_lock_char(p_char);
  update vm_characters set hp = max_hp, last_hp_at = clock_timestamp(), hp_heal_overflow = 0, updated_at = now()
    where id = p_char;
  if exists (select 1 from vm_members where world_id = p_world and character_id <> p_char and player_id <> p_player
             and left_at is null and last_seen > now() - interval '40 seconds') then
    return jsonb_build_object('hour', v_w.hour, 'day', v_w.day, 'slept', false);
  end if;
  v_h := case when v_w.hour > 18 or v_w.hour < 6 then 6.6 else v_w.hour + 2 end;
  update vm_worlds set hour = v_h, day = day + case when v_w.hour > 18 then 1 else 0 end, clock_at = now(), updated_at = now()
    where id = p_world returning * into v_w;
  return jsonb_build_object('hour', v_w.hour, 'day', v_w.day, 'slept', true);
end $$;

create or replace function vm_use(p_player uuid, p_secret text, p_char uuid, p_uid text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_d vm_item_defs; v_heal int; v_maker uuid; v_bonus int := 0;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_lock_char(p_char);
  select d.* into v_d from vm_items i join vm_item_defs d on d.id = i.def where i.character_id = p_char and i.uid = p_uid;
  if not found then raise exception 'You do not have that'; end if;
  if v_d.kind = 'consumable' and v_d.heal > 0 then
    v_heal := v_d.heal;
    -- J1-2: a maker-made consumable heals heal_bonus_pct more (floor). Read before the take, which
    -- deletes an emptied row; read through to_jsonb so this still runs on a realm without the column.
    select (to_jsonb(i) ->> 'maker')::uuid into v_maker from vm_items i where i.character_id = p_char and i.uid = p_uid;
    if v_maker is not null then
      v_bonus := v_heal * coalesce((vm_maker_cfg() ->> 'heal_bonus_pct')::int, 20) / 100;
      v_heal := v_heal + v_bonus;
    end if;
    -- from the stack that was used, so the mark read above is the one consumed
    if not vm_take_item(p_char, v_d.id, 1, p_uid) then raise exception 'You do not have that'; end if;
    -- Keep the RPC's immediate save; any heal clipped here still counts once toward the next heartbeat.
    update vm_characters set hp = least(max_hp, hp + v_heal),
      hp_heal_overflow = hp_heal_overflow + greatest(0, hp + v_heal - max_hp)
      where id = p_char;
  elsif v_d.slot <> 'none' then
    perform vm_equip_uid(p_char, p_uid);
  end if;
  return jsonb_build_object('items', vm_items_json(p_char), 'heal', case when v_d.kind = 'consumable' then coalesce(v_heal, v_d.heal) else 0 end,
                            'maker_bonus', v_bonus);
end $$;

create or replace function vm_died(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  -- you wake somewhere else: the next heartbeat must be at a wake point (see vm_heartbeat).
  -- Member before character (lock order).
  update vm_members set x = null, z = null where world_id = p_world and character_id = p_char and left_at is null;
  perform vm_lock_char(p_char);
  update vm_characters set deaths = deaths + 1, hp = max_hp, last_hp_at = clock_timestamp(),
    hp_heal_overflow = 0, updated_at = now() where id = p_char;
  return vm_char_json(p_char);
end $$;

do $$
declare f record; api text[] := array['vm_register','vm_profile','vm_create_character','vm_import_character','vm_delete_character','vm_character',
  'vm_create_world','vm_join','vm_enter','vm_heartbeat','vm_leave','vm_gather','vm_craft','vm_equip','vm_use','vm_trade','vm_loot',
  'vm_world_flag','vm_char_flag','vm_member_flag','vm_boss_hit','vm_boss_reset','vm_died','vm_leave_world','vm_kick','vm_rest','vm_delete_world','vm_enchant',
  'vm_quest','vm_quest_sync','vm_buy','vm_sell','vm_travel','vm_shrine_rest','vm_mine','vm_claim_runner','vm_peer_sessions'];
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
