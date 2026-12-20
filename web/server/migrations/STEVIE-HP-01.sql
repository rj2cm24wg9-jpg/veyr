-- STEVIE-HP-01: Stevie base HP 900 → 3200. NOT APPLIED — requires Charlie's explicit approval.
-- No-op on realms without Stevie. This does not install STEVIE-01 or open Burger Land.
-- Leave saved encounter HP, fight numbers, flags and grants untouched. Apply between fights:
-- a strict encounter that resizes its party after a catalog change uses the new base HP.
-- If the original STEVIE-01 is separately approved and run later, run this again afterwards.

begin;

update public.vm_bosses set hp = 3200 where id = 'stevie' and hp = 900;

commit;

-- Rollback (run separately, between fights):
-- update public.vm_bosses set hp = 900 where id = 'stevie' and hp = 3200;
