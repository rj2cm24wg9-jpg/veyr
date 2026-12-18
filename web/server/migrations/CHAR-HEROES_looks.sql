-- CHAR-HEROES: the hero roster on the saved look, and changing a character's look after creation.
-- Cut from web/server/schema.sql; safe to run more than once (every statement is create-or-replace,
-- and the privileges block is the schema's own). Running the whole of schema.sql does the same and more.
-- Existing characters are not rewritten: vm_char_json re-cleans each stored look as it reads it, so a
-- look saved before this reads back with hero -1 (the look it always had).
begin;

create or replace function vm_clean_look(p_look jsonb) returns jsonb language sql immutable set search_path = pg_catalog as $$
  select jsonb_build_object(
    'body', least(2, greatest(0, coalesce((p_look->>'body')::int, 1))),
    'skin', least(4, greatest(0, coalesce((p_look->>'skin')::int, 1))),
    'hair', least(3, greatest(0, coalesce((p_look->>'hair')::int, 0))),
    'hairColor', least(5, greatest(0, coalesce((p_look->>'hairColor')::int, 1))),
    'coat', least(5, greatest(0, coalesce((p_look->>'coat')::int, 0))),
    -- CHARSELECT-01: beard, added with the character selection screen. Old looks
    -- have no beard key and read back as clean-shaven (0); vm_char_json re-cleans
    -- the stored look, so existing characters gain the field without a migration.
    'beard', least(1, greatest(0, coalesce((p_look->>'beard')::int, 0))),
    -- CHAR-HEROES: the hero from the roster (web/src/game/heroes.ts), -1 for a look made before it.
    -- An appearance only: no rule anywhere reads it.
    'hero', least(7, greatest(-1, coalesce((p_look->>'hero')::int, -1))))
$$;

create or replace function vm_set_look(p_player uuid, p_secret text, p_char uuid, p_look jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  update vm_characters set look = vm_clean_look(p_look), updated_at = now() where id = p_char;
  return vm_profile(p_player, p_secret);
end $$;

do $$
declare f record; api text[] := array['vm_register','vm_profile','vm_create_character','vm_import_character','vm_delete_character','vm_set_look','vm_character',
  'vm_create_world','vm_join','vm_enter','vm_heartbeat','vm_leave','vm_gather','vm_craft','vm_equip','vm_use','vm_trade','vm_loot',
  'vm_world_flag','vm_char_flag','vm_member_flag','vm_boss_hit','vm_boss_reset','vm_died','vm_leave_world','vm_kick','vm_rest','vm_delete_world','vm_enchant',
  'vm_quest','vm_quest_sync','vm_buy','vm_sell','vm_travel','vm_shrine_rest','vm_mine','vm_claim_runner','vm_peer_sessions','vm_mob_engage','vm_mob_killed','vm_mob_reward','vm_boss_rules','vm_down','vm_revive_start','vm_revive_finish','vm_revive_cancel','vm_down_status','vm_encounter_join','vm_parry','vm_content',
  'vm_xchg_open','vm_xchg_offer','vm_xchg_accept','vm_xchg_cancel','vm_xchg_status','vm_drop','vm_pickup','vm_ground_near',
  'vm_talent','vm_mark_note','vm_progress_sync'];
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

notify pgrst, 'reload schema';
commit;
