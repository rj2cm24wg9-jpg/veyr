-- Requires GP-shared_quests.sql. The three definitions match web/server/seed.sql.
begin;

insert into public.vm_quests (id, def) values
  ('q_first_hearth', '{"id":"q_first_hearth","shared":true,"name":"Where the Hearth Was Lit","main":false,"giver":"v3","requires":["q_bell"],"level":2,"offer":["They lit the first hearth on a stone, not in a house. Go see what they carved on it.","Then take the east fork until you see the ruined shrine. Look from the path: something sleeps in those stones. Come tell me which has stood the years better."],"thanks":["A hearth needs someone to tend it. Stone can wait."],"steps":[{"k":"reach","zone":"over","x":-34,"z":62,"r":8,"text":"Find the first hearth stone","sub":"West of the forest path, beyond the creek"},{"k":"reach","zone":"over","x":22,"z":110,"r":6,"text":"Look on the ruined shrine","sub":"From the east fork. Stay out of the standing stones"},{"k":"talk","npc":"v3","text":"Speak to Old Mabry","sub":"Near the workshop lane in Hearthfen"}],"rewards":{"xp":65,"crowns":12,"items":[["cons_bandage",1]]}}'::jsonb),
  ('q_stilt_camp', '{"id":"q_stilt_camp","shared":true,"name":"Smoke on Stilts","main":false,"giver":"v2","requires":["q_bell"],"level":3,"offer":["I used to cut kindling beyond the creek. Now the goblins up on their stilts throw stones at anyone on the path.","Drive off two of them. The one in the red cap is another matter."],"thanks":["I''ll leave the axe by the door tonight. Might be I can use it for wood tomorrow."],"steps":[{"k":"reach","zone":"over","x":-42,"z":96,"r":14,"text":"Find the goblin stilt camp","sub":"Take the west fork of the forest path"},{"k":"kill","kind":"goblin","n":2,"text":"Drive off two goblins","sub":"Among the huts on stilts"},{"k":"talk","npc":"v2","text":"Report back to Edda","sub":"By the cottages in Hearthfen"}],"rewards":{"xp":90,"crowns":20,"items":[["cons_bandage",2]]}}'::jsonb),
  ('q_bridge_timber', '{"id":"q_bridge_timber","shared":true,"name":"Timber over Stone","main":false,"giver":"bramble","requires":["q_bell"],"level":2,"offer":["Corrin wants to know if the patch across the Kingsbridge will take a loaded cart. I don''t trust it with a boot.","Go look at the timber and report back. No need to trouble the gate."],"thanks":["I''ll tell Corrin to unload before he crosses. We can carry sacks. We can''t carry a cart out of the river."],"steps":[{"k":"reach","zone":"over","x":82,"z":0,"r":5,"text":"Inspect the timber patch","sub":"Take the east road to the middle of the Broken Kingsbridge"},{"k":"talk","npc":"bramble","text":"Tell Captain Bramble about the bridge","sub":"He patrols the Hearthfen palisade"}],"rewards":{"xp":55,"crowns":14,"items":[]}}'::jsonb)
on conflict (id) do update set def = excluded.def;

create or replace function public.vm_act1_missions() returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) = 3 from public.vm_quests
  where id in ('q_first_hearth', 'q_stilt_camp', 'q_bridge_timber')
    and def->>'shared' = 'true'
$$;

revoke execute on function public.vm_act1_missions() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    grant execute on function public.vm_act1_missions() to anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function public.vm_act1_missions() to authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
