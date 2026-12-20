-- GP-terrain_overflow: NOT APPLIED. Requires Charlie's approval before any realm rollout.
-- Apply after GP-mining.sql, GP-timber.sql and MP-60_trading.sql. Safe to run more than once.
-- These function definitions mirror web/server/schema.sql.

begin;

create or replace function vm_terrain_room(p_char uuid, p_def text, p_starter boolean) returns int
language sql stable security definer set search_path = public as $$
  select case
    when to_regclass('public.vm_solo_meta') is null then 1000000
    when not exists (select 1 from vm_item_defs where id = p_def and kind = 'mat') then 1000000
    when p_starter and p_def in ('mat_wood', 'mat_flint')
      and not exists (select 1 from vm_items where character_id = p_char and def in
        ('wpn_stone_knife', 'wpn_copper_sword', 'wpn_iron_sword', 'wpn_iron_axe', 'wpn_iron_mace',
         'wpn_iron_spear', 'wpn_steel_sword', 'wpn_steel_dagger', 'wpn_steel_greatsword', 'wpn_cookie_blade', 'wpn_smacko'))
      and (select coalesce(sum(count), 0) from vm_items where character_id = p_char and def = p_def)
        < case when p_def = 'mat_flint' then 2 else 1 end then 1
    else greatest(0, 40 - (select coalesce(sum(i.count), 0) from vm_items i join vm_item_defs d on d.id = i.def
      where i.character_id = p_char and d.kind = 'mat'))::int
  end
$$;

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

create or replace function vm_gather(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_node text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c vm_characters; v_n vm_nodes; v_w vm_worlds; v_st jsonb; v_left int; v_regrow timestamptz; v_m vm_members; v_got int;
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
  v_st := v_w.nodes -> p_node;
  if v_st is null or (v_st->>'regrow_at')::timestamptz <= now() then v_left := v_n.max_left; else v_left := (v_st->>'left')::int; end if;
  if v_left <= 0 then raise exception 'spent'; end if;
  v_left := v_left - 1;
  v_regrow := now() + interval '75 seconds';
  update vm_worlds set nodes = nodes || jsonb_build_object(p_node, jsonb_build_object('left', v_left, 'regrow_at', v_regrow)), updated_at = now()
    where id = p_world;
  v_got := vm_add_item(p_char, v_n.item, least(1, vm_terrain_room(p_char, v_n.item, true)));
  if v_got < 1 then perform vm_terrain_overflow(v_m, v_n.item, 1 - v_got); end if;
  update vm_characters set flags = flags || jsonb_build_object('gather_at', now()) where id = p_char;
  return jsonb_build_object('items', vm_items_json(p_char), 'item', v_n.item, 'got', v_got,
                            'node', jsonb_build_object('id', p_node, 'left', v_left, 'regrow_at', v_regrow), 'now', now());
end $$;

create or replace function vm_mine(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_node text, p_strike uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_c vm_characters; v_m vm_members; v_d vm_mine_defs; v_s vm_mine_state;
  v_receipt text; v_tier int; v_drop jsonb; v_n int; v_got int; v_drops jsonb := '[]'::jsonb;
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
    insert into vm_mine_state(character_id, node, hits_left, regrow_at)
      values (p_char, p_node, v_s.hits_left, v_s.regrow_at)
      on conflict (character_id, node) do update set hits_left = excluded.hits_left, regrow_at = excluded.regrow_at;
    if v_s.hits_left = 0 then
      for v_drop in select value from jsonb_array_elements(v_d.drops) loop
        v_n := (v_drop->>1)::int;
        v_got := vm_add_item(p_char, v_drop->>0, least(v_n, vm_terrain_room(p_char, v_drop->>0, false)));
        if v_got < v_n then perform vm_terrain_overflow(v_m, v_drop->>0, v_n - v_got); end if;
        if v_got > 0 then v_drops := v_drops || jsonb_build_array(jsonb_build_array(v_drop->>0, v_got)); end if;
      end loop;
    end if;
  end if;
  return jsonb_build_object('items', vm_items_json(p_char), 'drops', v_drops, 'now', now(),
    'node', jsonb_build_object('id', p_node, 'left', v_s.hits_left, 'regrow_at', v_s.regrow_at));
end $$;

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

create or replace function vm_ground_near(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_m vm_members;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  return jsonb_build_object('on', vm_trading_on(), 'ground', coalesce((
    select jsonb_agg(jsonb_build_object('id', g.id, 'def', g.def, 'count', g.count, 'mod', g.mod, 'x', g.x, 'z', g.z, 'mine', g.dropper = p_char,
      'zone', g.zone,
      'terrain', exists (select 1 from vm_xchg_log where world_id = g.world_id and ref = g.id and kind = 'drop' and from_char is null),
      'free_in', greatest(0, ceil(extract(epoch from g.dropped_at + interval '30 seconds' - now()))::int),
      'gone_in', greatest(0, ceil(extract(epoch from g.expires_at - now()))::int)) order by g.dropped_at)
    from (select * from vm_ground where world_id = p_world and zone = v_m.zone and claimed_at is null and expires_at >= now() order by dropped_at limit 200) g), '[]'::jsonb));
end $$;

revoke execute on function public.vm_terrain_room(uuid, text, boolean) from public;
revoke execute on function public.vm_terrain_overflow(public.vm_members, text, int) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.vm_terrain_room(uuid, text, boolean) from anon;
    revoke execute on function public.vm_terrain_overflow(public.vm_members, text, int) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke execute on function public.vm_terrain_room(uuid, text, boolean) from authenticated;
    revoke execute on function public.vm_terrain_overflow(public.vm_members, text, int) from authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
