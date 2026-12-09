-- GP-quests: shared party missions. For the owner to run on the hosted realm; nothing applies it.
-- Functions only plus one flag on five quest rows; no table or column changes. Safe to run twice.
-- Generated from server/schema.sql (rpc.test.mjs checks the two agree).
begin;

create or replace function vm_quest_mates(p_world uuid, p_char uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.character_id from vm_members m
  where m.world_id = p_world and m.left_at is null and m.character_id <> p_char
    and m.last_seen > now() - interval '40 seconds'
  order by m.character_id
$$;

create or replace function vm_quest_can(p_char uuid, p_def jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select not (c.quests ? (p_def->>'id'))
       and not exists (select 1 from jsonb_array_elements_text(coalesce(p_def->'requires', '[]'::jsonb)) r
                       where not coalesce((c.quests->r->>'done')::boolean, false))
       and vm_level_of(c.xp) >= coalesce((p_def->>'level')::int, 1)
    from vm_characters c where c.id = p_char), false)
$$;

create or replace function vm_quest_pay(p_char uuid, p_def jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare v_it jsonb; v_gain int := greatest(0, coalesce((p_def->'rewards'->>'xp')::int, 0));
begin
  perform vm_add_xp(p_char, v_gain);
  perform vm_add_item(p_char, 'coin_crown', coalesce((p_def->'rewards'->>'crowns')::int, 0));
  for v_it in select * from jsonb_array_elements(coalesce(p_def->'rewards'->'items', '[]'::jsonb)) loop
    perform vm_add_item(p_char, v_it->>0, coalesce((v_it->>1)::int, 1));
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
        perform vm_add_item(p_char, v_it->>0, coalesce((v_it->>1)::int, 1));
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

create or replace function vm_quest_sync(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_q record; v_got jsonb := '[]'::jsonb;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform 1 from vm_worlds where id = p_world for update;
  perform vm_member(p_world, p_char);
  perform vm_lock_char(p_char);
  for v_q in select q.id, q.def, min(coalesce((c.quests->q.id->>'s')::int, 0)) as s
             from vm_quests q join vm_characters c on c.id in (select vm_quest_mates(p_world, p_char))
             where coalesce((q.def->>'shared')::boolean, false) and c.quests ? q.id
               and not coalesce((c.quests->q.id->>'done')::boolean, false)
             group by q.id, q.def order by q.id loop
    if vm_quest_can(p_char, v_q.def) then
      update vm_characters set quests = quests || jsonb_build_object(v_q.id,
          jsonb_build_object('s', v_q.s, 'b', vm_quest_baseline(p_char, v_q.def->'steps'->v_q.s), 'done', false)), updated_at = now()
        where id = p_char;
      v_got := v_got || to_jsonb(v_q.id);
    end if;
  end loop;
  return jsonb_build_object('got', v_got, 'character', vm_char_json(p_char), 'items', vm_items_json(p_char));
end $$;

create or replace function vm_loot(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_mob text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_s vm_mob_spawns; v_w vm_worlds; v_dead jsonb; v_r record; v_drops jsonb := '[]'::jsonb; v_until timestamptz; v_xp int; v_level int;
        v_m vm_members; v_share int := 0; v_got int; v_full int := 0;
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
  -- a kill counts for party members in this land whose party mission is, right now, asking for
  -- this kind (a member busy in another call is passed over, not waited for). Personal quests and
  -- the main road are never credited by another's claim.
  update vm_characters c set kill_counts = c.kill_counts || jsonb_build_object(v_s.kind, coalesce((c.kill_counts->>v_s.kind)::int, 0) + 1)
  where c.id in (
    select c2.id from vm_characters c2 join vm_members m on m.character_id = c2.id
    where m.world_id = p_world and m.left_at is null and m.character_id <> p_char and m.zone = v_m.zone
      and m.last_seen > now() - interval '40 seconds'
      and exists (select 1 from vm_quests q
                  where coalesce((q.def->>'shared')::boolean, false)
                    and c2.quests ? q.id and not coalesce((c2.quests->q.id->>'done')::boolean, false)
                    and q.def->'steps'->coalesce((c2.quests->q.id->>'s')::int, 0)->>'k' = 'kill'
                    and q.def->'steps'->coalesce((c2.quests->q.id->>'s')::int, 0)->>'kind' = v_s.kind)
    for update of c2 skip locked);
  get diagnostics v_share = row_count;
  v_level := vm_add_xp(p_char, v_xp);
  return jsonb_build_object('shared', v_share) || jsonb_build_object('items', vm_items_json(p_char), 'drops', v_drops, 'full', v_full, 'dup', false, 'xp_gained', v_xp, 'level', v_level,
                            'xp', (select xp from vm_characters where id = p_char), 'crowns', vm_count(p_char, 'coin_crown'));
end $$;

update vm_quests set def = def || '{"shared": true}'::jsonb
  where id in ('q_oath', 'q_wolves', 'q_patrol', 'q_hounds', 'q_witches');

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('vm_quest_mates', 'vm_quest_can', 'vm_quest_pay', 'vm_quest_sync') loop
    execute format('revoke execute on function %s from public', f.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke execute on function %s from anon', f.sig); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke execute on function %s from authenticated', f.sig); end if;
    if f.proname = 'vm_quest_sync' then
      if exists (select 1 from pg_roles where rolname = 'anon') then execute format('grant execute on function %s to anon', f.sig); end if;
      if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('grant execute on function %s to authenticated', f.sig); end if;
    end if;
  end loop;
end $$;
commit;
