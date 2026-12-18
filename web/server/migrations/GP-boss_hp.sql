-- GP-bosses: the health in bosses.ts for every boss in the shared realm.
-- Data only (one row per boss and one config value); safe to run twice. A fight already under way keeps
-- its old pool until the boss next resets. Until this is run, online bosses keep the old health
-- and only the client-side changes (harder blows, shorter pauses, the new circles) apply.
begin;
update vm_bosses set hp = 380 where id = 'cookie';
update vm_bosses set hp = 720 where id = 'boe';
update vm_bosses set hp = 600 where id = 'bram';
update vm_bosses set hp = 1500 where id = 'finlay';
update vm_bosses set hp = 2600 where id = 'grave_king';
-- the lair and deep bosses: rows the full seed.sql adds; on a realm without them these update nothing
update vm_bosses set hp = 900 where id = 'hollow_bear';
update vm_bosses set hp = 1400 where id = 'broodmother';
update vm_bosses set hp = 2200 where id = 'tuskgrave';
update vm_bosses set hp = 4200 where id = 'sump_mother';
update vm_bosses set hp = 7000 where id = 'ash_wyrm';
update vm_bosses set hp = 9000 where id = 'hydra';
update vm_config set value = '380'::jsonb where key = 'cookie_hp';
commit;
