-- GP-late_comer: a boss that fell in a world before a player came no longer shuts the road to them. For the owner to run on
-- the live realm; nothing here was applied by the PR. One function replaced with the same arguments, copied from
-- web/server/schema.sql: keep the two in step. No table, column or row changes; safe to run twice. Undo: run the
-- vm_quest_met of the commit before this one.
begin;

create or replace function vm_quest_met(p_world uuid, p_char uuid, p_step jsonb, p_b int) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_k text := p_step->>'k'; v_c vm_characters; v_m vm_members; v_ox real; v_n int := coalesce((p_step->>'n')::int, 1);
begin
  select * into v_c from vm_characters where id = p_char;
  if v_k = 'talk' then
    -- the client reports the conversation, but the caller must be by the NPC's patrol (2.4m talk range + heartbeat slack);
    -- an NPC with no patrol rows (a test fixture) stays unchecked
    if not exists (select 1 from vm_npc_paths where npc = p_step->>'npc') then return true; end if;
    select * into v_m from vm_members where world_id = p_world and character_id = p_char and left_at is null;
    if not found or v_m.x is null or v_m.last_seen <= now() - interval '40 seconds' then return false; end if;
    return exists (select 1 from vm_npc_paths n where n.npc = p_step->>'npc' and n.zone = v_m.zone
                   and vm_seg_dist(v_m.x, v_m.z, n.x1, n.z1, n.x2, n.z2) <= 2.4 + 8);
  elsif v_k = 'cflag' then
    return coalesce((v_c.flags->>(p_step->>'flag'))::boolean, false);
  elsif v_k in ('have', 'give') then
    return vm_count_any(p_char, p_step->>'item') >= v_n;
  elsif v_k = 'kill' then
    return coalesce((v_c.kill_counts->>(p_step->>'kind'))::int, 0) - coalesce(p_b, 0) >= v_n;
  elsif v_k = 'reach' then
    select * into v_m from vm_members where world_id = p_world and character_id = p_char and left_at is null;
    if not found or v_m.zone is distinct from (p_step->>'zone') then return false; end if;
    if p_step->>'x' is null or p_step->>'z' is null then return true; end if;
    -- within r (10 when unset, as the client judges it) plus the age of the last saved position
    select ox into v_ox from vm_zones where id = v_m.zone;
    return coalesce(v_m.x is not null and v_ox is not null
                    and vm_dist(v_m.x, v_m.z, v_ox + (p_step->>'x')::double precision, (p_step->>'z')::double precision)
                        <= coalesce((p_step->>'r')::double precision, 10) + 8, false);
  elsif v_k = 'flag' then
    return coalesce((select (flags->>(p_step->>'flag'))::boolean from vm_worlds where id = p_world), false);
  elsif v_k = 'boss' then
    if exists (select 1 from vm_grants where world_id = p_world and boss = p_step->>'boss' and character_id = p_char) then return true; end if;
    -- it fell in this world before they came and will not rise again: whoever walks to where it lay may go on. The quest
    -- passes; the boss's own prize stays with those who fought it.
    return exists (select 1 from vm_bosses b join vm_worlds w on w.id = p_world
                     join vm_members m on m.world_id = w.id and m.character_id = p_char and m.left_at is null
                   where b.id = p_step->>'boss' and coalesce((w.flags->>b.flag)::boolean, false)
                     and m.zone = b.zone and m.last_seen > now() - interval '40 seconds');
  elsif v_k = 'level' then
    return vm_level_of(v_c.xp) >= v_n;
  end if;
  return false;
end $$;

notify pgrst, 'reload schema';

commit;
