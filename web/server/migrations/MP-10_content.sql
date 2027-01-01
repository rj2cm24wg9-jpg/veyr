-- MP-10: Chapter II online (MP-11: and 3 once the caves and Burger Land are there). The realm says which chapters it carries; the client opens the Chapter II
-- roads (keep_waste and the rest) and its quests in shared worlds when vm_content() is 2 or more.
-- The Chapter II rows themselves come from seed.sql (already on a realm seeded since the Wasteland was added).
-- Copied from web/server/schema.sql. Safe to run more than once; changes no data.
-- Rollback without a deploy: insert into vm_config values ('content_version', '1') on conflict (key) do update set value = excluded.value;
begin;

-- MP-10: which chapters this realm carries. 2 once the Chapter II rows are all present (the Wasteland
-- and the Citadel, their five roads, the Grave King, the citadel_gate rule); vm_config 'content_version'
-- overrides it (set it to 1 to shut the Chapter II roads again; no data is removed). The client opens the
-- chapter's roads and quests in a shared world when this is at least the chapter's number.
create or replace function vm_content() returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::int from vm_config where key = 'content_version'),
    case when (select count(*) from vm_zones where id in ('waste', 'citadel')) = 2
          and (select count(*) from vm_portals where id in ('keep_waste', 'waste_keep', 'waste_citadel', 'citadel_waste', 'citadel_waste_back')) = 5
          and exists (select 1 from vm_bosses where id = 'grave_king')
          and exists (select 1 from vm_world_flag_rules where flag = 'citadel_gate')
    then case when (select count(*) from vm_zones where id like 'cave\_%') >= 12
               and (select count(*) from vm_portals where id in ('kingdom_burger', 'burger_kingdom')) = 2
               and exists (select 1 from vm_bosses where id = 'stevie')
         then 3 else 2 end
    else 1 end)
$$;

revoke execute on function public.vm_content() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    grant execute on function public.vm_content() to anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function public.vm_content() to authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
