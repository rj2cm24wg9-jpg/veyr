-- GP-bosses: more health for the five bosses in the shared realm.
-- Data only (five rows and one config value); safe to run twice. A fight already under way keeps
-- its old pool until the boss next resets. Until this is run, online bosses keep the old health
-- and only the client-side changes (harder blows, shorter pauses, the new circles) apply.
begin;
update vm_bosses set hp = 380 where id = 'cookie';
update vm_bosses set hp = 720 where id = 'boe';
update vm_bosses set hp = 600 where id = 'bram';
update vm_bosses set hp = 1500 where id = 'finlay';
update vm_bosses set hp = 2600 where id = 'grave_king';
update vm_config set value = '380'::jsonb where key = 'cookie_hp';
commit;
