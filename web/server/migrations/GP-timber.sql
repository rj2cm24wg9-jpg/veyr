-- Apply before the updated seed.sql so vm_nodes accepts the tool column.
begin;

alter table vm_nodes add column if not exists tool text;

create or replace function vm_axe_tier(p_char uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(max(d.tier), 0) from vm_items i join vm_item_defs d on d.id = i.def
  where i.character_id = p_char and d.family = 'axe'
$$;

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
  v_got := vm_add_item(p_char, v_n.item, 1);
  if v_got < 1 then perform vm_terrain_overflow(v_m, v_n.item, 1 - v_got); end if;
  update vm_characters set flags = flags || jsonb_build_object('gather_at', now()) where id = p_char;
  return jsonb_build_object('items', vm_items_json(p_char), 'item', v_n.item,
                            'node', jsonb_build_object('id', p_node, 'left', v_left, 'regrow_at', v_regrow), 'now', now());
end $$;

revoke execute on function vm_gather(uuid, text, uuid, uuid, text) from public;
revoke execute on function vm_axe_tier(uuid) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function vm_axe_tier(uuid) from anon;
    grant execute on function vm_gather(uuid, text, uuid, uuid, text) to anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke execute on function vm_axe_tier(uuid) from authenticated;
    grant execute on function vm_gather(uuid, text, uuid, uuid, text) to authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';

commit;
