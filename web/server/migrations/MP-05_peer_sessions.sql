-- MP-05: add server-issued presence IDs. Safe to run more than once.
begin;

alter table vm_members add column if not exists session uuid;

create or replace function vm_enter_internal(p_world uuid, p_char uuid, p_player uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_online int; v_session uuid := gen_random_uuid();
begin
  -- world first: lock order is world, member, character
  perform 1 from vm_worlds where id = p_world for update;
  select count(*) into v_online from vm_members
    where world_id = p_world and character_id <> p_char and player_id <> p_player and left_at is null and last_seen > now() - interval '40 seconds';
  if v_online >= 4 then raise exception 'Four players are already in that world'; end if;
  -- MP-05: the replaced session can no longer send runner bundles.
  update vm_members set run_zone = null, run_cid = null, run_until = null
    where world_id = p_world and character_id = p_char and run_cid = session::text;
  insert into vm_members (world_id, character_id, player_id, last_seen, session) values (p_world, p_char, p_player, now(), v_session)
    on conflict (world_id, character_id) do update set last_seen = now(), left_at = null, session = excluded.session;
  perform vm_lock_char(p_char);
  update vm_characters set last_world = p_world, updated_at = now() where id = p_char;
  perform vm_sync_stats(p_char);
  perform vm_boss_fill(p_world);
  update vm_worlds set updated_at = now() where id = p_world;
  perform vm_tick(p_world);
  return jsonb_build_object(
    'world', vm_world_json(p_world),
    'character', vm_char_json(p_char),
    'session', v_session,
    'member', (select jsonb_build_object('x', x, 'z', z, 'yaw', yaw, 'zone', zone, 'dungeon', dungeon, 'flags', flags)
               from vm_members where world_id = p_world and character_id = p_char));
end $$;

-- Sessions are public sender labels, not credentials. Only a current member can read its world's roster.
create or replace function vm_peer_sessions(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  if not exists (select 1 from vm_members where world_id = p_world and character_id = p_char
    and left_at is null and last_seen > now() - interval '40 seconds') then
    raise exception 'Not in this world';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('cid', m.session, 'ch', m.character_id,
      'ms', floor(extract(epoch from m.last_seen + interval '40 seconds' - now()) * 1000)::int))
    from vm_members m
    where m.world_id = p_world and m.session is not null and m.left_at is null
      and m.last_seen > now() - interval '40 seconds'
  ), '[]'::jsonb);
end $$;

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
  -- MP-05: issued IDs are UUIDs; legacy clients use a non-UUID connection ID.
  if v_m.session is not null and p_cid <> v_m.session::text
      and p_cid ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    return jsonb_build_object('granted', false, 'why', 'session', 'lease', vm_lease_of(p_world, p_zone));
  end if;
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

revoke execute on function vm_peer_sessions(uuid, text, uuid, uuid) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    grant execute on function vm_peer_sessions(uuid, text, uuid, uuid) to anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function vm_peer_sessions(uuid, text, uuid, uuid) to authenticated;
  end if;
end $$;

commit;
