-- The road from Cookie to Bram: apply after GP-shared_quests.sql. Safe to run twice; adds rows only.
-- NOT applied to any hosted realm by merging: it needs its own approval. Until it is, a hosted realm never offers
-- q_bram and the three hands stay still there (systems/quests.ts hostedQuestCatalogue).
-- The rows match server/seed.sql.
begin;

insert into vm_world_flag_rules (flag, needs_mob, needs_flag) values
  ('hand_castle', null, 'cookie'),
  ('hand_mine', null, 'hand_castle'),
  ('hand_kennel', null, 'hand_mine'),
  ('bram_belt', null, 'hand_kennel')
on conflict (flag) do nothing;

insert into vm_quests (id, def) values
  ('q_bram', '{"id":"q_bram","shared":true,"name":"Hold the Road","main":false,"giver":"voss","requires":["q_gate"],"level":2,"offer":["There''s a stone by the gate with a belt cut round it. I know the buckle. It was Bram''s. He was my warden on the forest road.","I ordered him to close it behind the last household. He never came back to say he had.","He set three stone hands on the shrine path, for people walking at night. A castle, a pick and a paw. Someone has turned them all wrong. Point each one at what it''s named for."],"thanks":["Two toll receipts, both paid by him. And a pit tally. So he held it open until they were all through. I had him down as a deserter.","Three notches on the tally. That''s a winch, in the old cut under Harrenvale. Lanternvein. Ask Holt the way in. He won''t like it.","Hearthfen has started leaving lamps on the path to the grove. I''ll see they have oil."],"steps":[{"k":"flag","flag":"hand_castle","zone":"over","x":9,"z":110.2,"text":"Turn the castle hand","sub":"Giant Forest, on the shrine path. Point it at Cookie''s Castle, up the hill to the north."},{"k":"flag","flag":"hand_mine","zone":"over","x":18,"z":104.4,"text":"Turn the pick hand","sub":"The cut is under Harrenvale. Point it back at the Green Gate, south-east."},{"k":"flag","flag":"hand_kennel","zone":"over","x":27,"z":107.5,"text":"Turn the paw hand","sub":"The kennels are past Harrenvale''s north woods. Point it north-east, over the river."},{"k":"flag","flag":"bram_belt","zone":"over","x":28,"z":137.2,"text":"Find the belt around the great oak","sub":"North of the shrine path. The bark has moved."},{"k":"flag","flag":"bram","zone":"over","x":40,"z":114,"text":"Speak Bram''s name at the old stones","sub":"The forest shrine. He will not come quietly."},{"k":"talk","npc":"voss","text":"Take what the belt held to Voss","sub":"His hall at the top of Harrenvale","lines":["You lay the papers from the belt on the Castellan''s table. He reads them standing, twice."]}],"rewards":{"xp":350,"crowns":90,"items":[["cons_draught",2]]}}'::jsonb)
on conflict (id) do nothing;

commit;
