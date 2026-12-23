-- GP-heal: at most four healing items carried in all. For the owner to run on the live realm; nothing here was applied by the PR.
-- One transaction, safe to run twice. It adds five functions, splits vm_add_item into vm_add_item (limited) and vm_put_item
-- (unlimited, import only), and replaces six functions with the same arguments. No table or column changes; no rows are touched,
-- so a character already carrying more than four keeps them. Generated from web/server/schema.sql: keep the two in step.
begin;

create or replace function vm_heal_cap() returns int language sql immutable as $$ select 4 $$;

create or replace function vm_is_heal(p_def text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from vm_item_defs where id = p_def and kind = 'consumable' and heal > 0)
$$;

create or replace function vm_heal_count(p_char uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(i.count), 0)::int from vm_items i join vm_item_defs d on d.id = i.def
   where i.character_id = p_char and d.kind = 'consumable' and d.heal > 0
$$;

create or replace function vm_room_for(p_char uuid, p_def text) returns int language sql stable security definer set search_path = public as $$
  select case when vm_is_heal(p_def) then greatest(0, vm_heal_cap() - vm_heal_count(p_char)) else 1000000 end
$$;

create or replace function vm_need_room(p_char uuid, p_def text, p_n int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if vm_room_for(p_char, p_def) < p_n then
    raise exception 'You can carry only % healing items', vm_heal_cap();
  end if;
end $$;

create or replace function vm_add_item(p_char uuid, p_def text, p_n int) returns int
language plpgsql security definer set search_path = public as $$
begin
  if p_n is null or p_n <= 0 then return 0; end if;
  return vm_put_item(p_char, p_def, least(p_n, vm_room_for(p_char, p_def)));
end $$;

create or replace function vm_put_item(p_char uuid, p_def text, p_n int) returns int
language plpgsql security definer set search_path = public as $$
declare v_d vm_item_defs; v_left int := p_n; v_r record; v_take int; v_seq int;
begin
  select * into v_d from vm_item_defs where id = p_def;
  if not found or p_n is null or p_n <= 0 then return 0; end if;
  if v_d.soulbound then
    if exists (select 1 from vm_items where character_id = p_char and def = p_def) then return 0; end if;
    update vm_characters set seq = seq + 1 where id = p_char returning seq into v_seq;
    insert into vm_items (character_id, uid, def, count, soulbound) values (p_char, 'i' || v_seq, p_def, 1, true)
      on conflict do nothing;
    return 1;
  end if;
  if v_d.stack > 1 then
    for v_r in select uid, count from vm_items where character_id = p_char and def = p_def and count < v_d.stack order by length(uid), uid loop
      exit when v_left <= 0;
      v_take := least(v_d.stack - v_r.count, v_left);
      update vm_items set count = count + v_take where character_id = p_char and uid = v_r.uid;
      v_left := v_left - v_take;
    end loop;
  end if;
  while v_left > 0 loop
    v_take := least(v_left, greatest(1, v_d.stack));
    update vm_characters set seq = seq + 1 where id = p_char returning seq into v_seq;
    insert into vm_items (character_id, uid, def, count) values (p_char, 'i' || v_seq, p_def, v_take);
    v_left := v_left - v_take;
  end loop;
  return p_n;
end $$;

create or replace function vm_import_character(p_player uuid, p_secret text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_it jsonb; v_src text := left(p_payload->>'source', 80); v_flags jsonb := coalesce(p_payload->'flags', '{}'::jsonb);
        v_cookie boolean := coalesce((v_flags->>'cookie')::boolean, false); v_def vm_item_defs; v_best text; v_shield text;
begin
  perform vm_auth(p_player, p_secret);
  -- a local save is client data: it can bring a character's look, name and early gear, never
  -- uniques, keys, late-tier items, experience or boss progress (those are earned in a world)
  v_cookie := false;
  if v_src is null or v_src !~ '^slot[0-2]:' then raise exception 'That save cannot be imported'; end if;
  select id into v_id from vm_characters where player_id = p_player and flags->>'imported' = v_src and not deleted;
  if found then return vm_char_json(v_id); end if;
  perform 1 from vm_players where id = p_player for update;
  if (select imports from vm_players where id = p_player) >= 3 then raise exception 'This device has already brought in its saves'; end if;
  if (select count(*) from vm_characters where player_id = p_player and not deleted) >= 6 then
    raise exception 'You already have six characters';
  end if;
  update vm_players set imports = imports + 1 where id = p_player;
  insert into vm_characters (player_id, name, look, flags, mana_max, kills, deaths, play_seconds)
  values (p_player, vm_clean_name(p_payload->>'name'), vm_clean_look(p_payload->'look'),
          jsonb_build_object('talked', coalesce((v_flags->>'talked')::boolean, false), 'imported', v_src),
          0,
          least(greatest(coalesce((p_payload->>'kills')::int, 0), 0), 100),
          least(greatest(coalesce((p_payload->>'deaths')::int, 0), 0), 1000),
          least(greatest(coalesce((p_payload->>'time')::int, 0), 0), 360000))
  returning id into v_id;
  -- at most 20 of each kind, however many times the save lists it; never crowns (they buy things)
  for v_it in select jsonb_build_object('def', e->>'def', 'count', sum(least(greatest(coalesce((e->>'count')::int, 1), 1), 20)))
              from jsonb_array_elements(case when jsonb_typeof(p_payload->'items') = 'array' then p_payload->'items' else '[]'::jsonb end) e
              group by e->>'def' loop
    select * into v_def from vm_item_defs where id = v_it->>'def';
    -- only what a first-release save could hold, and one of each piece of gear
    continue when not found or not (v_def.id = any (array['mat_wood','mat_flint','mat_fibre','mat_stone','mat_bone','mat_leather',
      'mat_copper','wpn_stone_knife','wpn_stone_pick','wpn_copper_pick','wpn_copper_sword','arm_stump_shield','cons_bandage']));
    perform vm_put_item(v_id, v_def.id, least((v_it->>'count')::int, case when v_def.stack = 1 then 1 else 20 end));
  end loop;
  perform vm_add_item(v_id, 'arm_cloth', 1);
  update vm_items set equipped = true where character_id = v_id and def = 'arm_cloth';
  select i.def into v_best from vm_items i join vm_item_defs d on d.id = i.def
    where i.character_id = v_id and d.slot = 'main' and d.moveset not like '%pick%' order by d.damage desc limit 1;
  if v_best is not null then perform vm_equip_def(v_id, v_best); end if;
  select i.def into v_shield from vm_items i join vm_item_defs d on d.id = i.def where i.character_id = v_id and d.slot = 'off' limit 1;
  if v_shield is not null then perform vm_equip_def(v_id, v_shield); end if;
  return vm_char_json(v_id);
end $$;

create or replace function vm_craft(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_recipe text, p_station text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_r vm_recipes; v_in record; v_m vm_members; v_d vm_item_defs; v_n int; v_mod text;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  perform vm_lock_char(p_char);
  select * into v_r from vm_recipes where id = p_recipe;
  if not found then raise exception 'Unknown recipe'; end if;
  if v_r.station <> 'hand' then
    if v_m.x is null or not exists (select 1 from vm_stations s where s.kind = v_r.station and s.zone = v_m.zone
                                     and vm_dist(v_m.x, v_m.z, s.x, s.z) <= s.r + 8) then
      raise exception 'station';
    end if;
  end if;
  select * into v_d from vm_item_defs where id = v_r.out_item;
  if v_d.soulbound and exists (select 1 from vm_items where character_id = p_char and def = v_r.out_item) then
    raise exception 'You already have one';
  end if;
  for v_in in select item, n from vm_recipe_inputs where recipe = p_recipe loop
    if vm_count(p_char, v_in.item) < v_in.n then raise exception 'materials'; end if;
  end loop;
  for v_in in select item, n from vm_recipe_inputs where recipe = p_recipe loop
    if not vm_take_item(p_char, v_in.item, v_in.n) then raise exception 'materials'; end if;
  end loop;
  v_n := greatest(1, coalesce(v_r.n, 1));
  -- counted once the inputs are gone: a draught brewed from a draught takes no new room. A refusal undoes the take.
  perform vm_need_room(p_char, v_r.out_item, v_n);
  perform vm_add_item(p_char, v_r.out_item, v_n);
  select * into v_d from vm_item_defs where id = v_r.out_item;
  -- a smith's or armourer's piece sometimes comes out better than the recipe promised
  if v_r.station in ('forge', 'blacksmith', 'armourer') and v_d.kind in ('weapon', 'armour') and v_d.stack = 1 and not v_d.soulbound
     and v_d.moveset not like '%pick%' and random() < 0.25 then
    select id into v_mod from vm_mods where on_kind = v_d.kind order by random() limit 1;
    update vm_items set mod = v_mod
      where character_id = p_char and uid = (select uid from vm_items where character_id = p_char and def = v_r.out_item and mod is null
                                             order by length(uid) desc, uid desc limit 1);
  end if;
  if v_d.slot <> 'none' and v_d.moveset not like '%pick%' then perform vm_equip_def(p_char, v_r.out_item); end if;
  return jsonb_build_object('items', vm_items_json(p_char), 'made', v_r.out_item, 'n', v_n, 'mod', v_mod);
end $$;

create or replace function vm_trade(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_trade text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_t vm_trades; v_in record;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  perform vm_lock_char(p_char);
  select * into v_t from vm_trades where id = p_trade;
  if not found then raise exception 'Unknown trade'; end if;
  for v_in in select item, n from vm_trade_inputs where trade = p_trade loop
    if vm_count(p_char, v_in.item) < v_in.n then raise exception 'You do not have enough'; end if;
  end loop;
  for v_in in select item, n from vm_trade_inputs where trade = p_trade loop
    if not vm_take_item(p_char, v_in.item, v_in.n) then raise exception 'You do not have enough'; end if;
  end loop;
  -- counted once what is given is gone; a refusal undoes the take
  perform vm_need_room(p_char, v_t.get_item, v_t.get_n);
  perform vm_add_item(p_char, v_t.get_item, v_t.get_n);
  return jsonb_build_object('items', vm_items_json(p_char));
end $$;

create or replace function vm_loot(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_mob text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_s vm_mob_spawns; v_w vm_worlds; v_dead jsonb; v_r record; v_drops jsonb := '[]'::jsonb; v_until timestamptz; v_xp int; v_level int;
        v_m vm_members; v_got int; v_full int := 0;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  select * into v_s from vm_mob_spawns where key = p_mob;
  if not found then raise exception 'Unknown foe'; end if;
  -- only someone in the foe's zone and near its ground can claim it (foes chase, so the reach is wide)
  if v_m.x is null or v_m.zone is distinct from coalesce(v_s.zone, v_m.zone)
     or (v_s.x is not null and vm_dist(v_m.x, v_m.z, v_s.x, v_s.z) > 70 + 9.5 * least(extract(epoch from now() - v_m.pos_at), 6)) then
    raise exception 'That foe is not near you';
  end if;
  select * into v_w from vm_worlds where id = p_world for update;
  perform vm_lock_char(p_char);
  v_dead := v_w.dead_mobs -> p_mob;
  if v_dead is not null and (jsonb_typeof(v_dead) = 'null' or (v_dead #>> '{}')::timestamptz > now()) then
    return jsonb_build_object('items', vm_items_json(p_char), 'drops', '[]'::jsonb, 'dup', true, 'xp_gained', 0,
                              'level', (select vm_level_of(xp) from vm_characters where id = p_char), 'crowns', vm_count(p_char, 'coin_crown'));
  end if;
  v_until := case when v_s.respawns then now() + interval '150 seconds' else null end;
  update vm_worlds set dead_mobs = dead_mobs || jsonb_build_object(p_mob, v_until), updated_at = now() where id = p_world;
  for v_r in select item, n, chance from vm_loot where kind = v_s.kind loop
    if random() < v_r.chance then
      v_got := vm_add_item(p_char, v_r.item, v_r.n);
      v_full := v_full + v_r.n - v_got;
      if v_got > 0 then v_drops := v_drops || jsonb_build_array(jsonb_build_object('item', v_r.item, 'n', v_got)); end if;
    end if;
  end loop;
  v_xp := coalesce((select xp from vm_mob_kinds where kind = v_s.kind), 0);
  update vm_characters set kills = kills + 1,
                           kill_counts = kill_counts || jsonb_build_object(v_s.kind, coalesce((kill_counts->>v_s.kind)::int, 0) + 1)
    where id = p_char;
  v_level := vm_add_xp(p_char, v_xp);
  return jsonb_build_object('items', vm_items_json(p_char), 'drops', v_drops, 'full', v_full, 'dup', false, 'xp_gained', v_xp, 'level', v_level,
                            'xp', (select xp from vm_characters where id = p_char), 'crowns', vm_count(p_char, 'coin_crown'));
end $$;

create or replace function vm_member_flag(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_flag text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_r record; v_drops jsonb := '[]'::jsonb; v_zone text; v_x real; v_z real; v_got int; v_full int := 0;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  select * into v_m from vm_members where world_id = p_world and character_id = p_char and left_at is null for update;
  if not found then raise exception 'Not in this world'; end if;
  perform vm_lock_char(p_char);
  if p_flag in ('shrine', 'entered') then
    null;
  else
    if p_flag like 'sh\_%' then
      select zone, x, z into v_zone, v_x, v_z from vm_shrines where id = substr(p_flag, 4);
    else
      select zone, x, z into v_zone, v_x, v_z from vm_cache_spots where cache = p_flag;
    end if;
    if not found then raise exception 'Unknown flag'; end if;
    if v_m.zone <> v_zone or v_m.x is null or vm_dist(v_m.x, v_m.z, v_x, v_z) > 6 + 8 then raise exception 'Too far away'; end if;
  end if;
  if not (v_m.flags ? p_flag) then
    -- a cache is opened once, so it stays shut until all of its healing items fit: nothing in it is lost
    if (select coalesce(sum(n), 0) from vm_caches where cache = p_flag and vm_is_heal(item)) > vm_room_for(p_char, 'cons_bandage') then
      raise exception 'You can carry only % healing items', vm_heal_cap();
    end if;
    for v_r in select item, n from vm_caches where cache = p_flag loop
      v_got := vm_add_item(p_char, v_r.item, v_r.n);
      v_full := v_full + v_r.n - v_got;
      if v_got > 0 then v_drops := v_drops || jsonb_build_array(jsonb_build_object('item', v_r.item, 'n', v_got)); end if;
    end loop;
    update vm_members set flags = flags || jsonb_build_object(p_flag, true) where world_id = p_world and character_id = p_char;
  end if;
  return jsonb_build_object('items', vm_items_json(p_char), 'drops', v_drops, 'full', v_full,
                            'flags', (select flags from vm_members where world_id = p_world and character_id = p_char));
end $$;

create or replace function vm_buy(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_shop text, p_item text, p_n int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_s vm_shops; v_price int; v_d vm_item_defs; v_cost int;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  select * into v_s from vm_shops where id = p_shop;
  if not found then raise exception 'No such shop'; end if;
  if v_m.zone <> v_s.zone or v_m.x is null or vm_dist(v_m.x, v_m.z, v_s.x, v_s.z) > 6 + 8 then raise exception 'Stand at the counter'; end if;
  select price into v_price from vm_shop_stock where shop = p_shop and item = p_item;
  select * into v_d from vm_item_defs where id = p_item;
  if v_price is null or v_price <= 0 or v_d.id is null or v_d.soulbound or v_d.kind = 'coin' then raise exception 'Not for sale here'; end if;
  if p_n is null or p_n < 1 or p_n > 20 then raise exception 'Buy between 1 and 20'; end if;
  v_cost := v_price * p_n;
  perform vm_lock_char(p_char);
  perform vm_need_room(p_char, p_item, p_n);
  if vm_count(p_char, 'coin_crown') < v_cost then raise exception 'You cannot afford that'; end if;
  perform vm_take_item(p_char, 'coin_crown', v_cost);
  perform vm_add_item(p_char, p_item, p_n);
  return jsonb_build_object('items', vm_items_json(p_char), 'crowns', vm_count(p_char, 'coin_crown'), 'item', p_item, 'n', p_n, 'cost', v_cost);
end $$;

-- the new functions are internal: the same revoke-all, grant-the-API pass as schema.sql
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
