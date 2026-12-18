-- GP-craft-level: recipes unlock at a character level. For the owner to run on the hosted realm; nothing applies it.
-- One column (default 1, so every recipe stays open until its level is set), vm_craft replaced with the same
-- arguments, and the level of each recipe above level 1. Safe to run twice. Run it before the new seed.sql (which
-- writes the column). Old clients keep working: an under-level craft is refused with "You need to be level N to craft that".
-- Cut from web/server/schema.sql and the RECIPES in web/src/game/data/items.ts; rpc.test.mjs checks the three agree.
begin;

alter table vm_recipes add column if not exists level int not null default 1;

create or replace function vm_craft(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_recipe text, p_station text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_r vm_recipes; v_in record; v_m vm_members; v_d vm_item_defs; v_n int; v_mod text;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  perform vm_lock_char(p_char);
  select * into v_r from vm_recipes where id = p_recipe;
  if not found then raise exception 'Unknown recipe'; end if;
  if vm_level_of((select xp from vm_characters where id = p_char)) < coalesce(v_r.level, 1) then
    raise exception 'You need to be level % to craft that', v_r.level;
  end if;
  if v_r.station <> 'hand' then
    if v_m.x is null or not exists (select 1 from vm_stations s where s.kind = v_r.station and s.zone = v_m.zone
                                     and vm_dist(v_m.x, v_m.z, s.x, s.z) <= s.r + 8) then
      raise exception 'station';
    end if;
  end if;
  select * into v_d from vm_item_defs where id = v_r.out_item;
  if v_d.soulbound and exists (select 1 from vm_items where character_id = p_char and def = v_r.out_item) then
    raise exception 'You already have one';
  end if;
  for v_in in select item, n from vm_recipe_inputs where recipe = p_recipe loop
    if vm_count(p_char, v_in.item) < v_in.n then raise exception 'materials'; end if;
  end loop;
  for v_in in select item, n from vm_recipe_inputs where recipe = p_recipe loop
    if not vm_take_item(p_char, v_in.item, v_in.n) then raise exception 'materials'; end if;
  end loop;
  v_n := greatest(1, coalesce(v_r.n, 1));
  -- counted once the inputs are gone: a draught brewed from a draught takes no new room. A refusal undoes the take.
  perform vm_need_room(p_char, v_r.out_item, v_n);
  perform vm_add_item(p_char, v_r.out_item, v_n);
  select * into v_d from vm_item_defs where id = v_r.out_item;
  -- a smith's or armourer's piece sometimes comes out better than the recipe promised
  if v_r.station in ('forge', 'blacksmith', 'armourer') and v_d.kind in ('weapon', 'armour') and v_d.stack = 1 and not v_d.soulbound
     and v_d.moveset not like '%pick%' and random() < 0.25 then
    select id into v_mod from vm_mods where on_kind = v_d.kind order by random() limit 1;
    update vm_items set mod = v_mod
      where character_id = p_char and uid = (select uid from vm_items where character_id = p_char and def = v_r.out_item and mod is null
                                             order by length(uid) desc, uid desc limit 1);
  end if;
  if v_d.slot <> 'none' and v_d.moveset not like '%pick%' then perform vm_equip_def(p_char, v_r.out_item); end if;
  return jsonb_build_object('items', vm_items_json(p_char), 'made', v_r.out_item, 'n', v_n, 'mod', v_mod);
end $$;

update vm_recipes r set level = v.level from (values
  ('recipe_graveiron_sword', 14),
  ('recipe_graveiron_axe', 14),
  ('recipe_gi_head', 14),
  ('recipe_gi_chest', 14),
  ('recipe_gi_hands', 14),
  ('recipe_gi_legs', 14),
  ('recipe_gi_feet', 14),
  ('recipe_last_rites', 14),
  ('recipe_leather_head', 2),
  ('recipe_leather_chest', 2),
  ('recipe_leather_hands', 2),
  ('recipe_leather_legs', 2),
  ('recipe_leather_feet', 2),
  ('recipe_copper_sword', 3),
  ('recipe_copper_pick', 2),
  ('recipe_iron_sword', 5),
  ('recipe_iron_pick', 5),
  ('recipe_steel', 6),
  ('recipe_iron_axe', 5),
  ('recipe_iron_mace', 5),
  ('recipe_iron_spear', 5),
  ('recipe_steel_sword', 7),
  ('recipe_steel_dagger', 7),
  ('recipe_steel_greatsword', 7),
  ('recipe_fangbreaker', 7),
  ('recipe_ash_staff', 3),
  ('recipe_oak_staff', 6),
  ('recipe_ironwood_staff', 9),
  ('recipe_amethyst_staff', 12),
  ('recipe_grave_staff', 15),
  ('recipe_heartwood_axe', 5),
  ('recipe_crownbreaker_axe', 14),
  ('recipe_blackiron_sword', 10),
  ('recipe_iron_shield', 5),
  ('recipe_steel_kite', 7),
  ('recipe_iron_head', 5),
  ('recipe_iron_chest', 5),
  ('recipe_iron_hands', 5),
  ('recipe_iron_legs', 5),
  ('recipe_iron_feet', 5),
  ('recipe_steel_head', 7),
  ('recipe_steel_chest', 7),
  ('recipe_steel_hands', 7),
  ('recipe_steel_legs', 7),
  ('recipe_steel_feet', 7),
  ('recipe_hound_head', 7),
  ('recipe_hound_chest', 7),
  ('recipe_hound_hands', 7),
  ('recipe_hound_legs', 7),
  ('recipe_hound_feet', 7),
  ('recipe_greater_draught', 8),
  ('recipe_rot_tonic', 8),
  ('recipe_ember_shard', 8),
  ('recipe_ember_sword', 9),
  ('recipe_stew', 5),
  ('recipe_steel_spear', 7),
  ('recipe_blackiron_mace', 10),
  ('recipe_graveiron_dagger', 14),
  ('recipe_gi_shield', 14),
  ('recipe_boar_roast', 5),
  ('recipe_hunting_bow', 2),
  ('recipe_oak_longbow', 4),
  ('recipe_horn_recurve', 6),
  ('recipe_ironwood_warbow', 8),
  ('recipe_ember_bow', 10),
  ('recipe_embersteel', 11),
  ('recipe_embersteel_maul', 12),
  ('recipe_tidecaller_glaive', 12),
  ('recipe_forge_head', 12),
  ('recipe_forge_chest', 12),
  ('recipe_forge_hands', 12),
  ('recipe_forge_legs', 12),
  ('recipe_forge_feet', 12),
  ('recipe_marchwarden_pick', 14),
  ('recipe_lanternglass_pick', 17),
  ('recipe_lantern_head', 17),
  ('recipe_lantern_chest', 17),
  ('recipe_lantern_hands', 17),
  ('recipe_lantern_legs', 17),
  ('recipe_lantern_feet', 17),
  ('recipe_veyrite_ingot', 19),
  ('recipe_veyrite_greatblade', 20),
  ('recipe_veyrite_fang', 20),
  ('recipe_veyrite_head', 20),
  ('recipe_veyrite_chest', 20),
  ('recipe_veyrite_hands', 20),
  ('recipe_veyrite_legs', 20),
  ('recipe_veyrite_feet', 20)
) v(id, level) where r.id = v.id and r.level is distinct from v.level;

commit;
