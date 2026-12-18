-- BAG-20: the backpack holds 20 stacks. For the owner to run on the live realm; nothing here was applied by the PR.

-- One transaction, safe to run twice. Adds vm_bag_slots, vm_takes_slot, vm_bag_used, vm_slot_room, vm_room_why,

-- vm_list_room_why and vm_grant_item, and replaces eleven functions with the same arguments. No table or column changes and

-- no rows are touched: a character already carrying more than 20 stacks keeps every one and only stops taking new ones.

-- Generated from web/server/schema.sql: keep the two in step (server/bag-slots.test.mjs checks).

begin;

create or replace function vm_bag_slots() returns int language sql immutable as $$ select 20 $$;

create or replace function vm_takes_slot(p_def text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from vm_item_defs where id = p_def and kind not in ('coin', 'key'))
$$;

create or replace function vm_bag_used(p_char uuid) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from vm_items i join vm_item_defs d on d.id = i.def
   where i.character_id = p_char and not i.equipped and d.kind not in ('coin', 'key')
$$;

create or replace function vm_slot_room(p_char uuid, p_def text) returns int language sql stable security definer set search_path = public as $$
  select case when not vm_takes_slot(p_def) then 1000000 else
    coalesce((select sum(greatest(d.stack, 1) - i.count) from vm_items i join vm_item_defs d on d.id = i.def
               where i.character_id = p_char and i.def = p_def and not i.equipped and i.mod is null and d.stack > 1 and i.count < d.stack), 0)::int
    + greatest(0, vm_bag_slots() - vm_bag_used(p_char)) * (select greatest(stack, 1) from vm_item_defs where id = p_def)
  end
$$;

create or replace function vm_room_for(p_char uuid, p_def text) returns int language sql stable security definer set search_path = public as $$
  select least(case when vm_is_heal(p_def) then greatest(0, vm_heal_cap() - vm_heal_count(p_char)) else 1000000 end, vm_slot_room(p_char, p_def))
$$;

create or replace function vm_room_why(p_char uuid, p_def text) returns text language sql stable security definer set search_path = public as $$
  select case when vm_is_heal(p_def) and vm_heal_cap() - vm_heal_count(p_char) <= vm_slot_room(p_char, p_def) then format('You can carry only %s healing items', vm_heal_cap())
              else format('Your backpack is full (%s/%s slots)', least(vm_bag_used(p_char), vm_bag_slots()), vm_bag_slots()) end
$$;

create or replace function vm_need_room(p_char uuid, p_def text, p_n int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if vm_room_for(p_char, p_def) < p_n then
    raise exception '%', vm_room_why(p_char, p_def);
  end if;
end $$;

create or replace function vm_list_room_why(p_char uuid, p_list jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_free int := vm_bag_slots() - vm_bag_used(p_char); v_heal int := vm_heal_cap() - vm_heal_count(p_char);
        v_e jsonb; v_d vm_item_defs; v_want int; v_n int; v_top int; v_size int; v_new int; v_seen jsonb := '{}'::jsonb;
begin
  for v_e in select value from jsonb_array_elements(coalesce(p_list, '[]'::jsonb)) loop
    select * into v_d from vm_item_defs where id = v_e->>0;
    v_want := coalesce((v_e->>1)::int, 1);
    if not found or v_want <= 0 then continue; end if;
    if v_d.kind = 'consumable' and v_d.heal > 0 then
      v_heal := v_heal - v_want;
      if v_heal < 0 then return format('You can carry only %s healing items', vm_heal_cap()); end if;
    end if;
    if v_d.kind in ('coin', 'key') then continue; end if;
    v_size := greatest(v_d.stack, 1);
    v_top := case when v_seen ? v_d.id then (v_seen->>v_d.id)::int
                  when v_size > 1 then coalesce((select sum(v_size - count) from vm_items where character_id = p_char and def = v_d.id
                                                  and not equipped and mod is null and count < v_size), 0)::int
                  else 0 end;
    v_n := v_want - least(v_top, v_want);
    v_top := v_top - least(v_top, v_want);
    v_new := (v_n + v_size - 1) / v_size;
    v_free := v_free - v_new;
    v_seen := v_seen || jsonb_build_object(v_d.id, v_top + v_new * v_size - v_n);
  end loop;
  if v_free < 0 then return format('Your backpack is full (%s/%s slots)', least(vm_bag_used(p_char), vm_bag_slots()), vm_bag_slots()); end if;
  return null;
end $$;

create or replace function vm_grant_item(p_char uuid, p_def text, p_n int) returns int
language plpgsql security definer set search_path = public as $$
begin
  if p_n is null or p_n <= 0 then return 0; end if;
  return vm_put_item(p_char, p_def, least(p_n, case when vm_is_heal(p_def) then greatest(0, vm_heal_cap() - vm_heal_count(p_char)) else p_n end));
end $$;

create or replace function vm_gather(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_node text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c vm_characters; v_n vm_nodes; v_w vm_worlds; v_st jsonb; v_left int; v_regrow timestamptz; v_m vm_members;
begin
  v_c := vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  select * into v_n from vm_nodes where id = p_node;
  if not found then raise exception 'Nothing to gather there'; end if;
  -- Hearthfen's hand-placed nodes have no position in the data: those are checked by zone only
  if v_m.x is null or v_m.zone is distinct from coalesce(v_n.zone, 'over')
     or (v_n.x is not null and vm_dist(v_m.x, v_m.z, v_n.x, v_n.z) > 6 + 9.5 * least(extract(epoch from now() - v_m.pos_at), 2)) then
    raise exception 'Too far away';
  end if;
  select * into v_w from vm_worlds where id = p_world for update;
  perform vm_lock_char(p_char);
  select * into v_c from vm_characters where id = p_char;
  if v_n.seal is not null and not coalesce((v_w.flags->>'cookie')::boolean, false) then raise exception 'sealed'; end if;
  if v_n.tier >= 2 and (case when v_n.tool = 'axe' then vm_axe_tier(p_char) else vm_pick_tier(p_char) end) < v_n.tier then raise exception 'tier'; end if;
  if (v_c.flags->>'gather_at') is not null and (v_c.flags->>'gather_at')::timestamptz > now() - interval '350 milliseconds' then
    raise exception 'too fast';
  end if;
  perform vm_need_room(p_char, v_n.item, 1);
  v_st := v_w.nodes -> p_node;
  if v_st is null or (v_st->>'regrow_at')::timestamptz <= now() then v_left := v_n.max_left; else v_left := (v_st->>'left')::int; end if;
  if v_left <= 0 then raise exception 'spent'; end if;
  v_left := v_left - 1;
  v_regrow := now() + interval '75 seconds';
  update vm_worlds set nodes = nodes || jsonb_build_object(p_node, jsonb_build_object('left', v_left, 'regrow_at', v_regrow)), updated_at = now()
    where id = p_world;
  perform vm_add_item(p_char, v_n.item, 1);
  update vm_characters set flags = flags || jsonb_build_object('gather_at', now()) where id = p_char;
  return jsonb_build_object('items', vm_items_json(p_char), 'item', v_n.item,
                            'node', jsonb_build_object('id', p_node, 'left', v_left, 'regrow_at', v_regrow), 'now', now());
end $$;

create or replace function vm_mine(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_node text, p_strike uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_c vm_characters; v_m vm_members; v_d vm_mine_defs; v_s vm_mine_state;
  v_receipt text; v_tier int; v_drop jsonb; v_got int; v_drops jsonb := '[]'::jsonb;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  if p_node is null and p_strike is null then
    return jsonb_build_object('mining', 1, 'now', now(), 'nodes',
      coalesce((select jsonb_agg(jsonb_build_object('id', node, 'left', hits_left, 'regrow_at', regrow_at))
        from vm_mine_state where character_id = p_char and (regrow_at is null or regrow_at > now())), '[]'::jsonb));
  end if;
  if p_strike is null then raise exception 'Missing mining strike'; end if;
  select * into v_d from vm_mine_defs where id = p_node;
  if not found then raise exception 'No known ore seam'; end if;

  perform vm_lock_char(p_char);
  select * into v_c from vm_characters where id = p_char;
  select * into v_s from vm_mine_state where character_id = p_char and node = p_node;
  if v_s.hits_left is null or v_s.regrow_at <= now() then
    v_s.hits_left := v_d.hits;
    v_s.regrow_at := now();
  end if;

  -- Serialized under the character lock. A replay refreshes the bag and the seam but never strikes again.
  select node into v_receipt from vm_mine_strikes where character_id = p_char and strike = p_strike;
  if v_receipt is not null and v_receipt <> p_node then raise exception 'Mining strike already used'; end if;
  if v_receipt is null then
    if v_m.zone is distinct from v_d.zone or v_m.x is null or v_m.z is null or v_m.pos_at is null
      or v_m.pos_at < now() - interval '10 seconds' or vm_dist(v_m.x, v_m.z, v_d.x, v_d.z) > 3.3 then
      raise exception 'Too far from the seam';
    end if;
    select coalesce(max(d.tier), 0) into v_tier from vm_items i join vm_item_defs d on i.def = d.id
      where i.character_id = p_char and i.equipped and d.slot = 'main' and d.moveset like '%pick%';
    if v_tier < v_d.tier then raise exception 'Equip a stronger pick'; end if;
    if (v_c.flags->>'mine_at')::timestamptz > now() - interval '350 milliseconds' then raise exception 'Mining too fast'; end if;
    insert into vm_mine_strikes(character_id, strike, node) values (p_char, p_strike, p_node);
    update vm_characters set flags = flags || jsonb_build_object('mine_at', now()) where id = p_char;
    if v_s.hits_left <= 0 then
      return jsonb_build_object('items', vm_items_json(p_char), 'drops', v_drops, 'now', now(),
        'node', jsonb_build_object('id', p_node, 'left', 0, 'regrow_at', v_s.regrow_at));
    end if;

    v_s.hits_left := greatest(0, v_s.hits_left - least(2, 1 + v_tier - v_d.tier));
    v_s.regrow_at := case when v_s.hits_left = 0 then now() + v_d.reset_seconds * interval '1 second' end;
    if v_s.hits_left = 0 and vm_list_room_why(p_char, v_d.drops) is not null then raise exception '%', vm_list_room_why(p_char, v_d.drops); end if;
    insert into vm_mine_state(character_id, node, hits_left, regrow_at)
      values (p_char, p_node, v_s.hits_left, v_s.regrow_at)
      on conflict (character_id, node) do update set hits_left = excluded.hits_left, regrow_at = excluded.regrow_at;
    if v_s.hits_left = 0 then
      for v_drop in select value from jsonb_array_elements(v_d.drops) loop
        v_got := vm_add_item(p_char, v_drop->>0, (v_drop->>1)::int);
        if v_got > 0 then v_drops := v_drops || jsonb_build_array(jsonb_build_array(v_drop->>0, v_got)); end if;
      end loop;
    end if;
  end if;
  return jsonb_build_object('items', vm_items_json(p_char), 'drops', v_drops, 'now', now(),
    'node', jsonb_build_object('id', p_node, 'left', v_s.hits_left, 'regrow_at', v_s.regrow_at));
end $$;

create or replace function vm_member_flag(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_flag text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_r record; v_drops jsonb := '[]'::jsonb; v_zone text; v_x real; v_z real; v_got int; v_full int := 0; v_why text;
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
    -- a cache is opened once, so it stays shut until everything in it fits (healing limit and backpack): nothing in it is lost
    v_why := vm_list_room_why(p_char, (select coalesce(jsonb_agg(jsonb_build_array(item, n)), '[]'::jsonb) from vm_caches where cache = p_flag));
    if v_why is not null then raise exception '%', v_why; end if;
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

create or replace function vm_create_character(p_player uuid, p_secret text, p_name text, p_look jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform vm_auth(p_player, p_secret);
  if (select count(*) from vm_characters where player_id = p_player and not deleted) >= 6 then
    raise exception 'You already have six characters';
  end if;
  -- CHARSELECT-01: a blank name (empty, spaces, or only control/markup characters) is REJECTED,
  -- never silently replaced by 'Walker' (decided 13 Dec 2026). vm_clean_name keeps its
  -- fallback only for importing an old save, which may legitimately carry no name.
  if btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g')) = '' then
    raise exception 'Give your character a name';
  end if;
  -- CHARSELECT-01: duplicate names are forbidden, case-insensitive on the cleaned
  -- name, per player, non-deleted characters only. The client pre-checks against
  -- the profile list for immediate feedback; this is the authority.
  if exists (select 1 from vm_characters where player_id = p_player and not deleted and lower(name) = lower(vm_clean_name(p_name))) then
    raise exception 'You already have a character called %', vm_clean_name(p_name);
  end if;
  insert into vm_characters (player_id, name, look) values (p_player, vm_clean_name(p_name), vm_clean_look(p_look)) returning id into v_id;
  perform vm_grant_item(v_id, 'arm_cloth', 1);
  update vm_items set equipped = true where character_id = v_id and def = 'arm_cloth';
  return vm_char_json(v_id);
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
  perform vm_grant_item(v_id, 'arm_cloth', 1);
  update vm_items set equipped = true where character_id = v_id and def = 'arm_cloth';
  select i.def into v_best from vm_items i join vm_item_defs d on d.id = i.def
    where i.character_id = v_id and d.slot = 'main' and d.moveset not like '%pick%' order by d.damage desc limit 1;
  if v_best is not null then perform vm_equip_def(v_id, v_best); end if;
  select i.def into v_shield from vm_items i join vm_item_defs d on d.id = i.def where i.character_id = v_id and d.slot = 'off' limit 1;
  if v_shield is not null then perform vm_equip_def(v_id, v_shield); end if;
  return vm_char_json(v_id);
end $$;

create or replace function vm_boss_hit(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_heavy boolean, p_fire boolean,
                                       p_behind boolean, p_perched boolean, p_dizzy boolean, p_boss text default 'cookie') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_def vm_bosses; v_w vm_worlds; v_b jsonb; v_hp int; v_max int; v_fight int; v_d vm_item_defs; v_dmg double precision; v_last timestamptz;
        v_rec record; v_it jsonb; v_granted boolean := false; v_m vm_members; v_dead boolean := false; v_c vm_characters; v_power double precision;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  select * into v_def from vm_bosses where id = coalesce(p_boss, 'cookie');
  if not found then raise exception 'Unknown foe'; end if;
  select * into v_w from vm_worlds where id = p_world for update;
  v_m := vm_member(p_world, p_char);
  -- the hitter must be in the arena, by its last save (every few seconds while playing)
  if v_m.zone <> v_def.zone or v_m.last_seen < now() - interval '20 seconds' or v_m.x is null
     or vm_dist(v_m.x, v_m.z, v_def.x, v_def.z) > v_def.reach then
    raise exception '% is not within reach', v_def.name;
  end if;
  select * into v_c from vm_characters where id = p_char;
  v_b := coalesce(v_w.boss -> v_def.id, jsonb_build_object('hp', v_def.hp, 'max', v_def.hp, 'dead', false, 'fight', 1));
  v_hp := (v_b->>'hp')::int;
  v_max := (v_b->>'max')::int;
  v_fight := coalesce((v_b->>'fight')::int, 1);
  if p_fire then
    if v_c.mana_max <= 0 then raise exception 'You do not know Ember'; end if;
    if exists (select 1 from vm_boss_hits where character_id = p_char and world_id = p_world and boss = v_def.id and fire and at > now() - interval '900 milliseconds') then
      return jsonb_build_object('boss', v_def.id, 'hp', v_hp, 'max', v_max, 'dead', coalesce((v_b->>'dead')::boolean, false), 'dealt', 0, 'throttled', true);
    end if;
  end if;
  if coalesce((v_b->>'dead')::boolean, false) then
    return jsonb_build_object('boss', v_def.id, 'hp', 0, 'max', v_max, 'dead', true, 'dealt', 0, 'granted',
                              exists (select 1 from vm_grants where world_id = p_world and boss = v_def.id and character_id = p_char));
  end if;
  select max(at) into v_last from vm_boss_hits where character_id = p_char and world_id = p_world and boss = v_def.id;
  if v_last is not null and v_last > now() - interval '250 milliseconds' then
    return jsonb_build_object('boss', v_def.id, 'hp', v_hp, 'max', v_max, 'dead', false, 'dealt', 0, 'throttled', true);
  end if;
  v_power := 1 + 0.03 * (vm_level_of(v_c.xp) - 1);
  if p_fire then
    v_dmg := 21 * v_power;
  else
    select d.* into v_d from vm_items i join vm_item_defs d on d.id = i.def where i.character_id = p_char and i.equipped and d.slot = 'main' limit 1;
    if not found then select * into v_d from vm_item_defs where id = 'wpn_fists'; end if;
    v_dmg := coalesce(v_d.damage, 4) * v_power * (case when p_heavy then 1.6 else 1 end) * (0.92 + random() * 0.16)
             * (1 + coalesce((select m.dmg from vm_items i join vm_mods m on m.id = i.mod join vm_item_defs d on d.id = i.def
                               where i.character_id = p_char and i.equipped and d.slot = 'main' limit 1), 0));
    if p_heavy and p_behind and not p_perched then v_dmg := v_dmg * 1.3; end if;
    if p_perched then v_dmg := v_dmg * 0.5; end if;
  end if;
  if p_dizzy then v_dmg := v_dmg * 1.3; end if;
  -- the Black Knight's Oath: all five pieces worn
  if (select count(distinct i.def) from vm_items i where i.character_id = p_char and i.equipped
        and i.def in ('arm_bk_head', 'arm_bk_chest', 'arm_bk_hands', 'arm_bk_legs', 'arm_bk_feet')) = 5 then
    v_dmg := v_dmg * 1.15;
  end if;
  v_dmg := greatest(1, round(v_dmg));
  v_hp := greatest(0, v_hp - v_dmg::int);
  insert into vm_boss_hits (world_id, boss, character_id, fight, dmg, fire) values (p_world, v_def.id, p_char, v_fight, v_dmg::int, coalesce(p_fire, false));
  v_b := v_b || jsonb_build_object('hp', v_hp);
  if v_hp <= 0 then
    v_dead := true;
    v_b := v_b || jsonb_build_object('dead', true, 'hp', 0);
    update vm_worlds set boss = boss || jsonb_build_object(v_def.id, v_b), flags = flags || jsonb_build_object(v_def.flag, true), updated_at = now()
      where id = p_world;
    -- MP-13: a world that asked for the strict rule pays only the members who were present and contributed
    for v_rec in
      select character_id from (
        select distinct h.character_id from vm_boss_hits h where h.world_id = p_world and h.boss = v_def.id and h.fight = v_fight
        union
        select m.character_id from vm_members m
          where m.world_id = p_world and m.left_at is null and m.zone = v_def.zone and m.x is not null
            and m.last_seen > now() - interval '60 seconds' and vm_dist(m.x, m.z, v_def.x, v_def.z) <= v_def.reach
      ) f
      where v_w.boss_elig <> 'fight' or f.character_id in (select vm_boss_eligible(p_world, v_def.id, v_fight))
      order by character_id
    loop
      insert into vm_grants (world_id, boss, character_id) values (p_world, v_def.id, v_rec.character_id) on conflict do nothing;
      if found then
        for v_it in select * from jsonb_array_elements(v_def.rewards) loop
          perform vm_grant_item(v_rec.character_id, v_it->>0, coalesce((v_it->>1)::int, 1));
        end loop;
        perform vm_add_xp(v_rec.character_id, v_def.xp);
        perform vm_add_item(v_rec.character_id, 'coin_crown', v_def.crowns);
        update vm_characters set flags = flags || jsonb_build_object(v_def.id, true), updated_at = now() where id = v_rec.character_id;
      end if;
    end loop;
    v_granted := exists (select 1 from vm_grants where world_id = p_world and boss = v_def.id and character_id = p_char);
  else
    update vm_worlds set boss = boss || jsonb_build_object(v_def.id, v_b), updated_at = now() where id = p_world;
  end if;
  return jsonb_build_object('boss', v_def.id, 'hp', v_hp, 'max', v_max, 'dead', v_dead, 'dealt', v_dmg::int, 'granted', v_granted)
         || case when v_dead then jsonb_build_object('character', vm_char_json(p_char)) else '{}'::jsonb end;
end $$;

create or replace function vm_quest_pay(p_char uuid, p_def jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare v_it jsonb; v_gain int := greatest(0, coalesce((p_def->'rewards'->>'xp')::int, 0));
begin
  perform vm_add_xp(p_char, v_gain);
  perform vm_add_item(p_char, 'coin_crown', coalesce((p_def->'rewards'->>'crowns')::int, 0));
  for v_it in select * from jsonb_array_elements(coalesce(p_def->'rewards'->'items', '[]'::jsonb)) loop
    perform vm_grant_item(p_char, v_it->>0, coalesce((v_it->>1)::int, 1));
  end loop;
  return v_gain;
end $$;

create or replace function vm_quest(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_quest text, p_op text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_def jsonb; v_steps jsonb; v_c vm_characters; v_st jsonb; v_s int; v_step jsonb; v_skip boolean := false; v_warn boolean := false; v_req text; v_i int;
        v_it jsonb; v_gain int := 0; v_left int; v_id text; v_flag text;
        v_shared boolean; v_o uuid; v_ost jsonb; v_party int := 0;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  select def into v_def from vm_quests where id = p_quest;
  if v_def is null then raise exception 'Unknown quest'; end if;
  v_steps := coalesce(v_def->'steps', '[]'::jsonb);
  v_shared := coalesce((v_def->>'shared')::boolean, false);
  -- world, member, character: the start flag and flag/boss steps read and write the world
  perform 1 from vm_worlds where id = p_world for update;
  perform vm_member(p_world, p_char);
  perform vm_lock_char(p_char);
  select * into v_c from vm_characters where id = p_char;
  v_st := v_c.quests -> p_quest;
  -- a step a party member has just passed for this character: a request already on its way was
  -- meant for the step before, and must not pass the new one unseen
  if p_op = 'step' and v_shared and coalesce((v_st->>'at')::bigint, 0) > (extract(epoch from clock_timestamp()) * 1000)::bigint - 3000 then
    raise exception 'Not yet';
  end if;
  if p_op = 'start' then
    if v_st is not null then raise exception 'You already have that quest'; end if;
    for v_req in select jsonb_array_elements_text(coalesce(v_def->'requires', '[]'::jsonb)) loop
      if not coalesce((v_c.quests->v_req->>'done')::boolean, false) then raise exception 'Not yet: another quest comes first'; end if;
    end loop;
    -- the main road only advises a level; side work still asks for it
    if vm_level_of(v_c.xp) < coalesce((v_def->>'level')::int, 1) and coalesce((v_def->>'main')::boolean, false) then
      v_warn := true;
    elsif vm_level_of(v_c.xp) < coalesce((v_def->>'level')::int, 1) then
      raise exception 'You need to be level % for that', coalesce((v_def->>'level')::int, 1);
    end if;
    v_st := jsonb_build_object('s', 0, 'b', vm_quest_baseline(p_char, v_steps->0), 'done', false);
    update vm_characters set quests = quests || jsonb_build_object(p_quest, v_st), updated_at = now() where id = p_char;
    if v_shared then
      -- one takes it for the party: every member who may have it gets it (the world lock above orders these)
      for v_o in select vm_quest_mates(p_world, p_char) loop
        perform vm_lock_char(v_o);
        if vm_quest_can(v_o, v_def) then
          update vm_characters set quests = quests || jsonb_build_object(p_quest,
              jsonb_build_object('s', 0, 'b', vm_quest_baseline(v_o, v_steps->0), 'done', false)), updated_at = now() where id = v_o;
          v_party := v_party + 1;
        end if;
      end loop;
    end if;
    v_flag := nullif(v_def->>'startFlag', '');
    if v_flag is not null then
      update vm_worlds set flags = flags || jsonb_build_object(v_flag, true), updated_at = now() where id = p_world;
    end if;
  elsif p_op = 'step' then
    if v_st is null then raise exception 'You do not have that quest'; end if;
    if coalesce((v_st->>'done')::boolean, false) then raise exception 'That quest is done'; end if;
    v_s := coalesce((v_st->>'s')::int, 0);
    v_step := v_steps -> v_s;
    if v_step is not null then
      for v_i in v_s + 1 .. jsonb_array_length(v_steps) - 1 loop
        if (v_steps->v_i->>'k') in ('flag', 'boss', 'cflag', 'level') and vm_quest_met(p_world, p_char, v_steps->v_i, 0) then
          v_skip := true;
          exit;
        end if;
      end loop;
      if not v_skip then
        if not vm_quest_met(p_world, p_char, v_step, coalesce((v_st->>'b')::int, 0)) then raise exception 'not yet'; end if;
        if v_step->>'k' = 'give' then
          -- n of the first listed item you carry n of
          v_left := coalesce((v_step->>'n')::int, 1);
          foreach v_id in array string_to_array(v_step->>'item', '|') loop
            if vm_count(p_char, v_id) >= v_left then
              perform vm_take_item(p_char, v_id, v_left);
              v_left := 0;
              exit;
            end if;
          end loop;
          if v_left > 0 then raise exception 'not yet'; end if;
        end if;
      end if;
    end if;
    v_s := v_s + 1;
    if v_s >= jsonb_array_length(v_steps) then
      -- done is written under the character lock in the same transaction as the reward: paid once
      update vm_characters set quests = quests || jsonb_build_object(p_quest, jsonb_build_object('s', v_s, 'b', 0, 'done', true)), updated_at = now()
        where id = p_char;
      v_gain := greatest(0, coalesce((v_def->'rewards'->>'xp')::int, 0));
      perform vm_add_xp(p_char, v_gain);
      perform vm_add_item(p_char, 'coin_crown', coalesce((v_def->'rewards'->>'crowns')::int, 0));
      for v_it in select * from jsonb_array_elements(coalesce(v_def->'rewards'->'items', '[]'::jsonb)) loop
        perform vm_grant_item(p_char, v_it->>0, coalesce((v_it->>1)::int, 1));
      end loop;
    else
      update vm_characters set quests = quests || jsonb_build_object(p_quest, jsonb_build_object('s', v_s, 'b', vm_quest_baseline(p_char, v_steps->v_s), 'done', false)),
                               updated_at = now()
        where id = p_char;
    end if;
    if v_shared then
      -- the step is passed for every member still on it; each is paid once, from their own record
      for v_o in select vm_quest_mates(p_world, p_char) loop
        perform vm_lock_char(v_o);
        select quests->p_quest into v_ost from vm_characters where id = v_o;
        if v_ost is null or coalesce((v_ost->>'done')::boolean, false) or coalesce((v_ost->>'s')::int, 0) <> v_s - 1 then continue; end if;
        if v_s >= jsonb_array_length(v_steps) then
          update vm_characters set quests = quests || jsonb_build_object(p_quest, jsonb_build_object('s', v_s, 'b', 0, 'done', true)), updated_at = now()
            where id = v_o;
          perform vm_quest_pay(v_o, v_def);
        else
          update vm_characters set quests = quests || jsonb_build_object(p_quest,
              jsonb_build_object('s', v_s, 'b', vm_quest_baseline(v_o, v_steps->v_s), 'done', false,
                                 'at', (extract(epoch from clock_timestamp()) * 1000)::bigint)), updated_at = now() where id = v_o;
        end if;
        v_party := v_party + 1;
      end loop;
    end if;
  else
    raise exception 'Unknown quest action';
  end if;
  select * into v_c from vm_characters where id = p_char;
  return jsonb_build_object('quests', v_c.quests, 'items', vm_items_json(p_char), 'xp', v_c.xp, 'xp_gained', v_gain,
                            'level', vm_level_of(v_c.xp), 'crowns', vm_count(p_char, 'coin_crown'),
                            'done', coalesce((v_c.quests->p_quest->>'done')::boolean, false), 'step', (v_c.quests->p_quest->>'s')::int,
                            'warn', v_warn, 'party', v_party, 'character', vm_char_json(p_char));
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
  if vm_count(p_char, 'coin_crown') < v_cost then raise exception 'You cannot afford that'; end if;
  perform vm_need_room(p_char, p_item, p_n);
  perform vm_take_item(p_char, 'coin_crown', v_cost);
  perform vm_add_item(p_char, p_item, p_n);
  return jsonb_build_object('items', vm_items_json(p_char), 'crowns', vm_count(p_char, 'coin_crown'), 'item', p_item, 'n', p_n, 'cost', v_cost);
end $$;

commit;

