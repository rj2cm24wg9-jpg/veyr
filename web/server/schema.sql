-- VEYRMARCH realms: player profiles, characters, and persistent worlds.
--
-- Clients never touch these tables. Row level security is on with no policies, and table
-- privileges are revoked from the public roles. Every client action is a vm_* function that
-- checks the caller's identity and the game rules, then changes state. The functions are the
-- authority for: identity, world membership, zones and doors, inventory, crafting, gathering,
-- loot, experience and levels, shops, quests, unique rewards, world progression, and every
-- boss's shared health pool.
--
-- Identity is a device secret: the client generates 32 random bytes, registers once, and keeps
-- (player id, secret) in local storage. Only the SHA-256 of the secret is stored.
--
-- Positions: every zone is built in local coordinates and placed at a world x origin (ox, see
-- src/game/data/zones.ts). Every table here stores WORLD coordinates (ox + local x, z).
--
-- This file is applied again and again (the hosted project, the local realm, and the browser's
-- solo realm re-apply it when it changes), so every statement is idempotent and an older
-- database is migrated in place, never broken.

-- ------------------------------------------------------------------ content (seeded from src/game/data by gen-seed.mjs)
create table if not exists vm_item_defs (
  id text primary key, name text not null, kind text not null, stack int not null, damage int not null,
  tier int not null, slot text not null, moveset text not null, heal int not null, soulbound boolean not null
);
create table if not exists vm_recipes (id text primary key, out_item text not null references vm_item_defs, station text not null);
create table if not exists vm_recipe_inputs (recipe text not null references vm_recipes on delete cascade, item text not null references vm_item_defs, n int not null, primary key (recipe, item));
create table if not exists vm_trades (id text primary key, get_item text not null references vm_item_defs, get_n int not null);
create table if not exists vm_trade_inputs (trade text not null references vm_trades on delete cascade, item text not null references vm_item_defs, n int not null, primary key (trade, item));
create table if not exists vm_loot (kind text not null, item text not null references vm_item_defs, n int not null, chance real not null, primary key (kind, item));
create table if not exists vm_mob_spawns (key text primary key, kind text not null, dungeon boolean not null, respawns boolean not null);
create table if not exists vm_nodes (id text primary key, item text not null references vm_item_defs, tier int not null, seal text, max_left int not null);
create table if not exists vm_caches (cache text not null, item text not null references vm_item_defs, n int not null, primary key (cache, item));
create table if not exists vm_config (key text primary key, value jsonb not null);

-- ------------------------------------------------------------------ players, characters, worlds
create table if not exists vm_players (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create table if not exists vm_characters (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references vm_players on delete cascade,
  name text not null,
  look jsonb not null,
  hp real not null default 100,
  max_hp int not null default 100,
  mana_max int not null default 0,
  flags jsonb not null default '{}'::jsonb,
  kills int not null default 0,
  deaths int not null default 0,
  play_seconds int not null default 0,
  seq int not null default 1,
  last_world uuid,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists vm_characters_player on vm_characters (player_id);
alter table vm_characters add column if not exists last_hp_at timestamptz not null default now();
alter table vm_characters add column if not exists hp_heal_overflow double precision not null default 0;
-- CB-16: the alternate weapon (a vm_items uid); additive, null for every existing character. Nothing writes it yet.
alter table vm_characters add column if not exists alt_uid text;
create table if not exists vm_items (
  character_id uuid not null references vm_characters on delete cascade,
  uid text not null,
  def text not null references vm_item_defs,
  count int not null check (count > 0),
  equipped boolean not null default false,
  soulbound boolean not null default false,
  primary key (character_id, uid)
);
-- a character can never hold two copies of a unique item
create unique index if not exists vm_items_one_unique on vm_items (character_id, def) where soulbound;
create table if not exists vm_worlds (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  owner uuid not null references vm_players on delete cascade,
  seed int not null default 1234,
  max_players int not null default 4,
  flags jsonb not null default '{}'::jsonb,
  hour real not null default 7.3,
  day int not null default 1,
  boss jsonb not null default '{}'::jsonb,
  nodes jsonb not null default '{}'::jsonb,
  dead_mobs jsonb not null default '{}'::jsonb,
  clock_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists vm_members (
  world_id uuid not null references vm_worlds on delete cascade,
  character_id uuid not null references vm_characters on delete cascade,
  player_id uuid not null references vm_players on delete cascade,
  x real,
  z real,
  yaw real not null default 0,
  dungeon boolean not null default false,
  flags jsonb not null default '{}'::jsonb,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  pos_at timestamptz not null default now(),
  primary key (world_id, character_id)
);
create index if not exists vm_members_player on vm_members (player_id);
create table if not exists vm_boss_hits (
  world_id uuid not null references vm_worlds on delete cascade,
  boss text not null,
  character_id uuid not null references vm_characters on delete cascade,
  fight int not null,
  dmg int not null,
  at timestamptz not null default now()
);
create index if not exists vm_boss_hits_fight on vm_boss_hits (world_id, boss, fight);
create index if not exists vm_boss_hits_char on vm_boss_hits (character_id, at);
create table if not exists vm_grants (
  world_id uuid not null references vm_worlds on delete cascade,
  boss text not null,
  character_id uuid not null references vm_characters on delete cascade,
  at timestamptz not null default now(),
  primary key (world_id, boss, character_id)
);

-- ------------------------------------------------------------------ migrations for existing databases (idempotent)
-- a member who left (or was removed) keeps their history but frees the seat
alter table vm_members add column if not exists left_at timestamptz;
-- MP-03: the zone this member's client simulates (its runner lease), the connection that holds it, and when it lapses
alter table vm_members add column if not exists run_zone text;
alter table vm_members add column if not exists run_cid text;
alter table vm_members add column if not exists run_until timestamptz;
alter table vm_members add column if not exists session uuid;
alter table vm_players add column if not exists imports int not null default 0;
alter table vm_boss_hits add column if not exists fire boolean not null default false;
-- a deleted world keeps its rows (members' history) but is gone from every list and code lookup
alter table vm_worlds add column if not exists deleted boolean not null default false;

-- Phase B: items carry armour, rarity, price and weapon family; recipes can make several
alter table vm_item_defs add column if not exists defence int not null default 0;
alter table vm_item_defs add column if not exists rarity text not null default 'common';
alter table vm_item_defs add column if not exists value int not null default 0;
alter table vm_item_defs add column if not exists family text not null default '';
alter table vm_recipes add column if not exists n int not null default 1;
-- GP-craft-level: the character level a recipe unlocks at (vm_craft refuses below it)
alter table vm_recipes add column if not exists level int not null default 1;
alter table vm_mob_spawns add column if not exists zone text;
-- where a foe stands (world coordinates): a kill is paid only to someone near it
alter table vm_mob_spawns add column if not exists x real;
alter table vm_mob_spawns add column if not exists z real;
alter table vm_nodes add column if not exists zone text;
alter table vm_nodes add column if not exists x real;
alter table vm_nodes add column if not exists z real;
alter table vm_nodes add column if not exists tool text;

-- Phase B: a member stands in a zone. Older rows only knew "in the castle or not".
alter table vm_members add column if not exists zone text;
update vm_members set zone = case when dungeon then 'castle' else 'over' end where zone is null;
alter table vm_members alter column zone set default 'over';
alter table vm_members alter column zone set not null;

-- Phase B: experience, kills by kind, and quest progress live on the character
alter table vm_characters add column if not exists kill_counts jsonb not null default '{}'::jsonb;
alter table vm_characters add column if not exists quests jsonb not null default '{}'::jsonb;

-- GP-maker begin
alter table vm_characters add column if not exists crafts int not null default 0;
alter table vm_characters add column if not exists craft_counts jsonb not null default '{}'::jsonb;

-- PROG-01 columns begin
-- PROG-01: Talents and the evidence behind the Marks belong to the realm.
--   talents      ranks by talent id, spent through vm_talent
--   marks        what the realm cannot read off another column: {"parries": n, "dodges": n, "z": [zones walked],
--                "k": {kind: kills from before the realm counted}, "falls": n, "bosses": [ids from before]}
--   prog_synced  the device's own record has been taken in once (vm_progress_sync); after that only the realm counts
alter table vm_characters add column if not exists talents jsonb not null default '{}'::jsonb;
alter table vm_characters add column if not exists marks jsonb not null default '{}'::jsonb;
alter table vm_characters add column if not exists prog_synced boolean not null default false;
alter table vm_characters add column if not exists mark_note_at timestamptz;
-- PROG-01 columns end

-- Internal: record one completed craft for a character. Not callable by clients (it is
-- not in the api list, and the privileges loop revokes it). The caller must already
-- hold vm_lock_char, so two crafts at once cannot race.
create or replace function vm_note_craft(p_char uuid, p_recipe text) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  update vm_characters
    set crafts = crafts + 1,
        craft_counts = jsonb_set(coalesce(craft_counts, '{}'::jsonb), array[p_recipe],
                                 to_jsonb(coalesce((craft_counts ->> p_recipe)::int, 0) + 1))
    where id = p_char
    returning crafts into v_n;
  return v_n;
end $$;

-- Internal: the Maker's Hands bonus, in whole percent, for a craft count the realm kept.
-- The ranks come from vm_config 'mark_maker' ({"at": [...], "pct": [...]}, seeded from
-- src/game/data/marks.ts). Without that row there is no bonus: none is safer than a wrong one.
-- (plpgsql, like vm_note_craft: this block runs before vm_cfg exists, and only a plpgsql body waits until it is called)
create or replace function vm_maker_pct(p_crafts int) returns int
language plpgsql stable security definer set search_path = public as $$
declare v_m jsonb := vm_cfg('mark_maker'); v_r int;
begin
  if v_m is null or jsonb_typeof(v_m->'at') <> 'array' then return 0; end if;
  for v_r in reverse jsonb_array_length(v_m->'at') .. 1 loop
    if coalesce(p_crafts, 0) >= (v_m->'at'->>(v_r - 1))::int then
      return coalesce((v_m->'pct'->>(v_r - 1))::int, 0);
    end if;
  end loop;
  return 0;
end $$;
-- GP-maker end
do $$
begin
  if not exists (select 1 from pg_attribute where attrelid = to_regclass('vm_characters') and attname = 'xp' and not attisdropped) then
    alter table vm_characters add column xp int not null default 0;
    -- one time, as the column appears: experience for what was done before experience existed
    update vm_characters c set xp = least(greatest(c.kills, 0), 100) * 12
                                    + 400 * (select count(*)::int from vm_grants g where g.character_id = c.id)
      where c.xp = 0;
  end if;
end $$;

-- Phase B content: zones, doors, shrines, stations, foes' worth, bosses, shops, quests, caches, flag rules
create table if not exists vm_zones (
  id text primary key, ox real not null, indoor boolean not null,
  min_x real not null, max_x real not null, min_z real not null, max_z real not null
);
create table if not exists vm_stations (id text primary key, kind text not null, zone text not null, x real not null, z real not null, r real not null);
create table if not exists vm_portals (
  id text primary key, from_zone text not null, x real not null, z real not null, r real not null,
  to_zone text not null, tx real not null, tz real not null, flag text
);
create table if not exists vm_shrines (id text primary key, zone text not null, x real not null, z real not null);
-- the ground each NPC walks (one row per leg of the patrol, plus the night spot as a degenerate leg), in world positions
create table if not exists vm_npc_paths (npc text not null, zone text not null, x1 real not null, z1 real not null, x2 real not null, z2 real not null,
  primary key (npc, zone, x1, z1, x2, z2));
create table if not exists vm_mob_kinds (kind text primary key, xp int not null);
create table if not exists vm_bosses (
  id text primary key, name text not null, zone text not null, x real not null, z real not null, r real not null, reach real not null,
  hp int not null, scale double precision not null, xp int not null, crowns int not null, rewards jsonb not null default '[]'::jsonb, flag text not null
);
create table if not exists vm_shops (id text primary key, zone text not null, x real not null, z real not null, keeper text not null, buys boolean not null);
create table if not exists vm_shop_stock (
  shop text not null references vm_shops on delete cascade, item text not null references vm_item_defs, price int not null,
  primary key (shop, item)
);
create table if not exists vm_quests (id text primary key, def jsonb not null);
create table if not exists vm_cache_spots (cache text primary key, zone text not null, x real not null, z real not null);
create table if not exists vm_world_flag_rules (flag text primary key, needs_mob text, needs_flag text);
-- modifiers (data/items.ts MODIFIERS): one per piece of gear, on the item row
create table if not exists vm_mods (id text primary key, on_kind text not null, dmg real not null default 0, def int not null default 0);
create table if not exists vm_mod_costs (mod text not null references vm_mods on delete cascade, item text not null references vm_item_defs, n int not null,
  primary key (mod, item));
alter table vm_items add column if not exists mod text;

do $$
declare t text;
begin
  foreach t in array array['vm_item_defs','vm_recipes','vm_recipe_inputs','vm_trades','vm_trade_inputs','vm_loot','vm_mob_spawns','vm_nodes','vm_caches','vm_config',
                           'vm_players','vm_characters','vm_items','vm_worlds','vm_members','vm_boss_hits','vm_grants',
                           'vm_zones','vm_stations','vm_portals','vm_shrines','vm_npc_paths','vm_mob_kinds','vm_bosses','vm_shops','vm_shop_stock','vm_quests',
                           'vm_cache_spots','vm_world_flag_rules','vm_mods','vm_mod_costs'] loop
    execute format('alter table %I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on table %I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on table %I from authenticated', t); end if;
  end loop;
end $$;

-- Functions whose parameters grew. A new parameter makes a new signature, so the old one is
-- dropped first (otherwise a call by name would match both). Callers that leave the new
-- parameter out keep working through its default.
drop function if exists vm_heartbeat(uuid, text, uuid, uuid, real, real, real, boolean, real, int);
drop function if exists vm_boss_hit(uuid, text, uuid, uuid, boolean, boolean, boolean, boolean, boolean);
drop function if exists vm_boss_reset(uuid, text, uuid, uuid);
drop function if exists vm_take_item(uuid, text, int);

-- ------------------------------------------------------------------ internal helpers (not callable by clients)
create or replace function vm_hash(p text) returns text language sql immutable set search_path = pg_catalog as $$
  select encode(sha256(convert_to(p, 'UTF8')), 'hex')
$$;

create or replace function vm_auth(p_player uuid, p_secret text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from vm_players where id = p_player and secret_hash = vm_hash(p_secret);
  if not found then
    raise exception 'Not signed in on this device' using errcode = '28000';
  end if;
end $$;

create or replace function vm_own_char(p_player uuid, p_secret text, p_char uuid) returns vm_characters
language plpgsql security definer set search_path = public as $$
declare v_c vm_characters;
begin
  perform vm_auth(p_player, p_secret);
  select * into v_c from vm_characters where id = p_char and player_id = p_player and not deleted;
  if not found then raise exception 'That character is not yours'; end if;
  return v_c;
end $$;

-- Every function that changes a character's items or flags locks its row first, so two calls
-- from the same player (a double tap, a script) run one after the other. Lock order is always
-- world, then member, then character, so concurrent calls never deadlock.
create or replace function vm_lock_char(p_char uuid) returns void
language sql security definer set search_path = public as $$
  select 1 from vm_characters where id = p_char for update
$$;

create or replace function vm_member(p_world uuid, p_char uuid) returns vm_members
language plpgsql security definer set search_path = public as $$
declare v_m vm_members;
begin
  select * into v_m from vm_members where world_id = p_world and character_id = p_char and left_at is null;
  if not found then raise exception 'Not in this world'; end if;
  return v_m;
end $$;

create or replace function vm_cfg(p_key text) returns jsonb language sql stable security definer set search_path = public as $$
  select value from vm_config where key = p_key
$$;

create or replace function vm_items_json(p_char uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('uid', uid, 'def', def, 'count', count, 'equipped', equipped, 'mod', mod) order by length(uid), uid), '[]'::jsonb)
  from vm_items where character_id = p_char
$$;

create or replace function vm_count(p_char uuid, p_def text) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(count), 0)::int from vm_items where character_id = p_char and def = p_def
$$;

-- the most a character carries of any ONE of the '|'-separated item ids (quest 'have' and 'give'
-- steps: "any edge" means one edge, not a knife and half a sword; src/game/systems/quests.ts agrees)
create or replace function vm_count_any(p_char uuid, p_defs text) returns int language sql stable security definer set search_path = public as $$
  select coalesce(max(n), 0)::int from (
    select sum(count) as n from vm_items where character_id = p_char and def = any (string_to_array(coalesce(p_defs, ''), '|')) group by def
  ) t
$$;

-- distance from a point to the segment (x1,z1)-(x2,z2)
create or replace function vm_seg_dist(p_x double precision, p_z double precision, p_x1 double precision, p_z1 double precision, p_x2 double precision, p_z2 double precision)
returns double precision language sql immutable set search_path = pg_catalog as $$
  select sqrt((p_x - (p_x1 + t * (p_x2 - p_x1))) ^ 2 + (p_z - (p_z1 + t * (p_z2 - p_z1))) ^ 2)
  from (select case when (p_x2 - p_x1) ^ 2 + (p_z2 - p_z1) ^ 2 = 0 then 0
                    else greatest(0, least(1, ((p_x - p_x1) * (p_x2 - p_x1) + (p_z - p_z1) * (p_z2 - p_z1)) / ((p_x2 - p_x1) ^ 2 + (p_z2 - p_z1) ^ 2))) end as t) q
$$;

-- distance on the ground between two world positions
create or replace function vm_dist(p_x1 double precision, p_z1 double precision, p_x2 double precision, p_z2 double precision) returns double precision
language sql immutable set search_path = pg_catalog as $$
  select sqrt((p_x1 - p_x2) ^ 2 + (p_z1 - p_z2) ^ 2)
$$;

-- The old level rule (kills and bosses). Kept for anything that still calls it; levels now come from experience.
create or replace function vm_level(p_kills int, p_bosses int) returns int language sql immutable set search_path = pg_catalog as $$
  select 1 + floor(sqrt(greatest(0, p_kills * 10 + p_bosses * 120) / 40.0))::int
$$;

-- Level from experience: LEVEL_XP (seeded into vm_config 'level_xp') holds the total experience
-- at the start of each level, so the level is how many of those thresholds you have passed.
create or replace function vm_level_of(p_xp int) returns int
language sql stable security definer set search_path = public as $$
  select greatest(1, (select count(*)::int from jsonb_array_elements_text(coalesce(vm_cfg('level_xp'), '[0]'::jsonb)) t(v)
                      where t.v::numeric <= coalesce(p_xp, 0)))
$$;

-- What a level is worth (data/progression.ts statsFor): health always, breath once Ember is learned.
create or replace function vm_sync_stats(p_char uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_l int; v_max_hp int;
begin
  select vm_level_of(xp) into v_l from vm_characters where id = p_char;
  if v_l is null then return null; end if;
  v_max_hp := 100 + 9 * (v_l - 1);
  update vm_characters set max_hp = v_max_hp,
                           hp = case when max_hp < v_max_hp then v_max_hp else hp end,
                           last_hp_at = case when max_hp < v_max_hp then clock_timestamp() else last_hp_at end,
                           hp_heal_overflow = case when max_hp < v_max_hp then 0 else hp_heal_overflow end,
                           mana_max = case when mana_max > 0 then 30 + 2 * (v_l - 1) else 0 end
    where id = p_char and (max_hp <> v_max_hp or (mana_max > 0 and mana_max <> 30 + 2 * (v_l - 1)));
  return v_l;
end $$;

-- Experience goes up (never down); returns the new level.
create or replace function vm_add_xp(p_char uuid, p_n int) returns int
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_n, 0) > 0 then
    update vm_characters set xp = xp + p_n, updated_at = now() where id = p_char;
  end if;
  return vm_sync_stats(p_char);
end $$;

-- PROG-01 begin
-- ------------------------------------------------------------------ PROG-01: talents and mark evidence
-- Talent points: one a level after the first, up to the level named in vm_config 'talents' ("cap_level").
-- Levels past it give health, stamina and power but no more points, so a book stays a choice.
create or replace function vm_talent_points(p_level int) returns int
language sql stable security definer set search_path = public as $$
  select greatest(0, least(p_level, coalesce((vm_cfg('talents')->>'cap_level')::int, 1)) - 1)
$$;

-- A book the realm will stand behind: known talents only, no rank above its maximum, no more ranks than points.
-- Talents are taken in the seeded order, as the client's cleanTalents takes them.
create or replace function vm_talents_clean(p_book jsonb, p_level int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_cfg jsonb := vm_cfg('talents'); v_left int := vm_talent_points(p_level); v_out jsonb := '{}'::jsonb; v_t jsonb; v_r int;
begin
  if v_cfg is null or jsonb_typeof(v_cfg->'list') <> 'array' or jsonb_typeof(p_book) <> 'object' then return v_out; end if;
  for v_t in select * from jsonb_array_elements(v_cfg->'list') loop
    v_r := case when jsonb_typeof(p_book->(v_t->>'id')) = 'number' then floor(least((p_book->>(v_t->>'id'))::numeric, 1000))::int else 0 end;
    v_r := least(greatest(v_r, 0), (v_t->>'max')::int, v_left);
    if v_r > 0 then
      v_out := v_out || jsonb_build_object(v_t->>'id', v_r);
      v_left := v_left - v_r;
    end if;
  end loop;
  return v_out;
end $$;

-- Spend one talent point. The realm checks the talent exists, has a rank left and the level has a point for it.
create or replace function vm_talent(p_player uuid, p_secret text, p_char uuid, p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c vm_characters; v_cfg jsonb := vm_cfg('talents'); v_max int; v_l int; v_book jsonb; v_spent int; v_have int;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_lock_char(p_char);
  select * into v_c from vm_characters where id = p_char;
  select (t->>'max')::int into v_max from jsonb_array_elements(coalesce(v_cfg->'list', '[]'::jsonb)) t where t->>'id' = p_id;
  if v_max is null then raise exception 'Unknown talent'; end if;
  v_l := vm_level_of(v_c.xp);
  v_book := vm_talents_clean(v_c.talents, v_l);
  v_have := coalesce((v_book->>p_id)::int, 0);
  select coalesce(sum(value::int), 0)::int into v_spent from jsonb_each_text(v_book);
  if v_have >= v_max then raise exception 'That talent is already at its highest rank'; end if;
  if v_spent >= vm_talent_points(v_l) then raise exception 'No talent point to spend'; end if;
  v_book := v_book || jsonb_build_object(p_id, v_have + 1);
  update vm_characters set talents = v_book, updated_at = now() where id = p_char;
  return jsonb_build_object('talents', v_book, 'free', vm_talent_points(v_l) - v_spent - 1);
end $$;

-- Internal: everything the Marks are judged on, as the realm knows it.
--   k        kills by kind: the realm's own count plus any taken in from before it counted; a great foe brought
--            down (a grant in any world, or one taken in) is boss_<id>
--   falls    deaths the realm saw, or the older record where that is higher
--   crafts, parries, dodges, z (zones walked)
--   burns, gathers, arrows: foes burned by Ember, gathers by hand, arrows landed (MARKS-02)
create or replace function vm_marks_json(p_char uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_c vm_characters; v_k jsonb; v_m jsonb;
begin
  select * into v_c from vm_characters where id = p_char;
  if not found then return '{}'::jsonb; end if;
  v_m := case when jsonb_typeof(v_c.marks) = 'object' then v_c.marks else '{}'::jsonb end;
  select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb) into v_k from (
    select kind, sum(n)::int as n from (
      select key as kind, value::int as n from jsonb_each_text(v_c.kill_counts)
      union all
      select key, value::int from jsonb_each_text(case when jsonb_typeof(v_m->'k') = 'object' then v_m->'k' else '{}'::jsonb end)
    ) a group by kind
    union
    select 'boss_' || b, 1 from (
      select boss as b from vm_grants where character_id = p_char
      union
      select jsonb_array_elements_text(case when jsonb_typeof(v_m->'bosses') = 'array' then v_m->'bosses' else '[]'::jsonb end)
    ) g
  ) t where n > 0;
  return jsonb_build_object(
    'k', v_k,
    'parries', coalesce((v_m->>'parries')::int, 0),
    'dodges', coalesce((v_m->>'dodges')::int, 0),
    'falls', greatest(v_c.deaths, coalesce((v_m->>'falls')::int, 0)),
    'crafts', v_c.crafts,
    'z', case when jsonb_typeof(v_m->'z') = 'array' then v_m->'z' else '[]'::jsonb end,
    'burns', coalesce((v_m->>'burns')::int, 0),
    'gathers', coalesce((v_m->>'gathers')::int, 0),
    'arrows', coalesce((v_m->>'arrows')::int, 0));
end $$;

-- Internal: the count one Mark stands on, read from vm_config 'marks' (seeded from src/game/data/marks.ts):
-- {"id": {"at": [..], "src": "kills"|"bosses"|"parries"|"dodges"|"falls"|"crafts"|"zones"|"burns"|"gathers"|"arrows", "kinds": [..]}}.
create or replace function vm_mark_count(p_char uuid, p_mark text) returns int
language plpgsql stable security definer set search_path = public as $$
declare v_d jsonb := vm_cfg('marks')->p_mark; v_j jsonb; v_src text;
begin
  if v_d is null then return 0; end if;
  v_j := vm_marks_json(p_char);
  v_src := v_d->>'src';
  if v_src = 'kills' then
    return coalesce((select sum((v_j->'k'->>k)::int) from jsonb_array_elements_text(v_d->'kinds') k), 0);
  elsif v_src = 'bosses' then
    return (select count(*)::int from jsonb_object_keys(v_j->'k') k where k like 'boss\_%');
  elsif v_src = 'zones' then
    return jsonb_array_length(v_j->'z');
  elsif v_src in ('parries', 'dodges', 'falls', 'crafts', 'burns', 'gathers', 'arrows') then
    return coalesce((v_j->>v_src)::int, 0);
  end if;
  return 0;
end $$;

-- Internal: the rank (0..n) a character holds in a Mark. What a server-side gate asks.
create or replace function vm_mark_rank(p_char uuid, p_mark text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from jsonb_array_elements_text(coalesce(vm_cfg('marks')->p_mark->'at', '[]'::jsonb)) a
    where a::int <= vm_mark_count(p_char, p_mark)
$$;

-- Something the character did that only its own client sees: a blow parried, an attack rolled through, a foe
-- burned by Ember, an arrow landed, or a zone walked into. Parries and dodges count at most once every 0.4 s,
-- burns and arrows each at most once every 0.3 s, all from a member seen in the last minute; a zone is the one
-- the realm's own saved position says the character stands in, never one the client names. A gather counts
-- once for each gather vm_gather granted in the last 10 s (its gather_at), never for one the client names.
create or replace function vm_mark_note(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_what text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_c vm_characters; v_marks jsonb; v_ok boolean := false; v_key text; v_t jsonb;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  perform vm_lock_char(p_char);
  select * into v_c from vm_characters where id = p_char;
  v_marks := case when jsonb_typeof(v_c.marks) = 'object' then v_c.marks else '{}'::jsonb end;
  if p_what in ('parry', 'dodge') then
    if v_m.last_seen > now() - interval '60 seconds'
       and (v_c.mark_note_at is null or clock_timestamp() - v_c.mark_note_at >= interval '0.4 seconds') then
      v_marks := v_marks || jsonb_build_object(case p_what when 'parry' then 'parries' else 'dodges' end,
        coalesce((v_marks->>(case p_what when 'parry' then 'parries' else 'dodges' end))::int, 0) + 1);
      update vm_characters set marks = v_marks, mark_note_at = clock_timestamp() where id = p_char;
      v_ok := true;
    end if;
  elsif p_what in ('burn', 'arrow') then
    -- each kind keeps its own last-noted time in marks.t, so an arrow does not crowd out a parry
    v_key := case p_what when 'burn' then 'burns' else 'arrows' end;
    v_t := case when jsonb_typeof(v_marks->'t') = 'object' then v_marks->'t' else '{}'::jsonb end;
    if v_m.last_seen > now() - interval '60 seconds'
       and (v_t->>p_what is null or clock_timestamp() - (v_t->>p_what)::timestamptz >= interval '0.3 seconds') then
      v_marks := v_marks || jsonb_build_object(v_key, coalesce((v_marks->>v_key)::int, 0) + 1,
        't', v_t || jsonb_build_object(p_what, clock_timestamp()));
      update vm_characters set marks = v_marks where id = p_char;
      v_ok := true;
    end if;
  elsif p_what = 'gather' then
    v_t := case when jsonb_typeof(v_marks->'t') = 'object' then v_marks->'t' else '{}'::jsonb end;
    if (v_c.flags->>'gather_at') is not null and (v_c.flags->>'gather_at')::timestamptz > now() - interval '10 seconds'
       and (v_t->>'gather' is null or (v_c.flags->>'gather_at')::timestamptz > (v_t->>'gather')::timestamptz) then
      v_marks := v_marks || jsonb_build_object('gathers', coalesce((v_marks->>'gathers')::int, 0) + 1,
        't', v_t || jsonb_build_object('gather', v_c.flags->'gather_at'));
      update vm_characters set marks = v_marks where id = p_char;
      v_ok := true;
    end if;
  elsif p_what = 'zone' then
    if v_m.x is not null and exists (select 1 from vm_zones where id = v_m.zone)
       and not coalesce(v_marks->'z', '[]'::jsonb) ? v_m.zone then
      v_marks := v_marks || jsonb_build_object('z', coalesce(v_marks->'z', '[]'::jsonb) || to_jsonb(v_m.zone));
      update vm_characters set marks = v_marks where id = p_char;
      v_ok := true;
    end if;
  else
    raise exception 'Unknown mark note';
  end if;
  return jsonb_build_object('ok', v_ok, 'marks', vm_marks_json(p_char));
end $$;

-- Once per character: take in what its device recorded before the realm kept Talents and Mark evidence, so
-- nothing earned is lost. Talents are taken rank for rank (cleaned to the level); counts are taken only where
-- they are higher than the realm's own, and capped. Kills from before are kept beside kill_counts, never in it,
-- so no quest step moves. A second call changes nothing.
-- MARKS-02: burns, gathers and arrows were counted only by the device until the realm kept them too. A character
-- synced before that is handed them once more (marks.dev marks it done); only those three are taken then. A
-- payload without them (an older client) is not counted as that hand-over.
create or replace function vm_progress_sync(p_player uuid, p_secret text, p_char uuid, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c vm_characters; v_p jsonb := case when jsonb_typeof(p_payload) = 'object' then p_payload else '{}'::jsonb end;
  v_marks jsonb; v_k jsonb := '{}'::jsonb; v_z jsonb; v_b jsonb; v_r record; v_n int; v_book jsonb; v_dev jsonb := '{}'::jsonb;
  v_cap constant int := 1000000;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_lock_char(p_char);
  select * into v_c from vm_characters where id = p_char;
  v_marks := case when jsonb_typeof(v_c.marks) = 'object' then v_c.marks else '{}'::jsonb end;
  if v_c.prog_synced and coalesce((v_marks->>'dev')::boolean, false) then return vm_char_json(p_char); end if;
  -- MARKS-02: the device-only counts, each kept where it is higher than the realm's own
  if jsonb_typeof(v_p->'burns') = 'number' or jsonb_typeof(v_p->'gathers') = 'number' or jsonb_typeof(v_p->'arrows') = 'number' then
    select jsonb_object_agg(f, greatest(coalesce((v_marks->>f)::int, 0),
             case when jsonb_typeof(v_p->f) = 'number' then floor(least(greatest((v_p->>f)::numeric, 0), v_cap))::int else 0 end))
      into v_dev from unnest(array['burns', 'gathers', 'arrows']) f;
    v_dev := v_dev || jsonb_build_object('dev', true);
  end if;
  if v_c.prog_synced then
    update vm_characters set marks = v_marks || v_dev, updated_at = now() where id = p_char;
    return vm_char_json(p_char);
  end if;
  -- kills by kind: only kinds the realm knows, only the part above its own count
  if jsonb_typeof(v_p->'k') = 'object' then
    for v_r in select e.key, e.value from jsonb_each(v_p->'k') e
               where jsonb_typeof(e.value) = 'number' and exists (select 1 from vm_mob_kinds mk where mk.kind = e.key) loop
      v_n := least(floor(least((v_r.value #>> '{}')::numeric, v_cap))::int, v_cap) - coalesce((v_c.kill_counts->>v_r.key)::int, 0);
      if v_n > 0 then v_k := v_k || jsonb_build_object(v_r.key, v_n); end if;
    end loop;
    select coalesce(jsonb_agg(b.id order by b.id), '[]'::jsonb) into v_b from vm_bosses b
      where jsonb_typeof(v_p->'k'->('boss_' || b.id)) = 'number' and (v_p->'k'->>('boss_' || b.id))::numeric >= 1;
  end if;
  select coalesce(jsonb_agg(z.id order by z.id), '[]'::jsonb) into v_z from vm_zones z
    where (jsonb_typeof(v_p->'z') = 'array' and v_p->'z' ? z.id) or coalesce(v_marks->'z', '[]'::jsonb) ? z.id;
  v_marks := v_marks || jsonb_build_object('k', v_k, 'z', v_z, 'bosses', coalesce(v_b, '[]'::jsonb),
    'parries', greatest(coalesce((v_marks->>'parries')::int, 0), case when jsonb_typeof(v_p->'parries') = 'number' then floor(least(greatest((v_p->>'parries')::numeric, 0), v_cap))::int else 0 end),
    'dodges', greatest(coalesce((v_marks->>'dodges')::int, 0), case when jsonb_typeof(v_p->'dodges') = 'number' then floor(least(greatest((v_p->>'dodges')::numeric, 0), v_cap))::int else 0 end),
    'falls', case when jsonb_typeof(v_p->'falls') = 'number' then floor(least(greatest((v_p->>'falls')::numeric, 0), v_cap))::int else 0 end);
  -- a book the realm already holds stands; otherwise the device's, cleaned
  v_book := case when v_c.talents <> '{}'::jsonb then v_c.talents else vm_talents_clean(v_p->'tal', vm_level_of(v_c.xp)) end;
  -- crafts are not taken in: Maker's Hands heals by the realm's own count (GP-maker), which only the realm raises
  update vm_characters set marks = v_marks || v_dev, talents = v_book, prog_synced = true, updated_at = now() where id = p_char;
  return vm_char_json(p_char);
end $$;

-- PROG-01 end
create or replace function vm_char_json(p_char uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_c vm_characters; v_w text; v_place text; v_l int; v_lx jsonb := coalesce(vm_cfg('level_xp'), '[0]'::jsonb); v_lo int;
begin
  select * into v_c from vm_characters where id = p_char;
  select d.name into v_w from vm_items i join vm_item_defs d on d.id = i.def
    where i.character_id = p_char and i.equipped and d.slot = 'main' limit 1;
  select name into v_place from vm_worlds where id = v_c.last_world;
  v_l := vm_level_of(v_c.xp);
  v_lo := coalesce((v_lx->>(v_l - 1))::int, 0);
  return jsonb_build_object(
    'id', v_c.id, 'name', v_c.name, 'look', vm_clean_look(v_c.look), 'hp', v_c.hp, 'max_hp', v_c.max_hp, 'mana_max', v_c.mana_max,
    'flags', v_c.flags - 'gather_at', 'kills', v_c.kills, 'deaths', v_c.deaths, 'play_seconds', v_c.play_seconds,
    'level', v_l, 'xp', v_c.xp, 'xp_lo', v_lo, 'xp_hi', coalesce((v_lx->>v_l)::int, v_lo),
    'crowns', vm_count(p_char, 'coin_crown'), 'kill_counts', v_c.kill_counts, 'quests', v_c.quests,
    'crafts', v_c.crafts, 'talents', vm_talents_clean(v_c.talents, v_l), 'marks', vm_marks_json(p_char),
    'prog_synced', v_c.prog_synced and coalesce((v_c.marks->>'dev')::boolean, false), 'weapon', coalesce(v_w, 'Fists'), 'items', vm_items_json(p_char),
    'last_world', v_c.last_world, 'place', v_place);
end $$;

-- Seats in use: players (other than the owner) with a current, undeleted character in the world.
create or replace function vm_seats(p_world uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct m.player_id)::int from vm_members m join vm_characters c on c.id = m.character_id
  where m.world_id = p_world and m.left_at is null and not c.deleted
$$;

create or replace function vm_world_card(p_world uuid, p_player uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', w.id, 'code', w.code, 'name', w.name, 'mine', w.owner = p_player, 'day', w.day, 'hour', w.hour,
    'max', w.max_players, 'cookie', coalesce((w.flags->>'cookie')::boolean, false), 'gate', coalesce((w.flags->>'gate')::boolean, false),
    'players', vm_seats(w.id),
    'online', (select count(*) from vm_members m where m.world_id = w.id and m.left_at is null and m.last_seen > now() - interval '40 seconds'),
    'members', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'online', m.last_seen > now() - interval '40 seconds') order by m.joined_at)
                         from vm_members m join vm_characters c on c.id = m.character_id where m.world_id = w.id and m.left_at is null and not c.deleted), '[]'::jsonb))
  from vm_worlds w where w.id = p_world
$$;

create or replace function vm_world_json(p_world uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', w.id, 'code', w.code, 'name', w.name, 'flags', w.flags, 'hour', w.hour, 'day', w.day, 'boss', w.boss,
    'nodes', w.nodes, 'dead_mobs', w.dead_mobs, 'max', w.max_players, 'now', now(),
    'members', coalesce((select jsonb_agg(jsonb_build_object('character_id', c.id, 'name', c.name, 'look', c.look,
                                                             'online', m.last_seen > now() - interval '40 seconds') order by m.joined_at)
                         from vm_members m join vm_characters c on c.id = m.character_id where m.world_id = w.id and m.left_at is null and not c.deleted), '[]'::jsonb))
  from vm_worlds w where w.id = p_world
$$;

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
    'beard', least(1, greatest(0, coalesce((p_look->>'beard')::int, 0))))
$$;

create or replace function vm_clean_name(p_name text) returns text language sql immutable set search_path = pg_catalog as $$
  select coalesce(nullif(left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g')), 18), ''), 'Walker')
$$;

-- GP-heal: a character carries at most four healing items in all (anything eaten, drunk or bound
-- on for health: bandages, draughts, tonics, food), counted together across every stack.
create or replace function vm_heal_cap() returns int language sql immutable as $$ select 4 $$;
create or replace function vm_is_heal(p_def text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from vm_item_defs where id = p_def and kind = 'consumable' and heal > 0)
$$;
create or replace function vm_heal_count(p_char uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(i.count), 0)::int from vm_items i join vm_item_defs d on d.id = i.def
   where i.character_id = p_char and d.kind = 'consumable' and d.heal > 0
$$;
-- How many more of p_def the character can take: no limit (a large number) for anything that is not healing.
create or replace function vm_room_for(p_char uuid, p_def text) returns int language sql stable security definer set search_path = public as $$
  select case when vm_is_heal(p_def) then greatest(0, vm_heal_cap() - vm_heal_count(p_char)) else 1000000 end
$$;
-- For anything paid for (bought, traded, crafted): refuse before the price is taken.
create or replace function vm_need_room(p_char uuid, p_def text, p_n int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if vm_room_for(p_char, p_def) < p_n then
    raise exception 'You can carry only % healing items', vm_heal_cap();
  end if;
end $$;

-- Gives up to p_n and returns how many were taken: healing items stop at the limit of four, so a
-- character already over it (a save from before the limit) keeps what it has and gains none.
create or replace function vm_add_item(p_char uuid, p_def text, p_n int) returns int
language plpgsql security definer set search_path = public as $$
begin
  if p_n is null or p_n <= 0 then return 0; end if;
  return vm_put_item(p_char, p_def, least(p_n, vm_room_for(p_char, p_def)));
end $$;

-- The same without the healing limit: only for carrying an existing save's items over unchanged.
create or replace function vm_put_item(p_char uuid, p_def text, p_n int) returns int
language plpgsql security definer set search_path = public as $$
declare v_d vm_item_defs; v_left int := p_n; v_r record; v_take int; v_seq int;
begin
  select * into v_d from vm_item_defs where id = p_def;
  if not found or p_n is null or p_n <= 0 then return 0; end if;
  if v_d.soulbound then
    if exists (select 1 from vm_items where character_id = p_char and def = p_def) then return 0; end if;
    update vm_characters set seq = seq + 1 where id = p_char returning seq into v_seq;
    insert into vm_items (character_id, uid, def, count, soulbound) values (p_char, 'i' || v_seq, p_def, 1, true)
      on conflict do nothing;
    return 1;
  end if;
  if v_d.stack > 1 then
    for v_r in select uid, count from vm_items where character_id = p_char and def = p_def and count < v_d.stack order by length(uid), uid loop
      exit when v_left <= 0;
      v_take := least(v_d.stack - v_r.count, v_left);
      update vm_items set count = count + v_take where character_id = p_char and uid = v_r.uid;
      v_left := v_left - v_take;
    end loop;
  end if;
  while v_left > 0 loop
    v_take := least(v_left, greatest(1, v_d.stack));
    update vm_characters set seq = seq + 1 where id = p_char returning seq into v_seq;
    insert into vm_items (character_id, uid, def, count) values (p_char, 'i' || v_seq, p_def, v_take);
    v_left := v_left - v_take;
  end loop;
  return p_n;
end $$;

-- Removes p_n of an item or raises: callers hold the character lock, and nothing is taken unless
-- all of it is there. With p_uid, only from that one stack (an emptied stack is gone, and with it
-- whatever it had equipped).
create or replace function vm_take_item(p_char uuid, p_def text, p_n int, p_uid text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_have int; v_left int := p_n; v_r record; v_rows int;
begin
  select coalesce(sum(count), 0) into v_have from vm_items where character_id = p_char and def = p_def and (p_uid is null or uid = p_uid);
  if v_have < p_n then raise exception 'materials'; end if;
  for v_r in select uid, count from vm_items where character_id = p_char and def = p_def and (p_uid is null or uid = p_uid)
             order by equipped, length(uid), uid for update loop
    exit when v_left <= 0;
    if v_r.count <= v_left then
      delete from vm_items where character_id = p_char and uid = v_r.uid;
      get diagnostics v_rows = row_count;
      if v_rows <> 1 then raise exception 'materials'; end if;
      v_left := v_left - v_r.count;
    else
      update vm_items set count = count - v_left where character_id = p_char and uid = v_r.uid and count > v_left;
      get diagnostics v_rows = row_count;
      if v_rows <> 1 then raise exception 'materials'; end if;
      v_left := 0;
    end if;
  end loop;
  if v_left > 0 then raise exception 'materials'; end if;
  return true;
end $$;

create or replace function vm_pick_tier(p_char uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(max(d.tier), 0) from vm_items i join vm_item_defs d on d.id = i.def
  where i.character_id = p_char and d.moveset like '%pick%'
$$;

create or replace function vm_axe_tier(p_char uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(max(d.tier), 0) from vm_items i join vm_item_defs d on d.id = i.def
  where i.character_id = p_char and d.family = 'axe'
$$;

create or replace function vm_equip_uid(p_char uuid, p_uid text) returns void
language plpgsql security definer set search_path = public as $$
declare v_slot text;
begin
  select d.slot into v_slot from vm_items i join vm_item_defs d on d.id = i.def where i.character_id = p_char and i.uid = p_uid;
  if not found or v_slot = 'none' then return; end if;
  update vm_items i set equipped = false from vm_item_defs d where d.id = i.def and i.character_id = p_char and d.slot = v_slot;
  update vm_items set equipped = true where character_id = p_char and uid = p_uid;
end $$;

create or replace function vm_equip_def(p_char uuid, p_def text) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid text;
begin
  select uid into v_uid from vm_items where character_id = p_char and def = p_def order by length(uid) desc, uid desc limit 1;
  if v_uid is not null then perform vm_equip_uid(p_char, v_uid); end if;
end $$;

create or replace function vm_tick(p_world uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_dt double precision; v_h double precision;
begin
  select least(extract(epoch from now() - clock_at), 30), hour into v_dt, v_h from vm_worlds where id = p_world;
  if v_dt is null or v_dt < 1 then return; end if;
  v_h := v_h + v_dt / 90.0;
  update vm_worlds set
    hour = (v_h - 24 * floor(v_h / 24))::real,
    day = day + floor(v_h / 24)::int,
    clock_at = now()
  where id = p_world;
end $$;

-- A fresh fight for every boss the world does not know yet (worlds made before a boss existed).
create or replace function vm_boss_fill(p_world uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_add jsonb;
begin
  select coalesce(jsonb_object_agg(b.id, jsonb_build_object('hp', b.hp, 'max', b.hp, 'dead', false, 'fight', 1)), '{}'::jsonb) into v_add
    from vm_bosses b join vm_worlds w on w.id = p_world where not (w.boss ? b.id);
  if v_add <> '{}'::jsonb then
    update vm_worlds set boss = v_add || boss where id = p_world;
  end if;
end $$;

-- Shrines a member has found in this world. Everyone knows the Hearthfen bedroll.
create or replace function vm_shrine_known(p_flags jsonb, p_shrine text) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select p_shrine = 'hearthfen' or coalesce(p_flags ? ('sh_' || p_shrine), false)
         -- the forest shrine lit before shrines were data
         or (p_shrine = 'forest' and coalesce(p_flags ? 'shrine', false))
$$;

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

-- Is a quest step's condition true right now? p_b is the step's baseline (kills of that kind when it began).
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
    return exists (select 1 from vm_grants where world_id = p_world and boss = p_step->>'boss' and character_id = p_char);
  elsif v_k = 'level' then
    return vm_level_of(v_c.xp) >= v_n;
  end if;
  return false;
end $$;

-- A step's baseline as it begins: kill steps count from the kills you already have.
create or replace function vm_quest_baseline(p_char uuid, p_step jsonb) returns int
language sql stable security definer set search_path = public as $$
  select case when p_step->>'k' = 'kill'
    then coalesce((select (kill_counts->>(p_step->>'kind'))::int from vm_characters where id = p_char), 0) else 0 end
$$;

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
    then 2 else 1 end)
$$;

-- ------------------------------------------------------------------ client API
create or replace function vm_register(p_secret text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_secret is null or length(p_secret) < 24 then raise exception 'Weak device key'; end if;
  insert into vm_players (secret_hash) values (vm_hash(p_secret)) returning id into v_id;
  return v_id;
end $$;

create or replace function vm_profile(p_player uuid, p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform vm_auth(p_player, p_secret);
  update vm_players set last_seen = now() where id = p_player;
  return jsonb_build_object(
    'characters', coalesce((select jsonb_agg(vm_char_json(c.id) order by c.updated_at desc) from vm_characters c
                            where c.player_id = p_player and not c.deleted), '[]'::jsonb),
    'worlds', coalesce((select jsonb_agg(vm_world_card(w.id, p_player) order by w.updated_at desc) from vm_worlds w
                        where not w.deleted and (w.owner = p_player or exists (select 1 from vm_members m where m.world_id = w.id and m.player_id = p_player and m.left_at is null))), '[]'::jsonb));
end $$;

create or replace function vm_create_character(p_player uuid, p_secret text, p_name text, p_look jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform vm_auth(p_player, p_secret);
  if (select count(*) from vm_characters where player_id = p_player and not deleted) >= 6 then
    raise exception 'You already have six characters';
  end if;
  -- CHARSELECT-01: a blank name (empty, spaces, or only control/markup characters) is REJECTED,
  -- never silently replaced by 'Walker' (decided 13 Dec 2026). vm_clean_name keeps its
  -- fallback only for importing an old save, which may legitimately carry no name.
  if btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g')) = '' then
    raise exception 'Give your character a name';
  end if;
  -- CHARSELECT-01: duplicate names are forbidden, case-insensitive on the cleaned
  -- name, per player, non-deleted characters only. The client pre-checks against
  -- the profile list for immediate feedback; this is the authority.
  if exists (select 1 from vm_characters where player_id = p_player and not deleted and lower(name) = lower(vm_clean_name(p_name))) then
    raise exception 'You already have a character called %', vm_clean_name(p_name);
  end if;
  insert into vm_characters (player_id, name, look) values (p_player, vm_clean_name(p_name), vm_clean_look(p_look)) returning id into v_id;
  perform vm_add_item(v_id, 'arm_cloth', 1);
  update vm_items set equipped = true where character_id = v_id and def = 'arm_cloth';
  return vm_char_json(v_id);
end $$;

-- One-time import of a character from an older local (single player) save.
create or replace function vm_import_character(p_player uuid, p_secret text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_it jsonb; v_src text := left(p_payload->>'source', 80); v_flags jsonb := coalesce(p_payload->'flags', '{}'::jsonb);
        v_cookie boolean := coalesce((v_flags->>'cookie')::boolean, false); v_def vm_item_defs; v_best text; v_shield text;
begin
  perform vm_auth(p_player, p_secret);
  -- a local save is client data: it can bring a character's look, name and early gear, never
  -- uniques, keys, late-tier items, experience or boss progress (those are earned in a world)
  v_cookie := false;
  if v_src is null or v_src !~ '^slot[0-2]:' then raise exception 'That save cannot be imported'; end if;
  select id into v_id from vm_characters where player_id = p_player and flags->>'imported' = v_src and not deleted;
  if found then return vm_char_json(v_id); end if;
  perform 1 from vm_players where id = p_player for update;
  if (select imports from vm_players where id = p_player) >= 3 then raise exception 'This device has already brought in its saves'; end if;
  if (select count(*) from vm_characters where player_id = p_player and not deleted) >= 6 then
    raise exception 'You already have six characters';
  end if;
  update vm_players set imports = imports + 1 where id = p_player;
  insert into vm_characters (player_id, name, look, flags, mana_max, kills, deaths, play_seconds)
  values (p_player, vm_clean_name(p_payload->>'name'), vm_clean_look(p_payload->'look'),
          jsonb_build_object('talked', coalesce((v_flags->>'talked')::boolean, false), 'imported', v_src),
          0,
          least(greatest(coalesce((p_payload->>'kills')::int, 0), 0), 100),
          least(greatest(coalesce((p_payload->>'deaths')::int, 0), 0), 1000),
          least(greatest(coalesce((p_payload->>'time')::int, 0), 0), 360000))
  returning id into v_id;
  -- at most 20 of each kind, however many times the save lists it; never crowns (they buy things)
  for v_it in select jsonb_build_object('def', e->>'def', 'count', sum(least(greatest(coalesce((e->>'count')::int, 1), 1), 20)))
              from jsonb_array_elements(case when jsonb_typeof(p_payload->'items') = 'array' then p_payload->'items' else '[]'::jsonb end) e
              group by e->>'def' loop
    select * into v_def from vm_item_defs where id = v_it->>'def';
    -- only what a first-release save could hold, and one of each piece of gear
    continue when not found or not (v_def.id = any (array['mat_wood','mat_flint','mat_fibre','mat_stone','mat_bone','mat_leather',
      'mat_copper','wpn_stone_knife','wpn_stone_pick','wpn_copper_pick','wpn_copper_sword','arm_stump_shield','cons_bandage']));
    perform vm_put_item(v_id, v_def.id, least((v_it->>'count')::int, case when v_def.stack = 1 then 1 else 20 end));
  end loop;
  perform vm_add_item(v_id, 'arm_cloth', 1);
  update vm_items set equipped = true where character_id = v_id and def = 'arm_cloth';
  select i.def into v_best from vm_items i join vm_item_defs d on d.id = i.def
    where i.character_id = v_id and d.slot = 'main' and d.moveset not like '%pick%' order by d.damage desc limit 1;
  if v_best is not null then perform vm_equip_def(v_id, v_best); end if;
  select i.def into v_shield from vm_items i join vm_item_defs d on d.id = i.def where i.character_id = v_id and d.slot = 'off' limit 1;
  if v_shield is not null then perform vm_equip_def(v_id, v_shield); end if;
  return vm_char_json(v_id);
end $$;

create or replace function vm_delete_character(p_player uuid, p_secret text, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  -- soft delete: the row stays so world history (grants, hits) keeps its references.
  -- Members before the character (lock order).
  update vm_members set last_seen = now() - interval '10 minutes', left_at = coalesce(left_at, now()) where character_id = p_char;
  update vm_characters set deleted = true, updated_at = now() where id = p_char;
  return vm_profile(p_player, p_secret);
end $$;

create or replace function vm_character(p_player uuid, p_secret text, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  return vm_char_json(p_char);
end $$;

create or replace function vm_create_world(p_player uuid, p_secret text, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_code text; v_id uuid; v_alpha text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; v_i int; v_name text; v_boss jsonb; v_hp int;
begin
  perform vm_auth(p_player, p_secret);
  if (select count(*) from vm_worlds where owner = p_player and not deleted) >= 6 then raise exception 'You already own six worlds'; end if;
  v_name := coalesce(nullif(left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g')), 32), ''), 'A Realm');
  loop
    v_code := '';
    for v_i in 1..6 loop
      v_code := v_code || substr(v_alpha, 1 + floor(random() * length(v_alpha))::int, 1);
    end loop;
    exit when not exists (select 1 from vm_worlds where code = v_code);
  end loop;
  -- a fresh fight for every boss; Cookie falls back to the older 'cookie_hp' setting if the boss table lacks it
  select coalesce(jsonb_object_agg(id, jsonb_build_object('hp', hp, 'max', hp, 'dead', false, 'fight', 1)), '{}'::jsonb) into v_boss from vm_bosses;
  if not (v_boss ? 'cookie') then
    v_hp := coalesce((vm_cfg('cookie_hp') #>> '{}')::int, 280);
    v_boss := v_boss || jsonb_build_object('cookie', jsonb_build_object('hp', v_hp, 'max', v_hp, 'dead', false, 'fight', 1));
  end if;
  insert into vm_worlds (code, name, owner, seed, boss)
  values (v_code, v_name, p_player, floor(random() * 1000000)::int, v_boss)
  returning id into v_id;
  return vm_world_card(v_id, p_player);
end $$;

create or replace function vm_join(p_player uuid, p_secret text, p_code text, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_w vm_worlds; v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')); v_players int;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  -- lock the world so two people joining at once cannot both take the last seat
  select * into v_w from vm_worlds where code = v_code and not deleted for update;
  if not found then raise exception 'No world has that code'; end if;
  if not exists (select 1 from vm_members m join vm_characters c on c.id = m.character_id
                 where m.world_id = v_w.id and m.player_id = p_player and m.left_at is null and not c.deleted) then
    v_players := vm_seats(v_w.id);
    if v_w.owner <> p_player and v_players >= v_w.max_players then raise exception 'That world already has four players'; end if;
  end if;
  return vm_enter_internal(v_w.id, p_char, p_player);
end $$;

create or replace function vm_enter(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  if exists (select 1 from vm_worlds where id = p_world and deleted) then raise exception 'That world is gone'; end if;
  if not exists (select 1 from vm_worlds where id = p_world and owner = p_player)
     and not exists (select 1 from vm_members where world_id = p_world and player_id = p_player and left_at is null) then
    raise exception 'Join that world with its code first';
  end if;
  return vm_enter_internal(p_world, p_char, p_player);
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

-- Every few seconds: persist the position (if it is physically possible), health and play time,
-- advance the world clock, and return the shared world state.
--
-- Within a zone you can only have walked so far since the last save. Changing zone needs a door:
-- a portal from your old zone to the new one, near where you last stood, and open (its world
-- flag set). After death or on first entry (no saved position) you may wake anywhere. Clients
-- that only know "castle or not" leave p_zone out and send p_dungeon.
-- MP-03 runner lease. One client simulates a zone's foes; the others show what it sends. The server
-- says which: a lease on (world, zone) held by one member's connection for vm_lease_ms(), renewed by
-- that connection claiming again. When it lapses the next claimant gets it.
create or replace function vm_lease_ms() returns int language sql immutable set search_path = pg_catalog as $$ select 6000 $$;

-- Who holds the lease on a zone now (null when nobody does): the connection, its character, and the time left.
create or replace function vm_lease_of(p_world uuid, p_zone text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('zone', m.run_zone, 'cid', m.run_cid, 'ch', m.character_id,
                            'ms', ceil(extract(epoch from m.run_until - now()) * 1000)::int)
    from vm_members m
   where m.world_id = p_world and m.run_zone = p_zone and m.run_until > now() and m.left_at is null
   order by m.run_until desc limit 1
$$;

-- Ask to run a zone (or keep running it). Answers who holds the lease either way, so a client that is
-- refused learns whom to follow. p_release gives the lease up (walking out of the zone).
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

create or replace function vm_save_health(p_char uuid, p_hp real, p_play int) returns void
language plpgsql set search_path = public as $$
declare v_c vm_characters; v_at timestamptz; v_cap double precision; v_hp real;
begin
  select * into strict v_c from vm_characters where id = p_char for update;
  v_at := greatest(v_c.last_hp_at, clock_timestamp());
  v_hp := least(v_c.hp, v_c.max_hp);
  if p_hp is not null then
    -- Passive heal is at most 2 HP/sec (Game.ts); vm_use already credits its heal to hp.
    v_cap := least(v_c.max_hp, v_c.hp + v_c.hp_heal_overflow + 2 * extract(epoch from v_at - v_c.last_hp_at));
    v_hp := least(greatest(p_hp, 0), v_cap);
    if p_hp > v_cap then
      raise log 'MP-06 HP clamped for character %: reported %, allowed %', p_char, p_hp, v_cap;
    end if;
  end if;
  update vm_characters set hp = v_hp,
    last_hp_at = case when p_hp is null then last_hp_at else v_at end,
    hp_heal_overflow = case when p_hp is null then hp_heal_overflow else 0 end,
    play_seconds = play_seconds + least(greatest(coalesce(p_play, 0), 0), 60), updated_at = now()
    where id = p_char;
end $$;

create or replace function vm_heartbeat(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_x real, p_z real, p_yaw real,
                                        p_dungeon boolean default null, p_hp real default null, p_play int default 0,
                                        p_zone text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_dt double precision; v_ok boolean := true; v_w vm_worlds; v_zone text; v_z vm_zones;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_tick(p_world);
  select * into v_w from vm_worlds where id = p_world;
  select * into v_m from vm_members where world_id = p_world and character_id = p_char and left_at is null for update;
  if not found then raise exception 'Not in this world'; end if;
  v_zone := coalesce(p_zone, case when coalesce(p_dungeon, false) then 'castle' else 'over' end);
  v_dt := greatest(0.2, extract(epoch from now() - v_m.pos_at));
  select * into v_z from vm_zones where id = v_zone;
  if not found or p_x is null or p_z is null
     or p_x - v_z.ox < v_z.min_x - 30 or p_x - v_z.ox > v_z.max_x + 30 or p_z < v_z.min_z - 30 or p_z > v_z.max_z + 30 then
    -- an unknown zone, or a position that is not in the zone it claims
    v_ok := false;
  elsif v_m.x is null then
    -- a first entry or a wake after a fall: only at a place you can wake (the bedroll and the
    -- start of the road, a shrine you know, or a doorway of the zone you wake in)
    if not (
         (v_zone = 'over' and least(vm_dist(p_x, p_z, 1.5, -22), vm_dist(p_x, p_z, -7.4, -11.9)) < 25)
      or exists (select 1 from vm_shrines s where s.zone = v_zone and vm_shrine_known(v_m.flags, s.id) and vm_dist(p_x, p_z, s.x, s.z) < 25)
      -- the front door of a dungeon, out in a zone this world has opened the way to
      or (not v_z.indoor and exists (
            with recursive open_zones(z) as (
              select 'over'::text
              union
              select p2.to_zone from vm_portals p2 join open_zones o on p2.from_zone = o.z
                where p2.flag is null or coalesce((v_w.flags->>p2.flag)::boolean, false))
            select 1 from vm_portals p join vm_zones tz on tz.id = p.to_zone
              where p.from_zone = v_zone and tz.indoor and vm_dist(p_x, p_z, p.x, p.z) < p.r + 20
                and v_zone in (select z from open_zones)))) then
      v_ok := false;
    end if;
  elsif v_m.zone = v_zone then
    if vm_dist(p_x, p_z, v_m.x, v_m.z) > 9.5 * v_dt + 8 then v_ok := false; end if;
  elsif not exists (select 1 from vm_portals p
                    where p.from_zone = v_m.zone and p.to_zone = v_zone
                      and vm_dist(v_m.x, v_m.z, p.x, p.z) < p.r + 12 + 9.5 * least(v_dt, 6)
                      and (p.flag is null or coalesce((v_w.flags->>p.flag)::boolean, false))) then
    v_ok := false;
  end if;
  if v_ok then
    update vm_members set x = p_x, z = p_z, yaw = coalesce(p_yaw, yaw), zone = v_zone, dungeon = (v_zone = 'castle'),
                          pos_at = now(), last_seen = now()
      where world_id = p_world and character_id = p_char;
  else
    update vm_members set last_seen = now() where world_id = p_world and character_id = p_char;
  end if;
  perform vm_save_health(p_char, p_hp, p_play);
  -- MP-03: a lease on a zone this member has left is given up. The heartbeat does not renew a lease: it does
  -- not know which connection is calling, and a second tab would keep a closed tab's lease alive.
  if v_m.run_zone is not null and v_m.run_zone is distinct from (case when v_ok then v_zone else v_m.zone end) then
    update vm_members set run_zone = null, run_cid = null, run_until = null where world_id = p_world and character_id = p_char;
  end if;
  select * into v_w from vm_worlds where id = p_world;
  return jsonb_build_object('ok', v_ok, 'zone', case when v_ok then v_zone else v_m.zone end,
    'hour', v_w.hour, 'day', v_w.day, 'flags', v_w.flags, 'boss', v_w.boss, 'now', now(),
    'lease', vm_lease_of(p_world, case when v_ok then v_zone else v_m.zone end),
    'online', (select count(*) from vm_members where world_id = p_world and last_seen > now() - interval '40 seconds'));
end $$;

-- The castle's doors before zones were data (vm_portals replaces it). Kept: harmless and internal.
create or replace function vm_at_portal(p_dungeon boolean, p_x real, p_z real, p_dt double precision) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select case when p_dungeon
    then least(sqrt((p_x - 1200) ^ 2 + (p_z - 2.2) ^ 2), sqrt((p_x - 1200) ^ 2 + (p_z - 117.8) ^ 2)) < 12 + 9.5 * least(p_dt, 6)
    else sqrt(p_x ^ 2 + (p_z - 163.5) ^ 2) < 12 + 9.5 * least(p_dt, 6) end
$$;

create or replace function vm_leave(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  update vm_members set last_seen = now() - interval '10 minutes', run_zone = null, run_cid = null, run_until = null
    where world_id = p_world and character_id = p_char;
end $$;

-- Resting at the bedroll mends the character. The clock moves on (to morning, or by two hours)
-- only when nobody else is in the world: in a shared world the clock belongs to everyone.
create or replace function vm_rest(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_w vm_worlds; v_h real;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  select * into v_w from vm_worlds where id = p_world for update;
  select * into v_m from vm_members
    where world_id = p_world and character_id = p_char and left_at is null
      and last_seen > now() - interval '40 seconds' for update;
  if not found then raise exception 'Not active in this world'; end if;
  if v_m.zone <> 'over' or v_m.x is null or vm_dist(v_m.x, v_m.z, -7.4, -11.9) > 16 then raise exception 'Your bedroll is in Hearthfen'; end if;
  perform vm_tick(p_world);
  select * into v_w from vm_worlds where id = p_world;
  perform vm_lock_char(p_char);
  update vm_characters set hp = max_hp, last_hp_at = clock_timestamp(), hp_heal_overflow = 0, updated_at = now()
    where id = p_char;
  if exists (select 1 from vm_members where world_id = p_world and character_id <> p_char and player_id <> p_player
             and left_at is null and last_seen > now() - interval '40 seconds') then
    return jsonb_build_object('hour', v_w.hour, 'day', v_w.day, 'slept', false);
  end if;
  v_h := case when v_w.hour > 18 or v_w.hour < 6 then 6.6 else v_w.hour + 2 end;
  update vm_worlds set hour = v_h, day = day + case when v_w.hour > 18 then 1 else 0 end, clock_at = now(), updated_at = now()
    where id = p_world returning * into v_w;
  return jsonb_build_object('hour', v_w.hour, 'day', v_w.day, 'slept', true);
end $$;

-- Leave a world for good (it disappears from your list and frees your seat). Rejoin with the code.
create or replace function vm_leave_world(p_player uuid, p_secret text, p_world uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform vm_auth(p_player, p_secret);
  if exists (select 1 from vm_worlds where id = p_world and owner = p_player) then raise exception 'You made this world: it stays in your list'; end if;
  update vm_members set left_at = now(), last_seen = now() - interval '10 minutes' where world_id = p_world and player_id = p_player and left_at is null;
  return vm_profile(p_player, p_secret);
end $$;

-- The maker deletes a world: everyone in it leaves, and it frees one of the maker's six.
create or replace function vm_delete_world(p_player uuid, p_secret text, p_world uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform vm_auth(p_player, p_secret);
  perform 1 from vm_worlds where id = p_world and owner = p_player and not deleted for update;
  if not found then raise exception 'Only the world''s maker can do that'; end if;
  update vm_worlds set deleted = true, updated_at = now() where id = p_world;
  update vm_members set left_at = coalesce(left_at, now()), last_seen = now() - interval '10 minutes' where world_id = p_world;
  update vm_characters set last_world = null where last_world = p_world;
  return vm_profile(p_player, p_secret);
end $$;

-- The owner frees a seat (a lost phone, a friend who will not be back).
create or replace function vm_kick(p_player uuid, p_secret text, p_world uuid, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_target uuid;
begin
  perform vm_auth(p_player, p_secret);
  if not exists (select 1 from vm_worlds where id = p_world and owner = p_player) then raise exception 'Only the world''s maker can do that'; end if;
  select m.player_id into v_target from vm_members m join vm_characters c on c.id = m.character_id
    where m.world_id = p_world and m.left_at is null and c.name = p_name and m.player_id <> p_player limit 1;
  if v_target is null then raise exception 'Nobody by that name'; end if;
  update vm_members set left_at = now(), last_seen = now() - interval '10 minutes' where world_id = p_world and player_id = v_target and left_at is null;
  return vm_world_card(p_world, p_player);
end $$;

create or replace function vm_gather(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_node text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c vm_characters; v_n vm_nodes; v_w vm_worlds; v_st jsonb; v_left int; v_regrow timestamptz; v_m vm_members; v_got int;
begin
  v_c := vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  select * into v_n from vm_nodes where id = p_node;
  if not found then raise exception 'Nothing to gather there'; end if;
  -- Hearthfen's hand-placed nodes have no position in the data: those are checked by zone only
  if v_m.x is null or v_m.zone is distinct from coalesce(v_n.zone, 'over')
     or (v_n.x is not null and vm_dist(v_m.x, v_m.z, v_n.x, v_n.z) > 6 + 9.5 * least(extract(epoch from now() - v_m.pos_at), 2)) then
    raise exception 'Too far away';
  end if;
  select * into v_w from vm_worlds where id = p_world for update;
  perform vm_lock_char(p_char);
  select * into v_c from vm_characters where id = p_char;
  if v_n.seal is not null and not coalesce((v_w.flags->>'cookie')::boolean, false) then raise exception 'sealed'; end if;
  if v_n.tier >= 2 and (case when v_n.tool = 'axe' then vm_axe_tier(p_char) else vm_pick_tier(p_char) end) < v_n.tier then raise exception 'tier'; end if;
  if (v_c.flags->>'gather_at') is not null and (v_c.flags->>'gather_at')::timestamptz > now() - interval '350 milliseconds' then
    raise exception 'too fast';
  end if;
  v_st := v_w.nodes -> p_node;
  if v_st is null or (v_st->>'regrow_at')::timestamptz <= now() then v_left := v_n.max_left; else v_left := (v_st->>'left')::int; end if;
  if v_left <= 0 then raise exception 'spent'; end if;
  v_left := v_left - 1;
  v_regrow := now() + interval '75 seconds';
  update vm_worlds set nodes = nodes || jsonb_build_object(p_node, jsonb_build_object('left', v_left, 'regrow_at', v_regrow)), updated_at = now()
    where id = p_world;
  v_got := vm_add_item(p_char, v_n.item, least(1, vm_terrain_room(p_char, v_n.item, true)));
  if v_got < 1 then perform vm_terrain_overflow(v_m, v_n.item, 1 - v_got); end if;
  update vm_characters set flags = flags || jsonb_build_object('gather_at', now()) where id = p_char;
  return jsonb_build_object('items', vm_items_json(p_char), 'item', v_n.item, 'got', v_got,
                            'node', jsonb_build_object('id', p_node, 'left', v_left, 'regrow_at', v_regrow), 'now', now());
end $$;

-- GP-mining begin
create table if not exists vm_mine_defs (
  id text primary key, zone text not null, x real not null, z real not null,
  tier int not null, hits int not null, drops jsonb not null, reset_seconds int not null
);
create table if not exists vm_mine_state (
  character_id uuid not null references vm_characters(id) on delete cascade,
  node text not null references vm_mine_defs(id),
  hits_left int not null, regrow_at timestamptz,
  primary key (character_id, node)
);
create table if not exists vm_mine_strikes (
  character_id uuid not null references vm_characters(id) on delete cascade,
  strike uuid not null, node text not null references vm_mine_defs(id),
  primary key (character_id, strike)
);

alter table vm_mine_defs enable row level security;
alter table vm_mine_state enable row level security;
alter table vm_mine_strikes enable row level security;
revoke all on vm_mine_defs, vm_mine_state, vm_mine_strikes from public;

create or replace function vm_mine(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_node text, p_strike uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_c vm_characters; v_m vm_members; v_d vm_mine_defs; v_s vm_mine_state;
  v_receipt text; v_tier int; v_drop jsonb; v_n int; v_got int; v_drops jsonb := '[]'::jsonb;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  if p_node is null and p_strike is null then
    return jsonb_build_object('mining', 1, 'now', now(), 'nodes',
      coalesce((select jsonb_agg(jsonb_build_object('id', node, 'left', hits_left, 'regrow_at', regrow_at))
        from vm_mine_state where character_id = p_char and (regrow_at is null or regrow_at > now())), '[]'::jsonb));
  end if;
  if p_strike is null then raise exception 'Missing mining strike'; end if;
  select * into v_d from vm_mine_defs where id = p_node;
  if not found then raise exception 'No known ore seam'; end if;

  perform vm_lock_char(p_char);
  select * into v_c from vm_characters where id = p_char;
  select * into v_s from vm_mine_state where character_id = p_char and node = p_node;
  if v_s.hits_left is null or v_s.regrow_at <= now() then
    v_s.hits_left := v_d.hits;
    v_s.regrow_at := now();
  end if;

  -- Serialized under the character lock. A replay refreshes the bag and the seam but never strikes again.
  select node into v_receipt from vm_mine_strikes where character_id = p_char and strike = p_strike;
  if v_receipt is not null and v_receipt <> p_node then raise exception 'Mining strike already used'; end if;
  if v_receipt is null then
    if v_m.zone is distinct from v_d.zone or v_m.x is null or v_m.z is null or v_m.pos_at is null
      or v_m.pos_at < now() - interval '10 seconds' or vm_dist(v_m.x, v_m.z, v_d.x, v_d.z) > 3.3 then
      raise exception 'Too far from the seam';
    end if;
    select coalesce(max(d.tier), 0) into v_tier from vm_items i join vm_item_defs d on i.def = d.id
      where i.character_id = p_char and i.equipped and d.slot = 'main' and d.moveset like '%pick%';
    if v_tier < v_d.tier then raise exception 'Equip a stronger pick'; end if;
    if (v_c.flags->>'mine_at')::timestamptz > now() - interval '350 milliseconds' then raise exception 'Mining too fast'; end if;
    insert into vm_mine_strikes(character_id, strike, node) values (p_char, p_strike, p_node);
    update vm_characters set flags = flags || jsonb_build_object('mine_at', now()) where id = p_char;
    if v_s.hits_left <= 0 then
      return jsonb_build_object('items', vm_items_json(p_char), 'drops', v_drops, 'now', now(),
        'node', jsonb_build_object('id', p_node, 'left', 0, 'regrow_at', v_s.regrow_at));
    end if;

    v_s.hits_left := greatest(0, v_s.hits_left - least(2, 1 + v_tier - v_d.tier));
    v_s.regrow_at := case when v_s.hits_left = 0 then now() + v_d.reset_seconds * interval '1 second' end;
    insert into vm_mine_state(character_id, node, hits_left, regrow_at)
      values (p_char, p_node, v_s.hits_left, v_s.regrow_at)
      on conflict (character_id, node) do update set hits_left = excluded.hits_left, regrow_at = excluded.regrow_at;
    if v_s.hits_left = 0 then
      for v_drop in select value from jsonb_array_elements(v_d.drops) loop
        v_n := (v_drop->>1)::int;
        v_got := vm_add_item(p_char, v_drop->>0, least(v_n, vm_terrain_room(p_char, v_drop->>0, false)));
        if v_got < v_n then perform vm_terrain_overflow(v_m, v_drop->>0, v_n - v_got); end if;
        if v_got > 0 then v_drops := v_drops || jsonb_build_array(jsonb_build_array(v_drop->>0, v_got)); end if;
      end loop;
    end if;
  end if;
  return jsonb_build_object('items', vm_items_json(p_char), 'drops', v_drops, 'now', now(),
    'node', jsonb_build_object('id', p_node, 'left', v_s.hits_left, 'regrow_at', v_s.regrow_at));
end $$;
-- GP-mining end

-- GP-homesteads begin
-- Homestead content (issue #57, J2-1): the recipes made at a character's own stations and the
-- pieces a plot is built from, seeded by gen-seed.mjs from data/items.ts, data/base-stations.ts
-- and systems/homestead.ts. Kept apart from vm_recipes so vm_craft (town crafting) can never
-- match a homestead recipe. Content only: no per-character state and no functions yet.
create table if not exists vm_home_piece_defs (
  kind text primary key, name text not null,
  footprint text not null check (footprint in ('edge', 'floor', 'roof', 'prop')),
  wall boolean not null default false, storage int not null default 0 check (storage >= 0),
  cost jsonb not null, station text unique, upgrade jsonb,
  check ((station is null) = (upgrade is null))
);
create table if not exists vm_home_recipes (
  id text primary key, out_item text not null references vm_item_defs,
  n int not null default 1 check (n > 0),
  station text not null references vm_home_piece_defs (station),
  station_tier int not null check (station_tier in (1, 2)),
  level int not null default 1 check (level >= 1)
);
create table if not exists vm_home_recipe_inputs (
  recipe text not null references vm_home_recipes on delete cascade,
  item text not null references vm_item_defs, n int not null check (n > 0),
  primary key (recipe, item)
);

alter table vm_home_piece_defs enable row level security;
alter table vm_home_recipes enable row level security;
alter table vm_home_recipe_inputs enable row level security;
revoke all on vm_home_piece_defs, vm_home_recipes, vm_home_recipe_inputs from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on vm_home_piece_defs, vm_home_recipes, vm_home_recipe_inputs from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on vm_home_piece_defs, vm_home_recipes, vm_home_recipe_inputs from authenticated;
  end if;
end $$;

-- J2-2: each character's homestead, in rows the database can check. One vm_home_plots row per
-- character is the lock the build and craft functions will take and carries a revision the
-- client can use to spot stale data. A "plot" here is the character's collection of pieces,
-- which may stand anywhere in the overworld (build-anywhere); it is not a fenced area.
-- Plots belong to the character, not to a world (DDR-2).
create table if not exists vm_home_plots (
  character_id uuid primary key references vm_characters on delete cascade,
  rev int not null default 0 check (rev >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists vm_home_pieces (
  character_id uuid not null references vm_home_plots on delete cascade,
  key text not null, kind text not null references vm_home_piece_defs,
  i int not null, j int not null, turn int not null check (turn between 0 and 3),
  tier int not null default 1 check (tier in (1, 2)),
  primary key (character_id, key)
);
-- A stack in a chest. The piece reference is checked at the end of the statement (not
-- "restrict"), so removing a chest that still holds a stack is refused, while deleting a
-- whole plot or character takes its pieces and their stock together.
create table if not exists vm_home_stock (
  character_id uuid not null references vm_home_plots on delete cascade, piece_key text not null,
  item text not null references vm_item_defs, n int not null check (n between 1 and 99),
  primary key (character_id, piece_key, item),
  foreign key (character_id, piece_key) references vm_home_pieces (character_id, key) on delete no action
);

alter table vm_home_plots enable row level security;
alter table vm_home_pieces enable row level security;
alter table vm_home_stock enable row level security;
revoke all on vm_home_plots, vm_home_pieces, vm_home_stock from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on vm_home_plots, vm_home_pieces, vm_home_stock from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on vm_home_plots, vm_home_pieces, vm_home_stock from authenticated;
  end if;
end $$;

-- World-anchored build geometry, equal to systems/homestead.ts: vm_home_key = pieceKey,
-- vm_home_point = piecePoint (grid-derived; a placed piece stores this world point, which
-- snapPiece sets), vm_home_inside = inside (the piece's point inside WORLD_BOUNDS),
-- vm_home_supports = supports (a wall holding up the roof in cell r_i, r_j). Internal: not
-- in the client API list, so the privileges pass revokes them.
-- An edge piece lies along a cell's north edge (turn 0 or 2) or west edge (turn 1 or 3).
create or replace function vm_home_edge(p_kind text) returns boolean
language sql stable set search_path = public as $$
  select coalesce((select footprint = 'edge' from vm_home_piece_defs where kind = p_kind), false)
$$;
create or replace function vm_home_key(p_kind text, p_i int, p_j int, p_turn int) returns text
language sql stable set search_path = public as $$
  select case when vm_home_edge(p_kind) then (case when p_turn % 2 <> 0 then 'e' else 'n' end) else d.footprint end
         || ':' || p_i || ':' || p_j
  from vm_home_piece_defs d where d.kind = p_kind
$$;
create or replace function vm_home_point(p_kind text, p_i int, p_j int, p_turn int, out x double precision, out z double precision)
language sql stable set search_path = public as $$
  select (p_i + case when vm_home_edge(p_kind) and p_turn % 2 <> 0 then 0 else 0.5 end) * (c->>'step')::double precision,
         (c->>'grid_z')::double precision + (p_j + case when vm_home_edge(p_kind) and p_turn % 2 = 0 then 0 else 0.5 end) * (c->>'step')::double precision
  from (select value as c from vm_config where key = 'homestead') cfg
$$;
create or replace function vm_home_inside(p_kind text, p_i int, p_j int, p_turn int) returns boolean
language sql stable set search_path = public as $$
  select coalesce((
    select p_turn between 0 and 3
       and pt.x between (c->>'minX')::double precision and (c->>'maxX')::double precision
       and pt.z between (c->>'minZ')::double precision and (c->>'maxZ')::double precision
    from (select value as c from vm_config where key = 'homestead') cfg,
         vm_home_point(p_kind, p_i, p_j, p_turn) pt
    where exists (select 1 from vm_home_piece_defs where kind = p_kind)), false)
$$;
create or replace function vm_home_supports(p_kind text, p_i int, p_j int, p_turn int, p_roof_i int, p_roof_j int) returns boolean
language sql stable set search_path = public as $$
  select coalesce((select wall from vm_home_piece_defs where kind = p_kind), false) and
    case when p_turn % 2 <> 0 then p_j = p_roof_j and (p_i = p_roof_i or p_i = p_roof_i + 1)
         else p_i = p_roof_i and (p_j = p_roof_j or p_j = p_roof_j + 1) end
$$;
-- GP-homesteads end

-- Crafting by hand works anywhere. Everything else needs a station of the recipe's kind (any of
-- them: Hearthfen's forge or Holt's), in your zone, within its reach plus a few seconds' walk
-- (the last saved position is a little old). p_station is only the client's hint. A recipe
-- also needs the character's level to have reached the recipe's.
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
  return jsonb_build_object('items', vm_items_json(p_char), 'made', v_r.out_item, 'n', v_n, 'mod', v_mod,
                            'crafts', vm_note_craft(p_char, p_recipe));
end $$;

create or replace function vm_equip(p_player uuid, p_secret text, p_char uuid, p_uid text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_lock_char(p_char);
  perform vm_equip_uid(p_char, p_uid);
  return jsonb_build_object('items', vm_items_json(p_char));
end $$;

create or replace function vm_use(p_player uuid, p_secret text, p_char uuid, p_uid text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_d vm_item_defs; v_pct int := 0; v_heal int;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_lock_char(p_char);
  select d.* into v_d from vm_items i join vm_item_defs d on d.id = i.def where i.character_id = p_char and i.uid = p_uid;
  if not found then raise exception 'You do not have that'; end if;
  v_heal := case when v_d.kind = 'consumable' then v_d.heal else 0 end;
  if v_d.kind = 'consumable' and v_d.heal > 0 then
    if not vm_take_item(p_char, v_d.id, 1) then raise exception 'You do not have that'; end if;
    -- GP-maker: Maker's Hands, from the craft count the realm kept (read under the lock), never from the client
    v_pct := vm_maker_pct((select crafts from vm_characters where id = p_char));
    -- whole percent: heal * (100 + pct) is exact, so the realm and the client can round alike
    v_heal := round(v_d.heal * (100 + v_pct) / 100.0)::int;
    -- Keep the RPC's immediate save; any heal clipped here still counts once toward the next heartbeat.
    update vm_characters set hp = least(max_hp, hp + v_heal),
      hp_heal_overflow = hp_heal_overflow + greatest(0, hp + v_heal - max_hp)
      where id = p_char;
  elsif v_d.slot <> 'none' then
    perform vm_equip_uid(p_char, p_uid);
  end if;
  return jsonb_build_object('items', vm_items_json(p_char), 'heal', v_heal,
                            'base', case when v_d.kind = 'consumable' then v_d.heal else 0 end, 'maker_pct', v_pct);
end $$;

create or replace function vm_trade(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_trade text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_t vm_trades; v_in record;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  perform vm_lock_char(p_char);
  select * into v_t from vm_trades where id = p_trade;
  if not found then raise exception 'Unknown trade'; end if;
  for v_in in select item, n from vm_trade_inputs where trade = p_trade loop
    if vm_count(p_char, v_in.item) < v_in.n then raise exception 'You do not have enough'; end if;
  end loop;
  for v_in in select item, n from vm_trade_inputs where trade = p_trade loop
    if not vm_take_item(p_char, v_in.item, v_in.n) then raise exception 'You do not have enough'; end if;
  end loop;
  -- counted once what is given is gone; a refusal undoes the take
  perform vm_need_room(p_char, v_t.get_item, v_t.get_n);
  perform vm_add_item(p_char, v_t.get_item, v_t.get_n);
  return jsonb_build_object('items', vm_items_json(p_char));
end $$;

-- A foe dies once per spawn. The first claim records the death, rolls the loot (crowns are
-- ordinary drops), and pays the killer the foe's experience; any later claim for the same foe
-- before it respawns gets nothing.
create or replace function vm_loot(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_mob text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_s vm_mob_spawns; v_w vm_worlds; v_dead jsonb; v_r record; v_drops jsonb := '[]'::jsonb; v_until timestamptz; v_xp int; v_level int;
        v_m vm_members; v_share int := 0; v_got int; v_full int := 0;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  select * into v_s from vm_mob_spawns where key = p_mob;
  if not found then raise exception 'Unknown foe'; end if;
  -- only someone in the foe's zone and near its ground can claim it (foes chase, so the reach is wide)
  if v_m.x is null or v_m.zone is distinct from coalesce(v_s.zone, v_m.zone)
     or (v_s.x is not null and vm_dist(v_m.x, v_m.z, v_s.x, v_s.z) > 70 + 9.5 * least(extract(epoch from now() - v_m.pos_at), 6)) then
    raise exception 'That foe is not near you';
  end if;
  select * into v_w from vm_worlds where id = p_world for update;
  perform vm_lock_char(p_char);
  v_dead := v_w.dead_mobs -> p_mob;
  if v_dead is not null and (jsonb_typeof(v_dead) = 'null' or (v_dead #>> '{}')::timestamptz > now()) then
    return jsonb_build_object('items', vm_items_json(p_char), 'drops', '[]'::jsonb, 'dup', true, 'xp_gained', 0,
                              'level', (select vm_level_of(xp) from vm_characters where id = p_char), 'crowns', vm_count(p_char, 'coin_crown'));
  end if;
  v_until := case when v_s.respawns then now() + interval '150 seconds' else null end;
  update vm_worlds set dead_mobs = dead_mobs || jsonb_build_object(p_mob, v_until), updated_at = now() where id = p_world;
  for v_r in select item, n, chance from vm_loot where kind = v_s.kind loop
    if random() < v_r.chance then
      v_got := vm_add_item(p_char, v_r.item, v_r.n);
      v_full := v_full + v_r.n - v_got;
      if v_got > 0 then v_drops := v_drops || jsonb_build_array(jsonb_build_object('item', v_r.item, 'n', v_got)); end if;
    end if;
  end loop;
  v_xp := coalesce((select xp from vm_mob_kinds where kind = v_s.kind), 0);
  update vm_characters set kills = kills + 1,
                           kill_counts = kill_counts || jsonb_build_object(v_s.kind, coalesce((kill_counts->>v_s.kind)::int, 0) + 1)
    where id = p_char;
  -- a kill counts for party members in this land whose party mission is, right now, asking for
  -- this kind (a member busy in another call is passed over, not waited for). Personal quests and
  -- the main road are never credited by another's claim.
  update vm_characters c set kill_counts = c.kill_counts || jsonb_build_object(v_s.kind, coalesce((c.kill_counts->>v_s.kind)::int, 0) + 1)
  where c.id in (
    select c2.id from vm_characters c2 join vm_members m on m.character_id = c2.id
    where m.world_id = p_world and m.left_at is null and m.character_id <> p_char and m.zone = v_m.zone
      and m.last_seen > now() - interval '40 seconds'
      and exists (select 1 from vm_quests q
                  where coalesce((q.def->>'shared')::boolean, false)
                    and c2.quests ? q.id and not coalesce((c2.quests->q.id->>'done')::boolean, false)
                    and q.def->'steps'->coalesce((c2.quests->q.id->>'s')::int, 0)->>'k' = 'kill'
                    and q.def->'steps'->coalesce((c2.quests->q.id->>'s')::int, 0)->>'kind' = v_s.kind)
    for update of c2 skip locked);
  get diagnostics v_share = row_count;
  v_level := vm_add_xp(p_char, v_xp);
  return jsonb_build_object('shared', v_share) || jsonb_build_object('items', vm_items_json(p_char), 'drops', v_drops, 'full', v_full, 'dup', false, 'xp_gained', v_xp, 'level', v_level,
                            'xp', (select xp from vm_characters where id = p_char), 'crowns', vm_count(p_char, 'coin_crown'));
end $$;

-- ------------------------------------------------------------------ MP-11: who actually fought
-- A reward should go to the players who fought a foe, not to whoever sends the last claim (MP design
-- §2.3 stage B). A player who hits a foe tells the realm once (vm_mob_engage); the realm remembers it
-- for this foe's current spawn generation. Nothing here pays or refuses anything yet: MP-12 reads
-- vm_engagements when it moves the reward onto vm_mob_killed and vm_mob_reward, and vm_loot (the solo
-- and legacy path) is untouched. All additive: one table, three columns, one trigger, one function.
--
-- A spawn generation counts a foe's deaths in a world: the foe standing now is generation
-- (deaths so far) + 1. The count is kept by a trigger on vm_worlds.dead_mobs, so any path that records
-- a death (vm_loot today, vm_mob_killed later) advances it and no path has to remember to.
alter table vm_worlds add column if not exists mob_gen jsonb not null default '{}'::jsonb;
alter table vm_members add column if not exists engage_at timestamptz;
alter table vm_members add column if not exists engage_n int not null default 0;

create table if not exists vm_engagements (
  world_id uuid not null references vm_worlds on delete cascade,
  mob text not null,
  spawn_gen int not null,
  character_id uuid not null references vm_characters on delete cascade,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (world_id, mob, spawn_gen, character_id)
);
create index if not exists vm_engagements_mob on vm_engagements (world_id, mob, spawn_gen);
alter table vm_engagements enable row level security;
revoke all on vm_engagements from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on vm_engagements from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke all on vm_engagements from authenticated; end if;
end $$;

create or replace function vm_worlds_mob_gen() returns trigger
language plpgsql set search_path = public as $$
declare k text;
begin
  if new.dead_mobs is not distinct from old.dead_mobs then return new; end if;
  -- a death is a key that is new, or whose value (the respawn time) was just written again
  for k in select e.key from jsonb_each(new.dead_mobs) e where (old.dead_mobs -> e.key) is distinct from e.value loop
    new.mob_gen := new.mob_gen || jsonb_build_object(k, coalesce((new.mob_gen ->> k)::int, 0) + 1);
  end loop;
  return new;
end $$;
drop trigger if exists vm_worlds_mob_gen on vm_worlds;
create trigger vm_worlds_mob_gen before update of dead_mobs on vm_worlds for each row execute function vm_worlds_mob_gen();

/** The spawn generation of the foe standing in a world now: its deaths so far, plus one. Internal. */
create or replace function vm_spawn_gen(p_world uuid, p_mob text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((mob_gen ->> p_mob)::int, 0) + 1 from vm_worlds where id = p_world
$$;

/** Did this character engage this foe in its current spawn generation? Internal: MP-12 asks it before paying. */
create or replace function vm_engaged(p_world uuid, p_mob text, p_char uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from vm_engagements where world_id = p_world and mob = p_mob and character_id = p_char
                   and spawn_gen = vm_spawn_gen(p_world, p_mob))
$$;

-- "I am fighting this foe." Once per foe per character per spawn generation (a repeat only refreshes the
-- time and costs nothing). The caller must be a member standing in the foe's zone, at a point they could
-- have reached since their last saved position, and near the foe's ground; at most 4 new engagements a
-- second. A foe that is dead right now is not engaged (its next life is a new generation).
create or replace function vm_mob_engage(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_mob text, p_x real, p_z real) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_s vm_mob_spawns; v_m vm_members; v_w vm_worlds; v_dead jsonb; v_gen int; v_dt double precision;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  select * into v_s from vm_mob_spawns where key = p_mob;
  if not found then raise exception 'Unknown foe'; end if;
  if p_x is null or p_z is null or v_m.x is null or v_m.zone is distinct from coalesce(v_s.zone, v_m.zone) then
    raise exception 'That foe is not near you';
  end if;
  -- the claimed point must be one the heartbeat would accept from the last saved position (9.5 m/s plus 8 m)
  v_dt := greatest(extract(epoch from now() - v_m.pos_at), 0);
  if vm_dist(p_x, p_z, v_m.x, v_m.z) > 9.5 * v_dt + 8 then raise exception 'That foe is not near you'; end if;
  -- and be near the foe's ground (foes chase, so the reach is as wide as vm_loot's)
  if v_s.x is not null and vm_dist(p_x, p_z, v_s.x, v_s.z) > 70 then raise exception 'That foe is not near you'; end if;
  select * into v_w from vm_worlds where id = p_world;
  v_gen := coalesce((v_w.mob_gen ->> p_mob)::int, 0) + 1;
  v_dead := v_w.dead_mobs -> p_mob;
  if v_dead is not null and (jsonb_typeof(v_dead) = 'null' or (v_dead #>> '{}')::timestamptz > now()) then
    return jsonb_build_object('ok', true, 'dead', true, 'gen', v_gen);
  end if;
  update vm_engagements set last_at = now()
    where world_id = p_world and mob = p_mob and spawn_gen = v_gen and character_id = p_char;
  if found then return jsonb_build_object('ok', true, 'gen', v_gen, 'new', false); end if;
  -- a new engagement counts against the character's rate: 4 in any second
  if v_m.engage_at is null or now() - v_m.engage_at >= interval '1 second' then
    update vm_members set engage_at = now(), engage_n = 1 where world_id = p_world and character_id = p_char;
  elsif v_m.engage_n >= 4 then
    return jsonb_build_object('ok', false, 'limited', true, 'gen', v_gen);
  else
    update vm_members set engage_n = engage_n + 1 where world_id = p_world and character_id = p_char;
  end if;
  insert into vm_engagements (world_id, mob, spawn_gen, character_id) values (p_world, p_mob, v_gen, p_char)
    on conflict do nothing;
  -- earlier lives of this foe no longer matter
  delete from vm_engagements where world_id = p_world and mob = p_mob and spawn_gen < v_gen;
  return jsonb_build_object('ok', true, 'gen', v_gen, 'new', true);
end $$;

-- ------------------------------------------------------------------ MP-12: personal rewards, one death per foe
-- Stage B, second half (MP design §2.3 B and §5). A foe dies once per spawn (vm_mob_killed, reported by the
-- client that holds the zone's runner lease); then each player who fought it claims their own share once
-- (vm_mob_reward): personal XP split by party size, a personal loot roll, kill credit for quests. vm_loot is
-- NOT changed and stays the single-player and legacy path: a foe killed this way is already dead to it, so
-- nobody is paid twice. Additive only: three tables and a log, one data table, five functions. The limits
-- below are plausibility bounds on reward rate, not proof of attacks (design §2.0, §13.2).
create table if not exists vm_mob_hp (kind text primary key, hp int not null);
insert into vm_mob_hp (kind, hp) values
  ('wolf', 34), ('goblin', 30), ('redcap', 90), ('soldier', 30), ('mouse', 12), ('horse', 120), ('deer', 20), ('bandit', 55),
  ('deserter', 110), ('hound', 50), ('boar', 70), ('blackwolf', 80), ('kennel_hound', 85), ('kennelmaster', 420), ('warlord', 300),
  ('drowned', 120), ('croc', 160), ('witch', 140), ('black_guard', 170), ('keep_knight', 260), ('crypt_dead', 130), ('skeleton', 150),
  ('zombie', 210), ('ghost', 130), ('necromancer', 260), ('undead_knight', 380), ('standard_bearer', 900), ('grave_confessor', 1100)
  on conflict (kind) do nothing;

-- One row per death: which spawn generation died, where, and how many fought it (the divisor of the XP split).
create table if not exists vm_kills (
  world_id uuid not null references vm_worlds on delete cascade, mob text not null, spawn_gen int not null,
  kind text not null, zone text, x real, z real, killed_at timestamptz not null default now(),
  killer uuid references vm_characters on delete set null, n int not null,
  primary key (world_id, mob, spawn_gen)
);
-- What each character was paid for a death, kept so a retry or a reconnect gets the very same answer.
create table if not exists vm_rewards (
  world_id uuid not null, mob text not null, spawn_gen int not null,
  character_id uuid not null references vm_characters on delete cascade, result jsonb not null, paid_at timestamptz not null default now(),
  primary key (world_id, mob, spawn_gen, character_id)
);
-- Refusals worth looking at (a kill faster than anyone could manage, a claim for a foe nobody fought).
create table if not exists vm_kill_log (
  id bigserial primary key, world_id uuid, mob text, character_id uuid, why text not null, detail jsonb, at timestamptz not null default now()
);
create index if not exists vm_kill_log_at on vm_kill_log (at);
do $$ declare t text; begin
  foreach t in array array['vm_mob_hp','vm_kills','vm_rewards','vm_kill_log'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on %I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on %I from authenticated', t); end if;
  end loop;
end $$;

-- Experience shared by a party of n (design §5.2): each fighter earns the kind's XP divided by this. Config A data.
create or replace function vm_xp_split(p_n int) returns double precision
language sql immutable set search_path = public as $$
  select (array[1.0, 1.6, 2.1, 2.6])[least(greatest(coalesce(p_n, 1), 1), 4)]::double precision
$$;
-- The shared revive pool of a boss encounter by party size (design §4.7): data only here; the encounter and
-- the downed state that spend it are MP-13 and MP-14.
create or replace function vm_revive_pool(p_n int) returns int
language sql immutable set search_path = public as $$
  select (array[0, 2, 2, 3])[least(greatest(coalesce(p_n, 1), 1), 4)]
$$;

create or replace function vm_kill_refuse(p_world uuid, p_mob text, p_char uuid, p_why text, p_detail jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  insert into vm_kill_log (world_id, mob, character_id, why, detail) values (p_world, p_mob, p_char, p_why, p_detail);
  delete from vm_kill_log where at < now() - interval '1 day';
  return jsonb_build_object('ok', false, 'why', p_why);
end $$;

-- "My simulation just killed this foe." Only the member who holds the zone's runner lease may say so, the foe
-- must be alive in this spawn generation and have been engaged, and the kill must not be faster than the
-- people who engaged it could manage: foe health / (sum of their best damage per second) x 0.7. Their best
-- is generous on purpose (weapon damage at their level x 3 for crits, openings and talents, 2.5 swings a
-- second, plus 30 a second of spells), so an honest fight is never refused; it bounds a forged kill.
create or replace function vm_mob_killed(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_mob text, p_x real, p_z real) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_s vm_mob_spawns; v_m vm_members; v_w vm_worlds; v_dead jsonb; v_gen int; v_lease jsonb; v_hp int; v_dps double precision;
        v_first timestamptz; v_n int; v_need double precision; v_until timestamptz; v_zone text;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  select * into v_s from vm_mob_spawns where key = p_mob;
  if not found then raise exception 'Unknown foe'; end if;
  v_zone := coalesce(v_s.zone, v_m.zone);
  select * into v_w from vm_worlds where id = p_world for update;
  v_gen := coalesce((v_w.mob_gen ->> p_mob)::int, 0) + 1;
  v_lease := vm_lease_of(p_world, v_zone);
  if v_lease is null or (v_lease ->> 'ch')::uuid is distinct from p_char then
    return vm_kill_refuse(p_world, p_mob, p_char, 'lease');
  end if;
  if p_x is null or p_z is null or (v_s.x is not null and vm_dist(p_x, p_z, v_s.x, v_s.z) > 90) then
    return vm_kill_refuse(p_world, p_mob, p_char, 'far');
  end if;
  v_dead := v_w.dead_mobs -> p_mob;
  if v_dead is not null and (jsonb_typeof(v_dead) = 'null' or (v_dead #>> '{}')::timestamptz > now()) then
    -- already dead: a repeat of the report is harmless; a foe that fell to vm_loot is not ours to confirm
    if exists (select 1 from vm_kills where world_id = p_world and mob = p_mob and spawn_gen = v_gen - 1) then
      return jsonb_build_object('ok', true, 'dup', true, 'gen', v_gen - 1);
    end if;
    return jsonb_build_object('ok', false, 'why', 'dead');
  end if;
  select count(*), min(first_at) into v_n, v_first from vm_engagements where world_id = p_world and mob = p_mob and spawn_gen = v_gen;
  if v_n = 0 then return vm_kill_refuse(p_world, p_mob, p_char, 'unengaged'); end if;
  select hp into v_hp from vm_mob_hp where kind = v_s.kind;
  if coalesce(v_hp, 0) > 0 then
    select coalesce(sum(coalesce((select max(d.damage) from vm_items i join vm_item_defs d on d.id = i.def
                                   where i.character_id = e.character_id and i.equipped and d.kind = 'weapon'), 4)::double precision
                        * (1 + 0.03 * (vm_level_of(c.xp) - 1)) * 3.0 * 2.5 + 30), 0)
      into v_dps from vm_engagements e join vm_characters c on c.id = e.character_id
     where e.world_id = p_world and e.mob = p_mob and e.spawn_gen = v_gen;
    v_need := v_hp / greatest(v_dps, 1) * 0.7;
    if extract(epoch from now() - v_first) < v_need then
      return vm_kill_refuse(p_world, p_mob, p_char, 'too_fast',
        jsonb_build_object('gen', v_gen, 'n', v_n, 'need_s', round(v_need::numeric, 2), 'took_s', round(extract(epoch from now() - v_first)::numeric, 2)));
    end if;
  end if;
  v_until := case when v_s.respawns then now() + interval '150 seconds' else null end;
  -- the trigger on dead_mobs moves the spawn generation on
  update vm_worlds set dead_mobs = dead_mobs || jsonb_build_object(p_mob, v_until), updated_at = now() where id = p_world;
  insert into vm_kills (world_id, mob, spawn_gen, kind, zone, x, z, killer, n) values (p_world, p_mob, v_gen, v_s.kind, v_zone, p_x, p_z, p_char, v_n)
    on conflict do nothing;
  delete from vm_kills where world_id = p_world and mob = p_mob and spawn_gen < v_gen;
  delete from vm_rewards where world_id = p_world and mob = p_mob and spawn_gen < v_gen;
  return jsonb_build_object('ok', true, 'gen', v_gen, 'n', v_n);
end $$;

-- "Pay me for the foe that just died." Once per character per death; a retry gets the stored answer. Eligible:
-- engaged this foe in the generation that died, or standing within 30 m of where it fell (by the last
-- heartbeat) having engaged another of its pack in the 20 s before. Anyone else is refused. XP is the kind's
-- XP divided by vm_xp_split(n); each material drop rolls at chance x max(1/n, 0.4); no unique drops here;
-- kill credit is full for everyone.
create or replace function vm_mob_reward(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_mob text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_s vm_mob_spawns; v_m vm_members; v_w vm_worlds; v_gen int; v_k vm_kills; v_res jsonb; v_r record; v_drops jsonb := '[]'::jsonb;
        v_xp int; v_level int; v_got int; v_full int := 0; v_n int; v_chance double precision; v_ok boolean;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  select * into v_s from vm_mob_spawns where key = p_mob;
  if not found then raise exception 'Unknown foe'; end if;
  perform vm_lock_char(p_char);
  select * into v_w from vm_worlds where id = p_world;
  v_gen := coalesce((v_w.mob_gen ->> p_mob)::int, 0);
  select result into v_res from vm_rewards where world_id = p_world and mob = p_mob and spawn_gen = v_gen and character_id = p_char;
  if found then return v_res; end if;
  select * into v_k from vm_kills where world_id = p_world and mob = p_mob and spawn_gen = v_gen;
  if not found then return vm_kill_refuse(p_world, p_mob, p_char, 'not_killed'); end if;
  if v_k.killed_at < now() - interval '30 seconds' then return vm_kill_refuse(p_world, p_mob, p_char, 'late'); end if;
  v_ok := exists (select 1 from vm_engagements where world_id = p_world and mob = p_mob and spawn_gen = v_gen and character_id = p_char);
  if not v_ok then
    v_ok := v_m.x is not null and v_m.zone is not distinct from v_k.zone and v_m.pos_at > now() - interval '30 seconds'
            and vm_dist(v_m.x, v_m.z, v_k.x, v_k.z) <= 30
            and exists (select 1 from vm_engagements e join vm_mob_spawns s2 on s2.key = e.mob
                         where e.world_id = p_world and e.character_id = p_char and e.last_at >= v_k.killed_at - interval '20 seconds'
                           and s2.zone is not distinct from v_s.zone and (s2.x is null or v_s.x is null or vm_dist(s2.x, s2.z, v_s.x, v_s.z) <= 30));
  end if;
  if not v_ok then return vm_kill_refuse(p_world, p_mob, p_char, 'not_eligible'); end if;
  v_n := greatest(v_k.n, 1);
  for v_r in select l.item, l.n, l.chance, d.kind as ikind from vm_loot l join vm_item_defs d on d.id = l.item
              where l.kind = v_s.kind and not d.soulbound loop
    v_chance := v_r.chance * case when v_r.ikind = 'mat' then greatest(1.0 / v_n, 0.4) else 1 end;
    if random() < v_chance then
      v_got := vm_add_item(p_char, v_r.item, v_r.n);
      v_full := v_full + v_r.n - v_got;
      if v_got > 0 then v_drops := v_drops || jsonb_build_array(jsonb_build_object('item', v_r.item, 'n', v_got)); end if;
    end if;
  end loop;
  v_xp := coalesce((select xp from vm_mob_kinds where kind = v_s.kind), 0);
  if v_xp > 0 then v_xp := greatest(1, round(v_xp / vm_xp_split(v_n))::int); end if;
  update vm_characters set kills = kills + 1,
                           kill_counts = kill_counts || jsonb_build_object(v_s.kind, coalesce((kill_counts->>v_s.kind)::int, 0) + 1)
    where id = p_char;
  v_level := vm_add_xp(p_char, v_xp);
  v_res := jsonb_build_object('ok', true, 'items', vm_items_json(p_char), 'drops', v_drops, 'full', v_full, 'dup', false, 'xp_gained', v_xp, 'level', v_level,
                              'xp', (select xp from vm_characters where id = p_char), 'crowns', vm_count(p_char, 'coin_crown'), 'n', v_n, 'gen', v_gen);
  insert into vm_rewards (world_id, mob, spawn_gen, character_id, result) values (p_world, p_mob, v_gen, p_char, v_res) on conflict do nothing;
  return v_res;
end $$;

-- ------------------------------------------------------------------ MP-13: standing still in a boss fight no longer pays
-- Today (MP design §2.2 F7) the killing blow pays everyone who landed any blow this fight (a single one counts) and
-- everyone who stood in the arena in the last 60 s. With the strict rule (below) it pays a member only if they
-- were present for at least half of the fight AND contributed: server-priced damage of at least
-- max(3%, 35% of a fair share) of the boss's health. Opt-in per world, so nothing changes for a world nobody has
-- asked: the old rule stays the default and is exactly what runs today. vm_grants and the soulbound unique index are
-- unchanged, so a payment is still once per character and a unique is never doubled. (Mechanic actions and revives
-- also count as contribution in the design; they have no server record yet, so they arrive with MP-14 and the
-- encounter work, and are not evaluated here.)
alter table vm_worlds add column if not exists boss_elig text not null default 'legacy';

-- Seconds each member was seen in a boss's arena while its fight was on, from their saved positions.
create table if not exists vm_boss_presence (
  world_id uuid not null references vm_worlds on delete cascade, boss text not null, fight int not null,
  character_id uuid not null references vm_characters on delete cascade,
  secs double precision not null default 0, last_at timestamptz not null,
  primary key (world_id, boss, fight, character_id)
);
alter table vm_boss_presence enable row level security;
revoke all on vm_boss_presence from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on vm_boss_presence from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke all on vm_boss_presence from authenticated; end if;
end $$;

-- Every saved position inside a boss's reach, while that boss's fight is on (it has been hit and is not dead),
-- adds the time since the member's previous saved position, if that was within 10 s. Lives on vm_members so the
-- heartbeat itself is not touched.
create or replace function vm_members_presence() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_def vm_bosses; v_b jsonb; v_fight int;
begin
  if new.x is null or new.left_at is not null or new.pos_at is not distinct from old.pos_at then return new; end if;
  for v_def in select * from vm_bosses where zone = new.zone loop
    continue when vm_dist(new.x, new.z, v_def.x, v_def.z) > v_def.reach;
    select boss -> v_def.id into v_b from vm_worlds where id = new.world_id;
    continue when v_b is null or coalesce((v_b ->> 'dead')::boolean, false);
    v_fight := coalesce((v_b ->> 'fight')::int, 1);
    continue when not exists (select 1 from vm_boss_hits where world_id = new.world_id and boss = v_def.id and fight = v_fight);
    insert into vm_boss_presence (world_id, boss, fight, character_id, secs, last_at)
      values (new.world_id, v_def.id, v_fight, new.character_id, 0, new.pos_at)
      on conflict (world_id, boss, fight, character_id) do update
        set secs = vm_boss_presence.secs + case when new.pos_at > vm_boss_presence.last_at and new.pos_at - vm_boss_presence.last_at <= interval '10 seconds'
                                                 then extract(epoch from new.pos_at - vm_boss_presence.last_at) else 0 end,
            last_at = greatest(vm_boss_presence.last_at, new.pos_at);
  end loop;
  return new;
end $$;
drop trigger if exists vm_members_presence on vm_members;
create trigger vm_members_presence after update of pos_at on vm_members for each row execute function vm_members_presence();

-- Who a boss's killing blow pays under the strict rule: present for half the fight, and contributing.
-- The fight runs from its first blow to now. n is the party the pool was sized for (the roster), at least the
-- number of distinct fighters, at most 4. Internal.
create or replace function vm_boss_eligible(p_world uuid, p_boss text, p_fight int) returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare v_b jsonb; v_max double precision; v_n int; v_t double precision; v_first timestamptz;
begin
  select boss -> p_boss into v_b from vm_worlds where id = p_world;
  select min(at) into v_first from vm_boss_hits where world_id = p_world and boss = p_boss and fight = p_fight;
  if v_b is null or v_first is null then return; end if;
  v_max := greatest((v_b ->> 'max')::double precision, 1);
  v_t := greatest(extract(epoch from now() - v_first), 0);
  select least(4, greatest(1, coalesce(jsonb_array_length(v_b -> 'roster'), 0), count(distinct character_id)))
    into v_n from vm_boss_hits where world_id = p_world and boss = p_boss and fight = p_fight;
  return query
    select h.character_id from vm_boss_hits h
     where h.world_id = p_world and h.boss = p_boss and h.fight = p_fight
     group by h.character_id
    having sum(h.dmg) >= greatest(0.03, 0.35 / v_n) * v_max
       and coalesce((select p.secs + least(10, greatest(0, extract(epoch from now() - p.last_at)))
                       from vm_boss_presence p where p.world_id = p_world and p.boss = p_boss and p.fight = p_fight and p.character_id = h.character_id), 0)
           >= 0.5 * v_t;
end $$;

-- A client playing with veyrmarch.ff.mpB asks for the strict rule when it enters a shared world. One way: a world
-- that has it keeps it. Cheap and idempotent.
create or replace function vm_boss_rules(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  update vm_worlds set boss_elig = 'fight' where id = p_world and boss_elig <> 'fight';
  return jsonb_build_object('rule', 'fight');
end $$;

-- ------------------------------------------------------------------ MP-14: downed players can be rescued, fairly
-- MP design §6 (the rules are the §6.1 table, owner decision D12 pending: they are data here, not final).
-- Nothing here revives anyone on a client's word: the server holds who is downed, where, since when, and who is
-- channelling a revive on whom; a target stands up only when vm_revive_finish has succeeded (the token it returns
-- is stored, and vm_down_status gives it to the target, so a forged peer event does nothing: SEC-04). The old
-- peer 'revive' event is untouched on the realm side; a client playing with mpB ignores it. All additive.
alter table vm_members add column if not exists downed_at timestamptz;
alter table vm_members add column if not exists down_x real;
alter table vm_members add column if not exists down_z real;
alter table vm_members add column if not exists down_zone text;
alter table vm_members add column if not exists down_arena text;
alter table vm_members add column if not exists down_bleed real;
alter table vm_members add column if not exists down_revived_at timestamptz;
alter table vm_members add column if not exists down_revive jsonb;

-- One row per revive attempt: open until it is finished or cancelled. The cooldown is read from the finished ones.
create table if not exists vm_revives (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references vm_worlds on delete cascade,
  rescuer uuid not null references vm_characters on delete cascade,
  target uuid not null references vm_characters on delete cascade,
  down_at timestamptz not null, arena text, need_s real not null,
  started_at timestamptz not null default now(), finished_at timestamptz, cancelled_at timestamptz, why text, token uuid
);
create index if not exists vm_revives_target on vm_revives (world_id, target, started_at);
-- Charges of a boss fight's shared revive pool that have been spent (the pool is vm_revive_pool(party size)).
create table if not exists vm_revive_use (
  world_id uuid not null references vm_worlds on delete cascade, boss text not null, fight int not null, used int not null default 0,
  primary key (world_id, boss, fight)
);
do $$ declare t text; begin
  foreach t in array array['vm_revives','vm_revive_use'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on %I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on %I from authenticated', t); end if;
  end loop;
end $$;

-- The boss whose live fight this point is inside, if any (the arena rules apply there). Internal.
create or replace function vm_down_arena(p_world uuid, p_zone text, p_x double precision, p_z double precision) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_def vm_bosses; v_b jsonb;
begin
  for v_def in select * from vm_bosses where zone = p_zone loop
    continue when vm_dist(p_x, p_z, v_def.x, v_def.z) > v_def.reach;
    select boss -> v_def.id into v_b from vm_worlds where id = p_world;
    continue when v_b is null or coalesce((v_b ->> 'dead')::boolean, false);
    if exists (select 1 from vm_boss_hits where world_id = p_world and boss = v_def.id and fight = coalesce((v_b ->> 'fight')::int, 1)) then
      return v_def.id;
    end if;
  end loop;
  return null;
end $$;

-- Is this member downed right now: down recorded, not yet revived, not bled out, and not walked away from it
-- (a character that woke at a shrine is not downed any more). Internal.
create or replace function vm_is_downed(p_m vm_members) returns boolean
language sql stable set search_path = public as $$
  select p_m.downed_at is not null and p_m.left_at is null
     and (p_m.down_revived_at is null or p_m.down_revived_at < p_m.downed_at)
     and now() - p_m.downed_at < p_m.down_bleed * interval '1 second'
     and not (p_m.x is null or (p_m.pos_at > p_m.downed_at + interval '2 seconds' and vm_dist(p_m.x, p_m.z, p_m.down_x, p_m.down_z) > 4))
$$;

-- "I am down." Only in a world with someone else in it (alone, death works as it always has: the answer says so).
-- Bleed-out is 30 s in the open and 20 s in a boss fight's arena; a second down within 60 s halves it.
create or replace function vm_down(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_x real, p_z real) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_arena text; v_bleed double precision; v_dt double precision;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  if p_x is null or p_z is null or v_m.x is null then raise exception 'You are not where you say'; end if;
  v_dt := greatest(extract(epoch from now() - v_m.pos_at), 0);
  if vm_dist(p_x, p_z, v_m.x, v_m.z) > 9.5 * v_dt + 8 then raise exception 'You are not where you say'; end if;
  if vm_is_downed(v_m) then
    return jsonb_build_object('ok', true, 'already', true, 'bleed_left', round((v_m.down_bleed - extract(epoch from now() - v_m.downed_at))::numeric, 1));
  end if;
  if not exists (select 1 from vm_members o where o.world_id = p_world and o.character_id <> p_char and o.left_at is null
                    and o.last_seen > now() - interval '40 seconds') then
    return jsonb_build_object('ok', false, 'why', 'solo');
  end if;
  v_arena := vm_down_arena(p_world, v_m.zone, p_x, p_z);
  v_bleed := case when v_arena is null then 30 else 20 end;
  if v_m.downed_at is not null and now() - v_m.downed_at < interval '60 seconds' then v_bleed := v_bleed / 2; end if;
  update vm_members set downed_at = now(), down_x = p_x, down_z = p_z, down_zone = v_m.zone, down_arena = v_arena, down_bleed = v_bleed,
                        down_revived_at = null, down_revive = null
    where world_id = p_world and character_id = p_char;
  return jsonb_build_object('ok', true, 'bleed', v_bleed, 'arena', v_arena);
end $$;

-- "I am kneeling by this player to pull them up." Checks the rescuer is up and the target is down, both at
-- the saved places a revive allows (within 2 m of the fallen, plus 1 m for latency), the cooldown for that
-- target (60 s; 45 s in an arena) and, in an arena, a charge in the fight's revive pool. One rescuer at a time.
create or replace function vm_revive_start(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_target uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_r vm_members; v_t vm_members; v_need real; v_cd double precision; v_b jsonb; v_pool int; v_used int; v_fight int; v_id uuid;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_r := vm_member(p_world, p_char);
  if p_target = p_char then return jsonb_build_object('ok', false, 'why', 'self'); end if;
  select * into v_t from vm_members where world_id = p_world and character_id = p_target and left_at is null for update;
  if not found then raise exception 'Not in this world'; end if;
  if vm_is_downed(v_r) then return jsonb_build_object('ok', false, 'why', 'downed'); end if;
  if not vm_is_downed(v_t) then return jsonb_build_object('ok', false, 'why', 'not_downed'); end if;
  if v_r.x is null or v_r.zone is distinct from v_t.down_zone or v_r.last_seen < now() - interval '20 seconds'
     or vm_dist(v_r.x, v_r.z, v_t.down_x, v_t.down_z) > 3.0 then
    return jsonb_build_object('ok', false, 'why', 'far');
  end if;
  v_need := case when v_t.down_arena is null then 3.0 else 4.0 end;
  v_cd := case when v_t.down_arena is null then 60 else 45 end;
  if exists (select 1 from vm_revives where world_id = p_world and rescuer = p_char and target = p_target and finished_at is not null
               and finished_at > now() - v_cd * interval '1 second') then
    return jsonb_build_object('ok', false, 'why', 'cooldown');
  end if;
  if exists (select 1 from vm_revives where world_id = p_world and target = p_target and down_at = v_t.downed_at and rescuer <> p_char
               and finished_at is null and cancelled_at is null and started_at > now() - interval '8 seconds') then
    return jsonb_build_object('ok', false, 'why', 'busy');
  end if;
  if v_t.down_arena is not null then
    select boss -> v_t.down_arena into v_b from vm_worlds where id = p_world;
    v_fight := coalesce((v_b ->> 'fight')::int, 1);
    v_pool := vm_revive_pool(least(4, greatest(1, coalesce((v_b ->> 'n_locked')::int, jsonb_array_length(v_b -> 'roster'), 1))));
    select coalesce(used, 0) into v_used from vm_revive_use where world_id = p_world and boss = v_t.down_arena and fight = v_fight;
    if coalesce(v_used, 0) >= v_pool then return jsonb_build_object('ok', false, 'why', 'pool'); end if;
  end if;
  -- an attempt of this rescuer's that was left open is closed
  update vm_revives set cancelled_at = now(), why = 'restarted' where world_id = p_world and rescuer = p_char and finished_at is null and cancelled_at is null;
  insert into vm_revives (world_id, rescuer, target, down_at, arena, need_s) values (p_world, p_char, p_target, v_t.downed_at, v_t.down_arena, v_need) returning id into v_id;
  return jsonb_build_object('ok', true, 'need', v_need, 'attempt', v_id);
end $$;

-- "I knelt for the whole time." At least 3 s (4 s in an arena) after the start, with the attempt still open, both
-- still where a revive allows, the target still down. Stands the target up at 30% health (25% in an arena),
-- spends the pool charge, sets the cooldown and leaves the token the target will read.
create or replace function vm_revive_finish(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_target uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_r vm_members; v_t vm_members; v_a vm_revives; v_b jsonb; v_fight int; v_frac double precision; v_res jsonb; v_token uuid := gen_random_uuid();
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_r := vm_member(p_world, p_char);
  select * into v_a from vm_revives where world_id = p_world and rescuer = p_char and target = p_target and finished_at is null and cancelled_at is null
    order by started_at desc limit 1 for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'no_attempt'); end if;
  if now() - v_a.started_at < v_a.need_s * interval '1 second' then return jsonb_build_object('ok', false, 'why', 'too_soon'); end if;
  select * into v_t from vm_members where world_id = p_world and character_id = p_target and left_at is null for update;
  if not found or not vm_is_downed(v_t) or v_t.downed_at <> v_a.down_at then
    update vm_revives set cancelled_at = now(), why = 'gone' where id = v_a.id;
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  if vm_is_downed(v_r) or v_r.x is null or v_r.zone is distinct from v_t.down_zone or vm_dist(v_r.x, v_r.z, v_t.down_x, v_t.down_z) > 3.0 then
    update vm_revives set cancelled_at = now(), why = 'moved' where id = v_a.id;
    return jsonb_build_object('ok', false, 'why', 'moved');
  end if;
  if v_a.arena is not null then
    select boss -> v_a.arena into v_b from vm_worlds where id = p_world;
    v_fight := coalesce((v_b ->> 'fight')::int, 1);
    insert into vm_revive_use (world_id, boss, fight, used) values (p_world, v_a.arena, v_fight, 1)
      on conflict (world_id, boss, fight) do update set used = vm_revive_use.used + 1;
  end if;
  v_frac := case when v_a.arena is null then 0.30 else 0.25 end;
  v_res := jsonb_build_object('token', v_token, 'hp_frac', v_frac, 'iframe', case when v_a.arena is null then 2.0 else 1.5 end,
                              'shaken_s', case when v_a.arena is null then 10 else 15 end, 'by', p_char, 'arena', v_a.arena);
  update vm_revives set finished_at = now(), token = v_token where id = v_a.id;
  update vm_members set down_revived_at = now(), down_revive = v_res where world_id = p_world and character_id = p_target;
  update vm_characters set hp = greatest(1, round(max_hp * v_frac)), last_hp_at = clock_timestamp(), hp_heal_overflow = 0, updated_at = now() where id = p_target;
  return jsonb_build_object('ok', true) || v_res;
end $$;

-- "I was hit" / "I let go". The rescuer cancels their own attempt; the member holding the zone's runner lease may
-- cancel it for them (its simulation saw the rescuer take a blow). No charge is spent and the target stays down.
create or replace function vm_revive_cancel(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_target uuid, p_rescuer uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_who uuid := coalesce(p_rescuer, p_char); v_m vm_members; v_lease jsonb; v_n int;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  if v_who <> p_char then
    v_lease := vm_lease_of(p_world, v_m.zone);
    if v_lease is null or (v_lease ->> 'ch')::uuid is distinct from p_char then return jsonb_build_object('ok', false, 'why', 'lease'); end if;
  end if;
  update vm_revives set cancelled_at = now(), why = case when v_who = p_char then 'cancelled' else 'hit' end
    where world_id = p_world and rescuer = v_who and target = p_target and finished_at is null and cancelled_at is null;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'cancelled', v_n);
end $$;

-- What a downed player asks while they lie there: still down (and how long they have), or pulled up (the revive's
-- terms and token), or bled out. Cheap; only downed clients poll it.
create or replace function vm_down_status(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_left double precision;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  if v_m.downed_at is null then return jsonb_build_object('state', 'up'); end if;
  if v_m.down_revived_at is not null and v_m.down_revived_at >= v_m.downed_at then
    return jsonb_build_object('state', 'revived') || coalesce(v_m.down_revive, '{}'::jsonb);
  end if;
  v_left := v_m.down_bleed - extract(epoch from now() - v_m.downed_at);
  if v_left <= 0 then return jsonb_build_object('state', 'bled_out'); end if;
  return jsonb_build_object('state', 'down', 'bleed_left', round(v_left::numeric, 1),
    'rescuer', (select rescuer from vm_revives where world_id = p_world and target = p_char and down_at = v_m.downed_at
                   and finished_at is null and cancelled_at is null and started_at > now() - interval '8 seconds' order by started_at desc limit 1));
end $$;

-- World flags a player may set (doors, levers, puzzles): only those with a rule, and only once
-- the rule's foe is dead or its prerequisite flag is set. Boss flags fall with the boss; the
-- causeway opens with the Castellan's quest.
create or replace function vm_world_flag(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_flag text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_w vm_worlds; v_r vm_world_flag_rules;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  select * into v_w from vm_worlds where id = p_world for update;
  if p_flag = 'causeway' or exists (select 1 from vm_bosses where flag = p_flag or id = p_flag) then
    raise exception 'That is not yours to open';
  end if;
  select * into v_r from vm_world_flag_rules where flag = p_flag;
  if not found then raise exception 'Unknown flag'; end if;
  if v_r.needs_mob is not null and not (v_w.dead_mobs ? v_r.needs_mob) then
    raise exception 'It will not budge while its keeper still stands';
  end if;
  if v_r.needs_flag is not null and not coalesce((v_w.flags->>v_r.needs_flag)::boolean, false) then
    raise exception 'It does not answer yet';
  end if;
  update vm_worlds set flags = flags || jsonb_build_object(p_flag, true), updated_at = now() where id = p_world returning * into v_w;
  return v_w.flags;
end $$;

create or replace function vm_char_flag(p_player uuid, p_secret text, p_char uuid, p_flag text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c vm_characters;
begin
  v_c := vm_own_char(p_player, p_secret, p_char);
  perform vm_lock_char(p_char);
  if p_flag = 'ember' then
    if not exists (select 1 from vm_items i join vm_item_defs d on d.id = i.def where i.character_id = p_char and d.kind = 'weapon'
                   and (d.family in ('dagger', 'sword', 'axe', 'mace', 'spear', 'greatsword')
                        or d.id in ('wpn_stone_knife', 'wpn_copper_sword', 'wpn_iron_sword', 'wpn_cookie_blade', 'wpn_smacko'))) then
      raise exception 'Tanic wants to see an edge first';
    end if;
    update vm_characters set mana_max = 30 + 2 * (vm_level_of(xp) - 1) where id = p_char;
  elsif p_flag not in ('talked', 'voss', 'ended') then
    raise exception 'Unknown flag';
  end if;
  update vm_characters set flags = flags || jsonb_build_object(p_flag, true), updated_at = now() where id = p_char;
  return vm_char_json(p_char);
end $$;

-- Per character, per world: one-time caches (stand by them; contents once), shrines found
-- ('sh_' || shrine id; stand by them), and the legacy 'shrine' and 'entered' marks.
create or replace function vm_member_flag(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_flag text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_r record; v_drops jsonb := '[]'::jsonb; v_zone text; v_x real; v_z real; v_got int; v_full int := 0;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  select * into v_m from vm_members where world_id = p_world and character_id = p_char and left_at is null for update;
  if not found then raise exception 'Not in this world'; end if;
  perform vm_lock_char(p_char);
  if p_flag in ('shrine', 'entered') then
    null;
  else
    if p_flag like 'sh\_%' then
      select zone, x, z into v_zone, v_x, v_z from vm_shrines where id = substr(p_flag, 4);
    else
      select zone, x, z into v_zone, v_x, v_z from vm_cache_spots where cache = p_flag;
    end if;
    if not found then raise exception 'Unknown flag'; end if;
    if v_m.zone <> v_zone or v_m.x is null or vm_dist(v_m.x, v_m.z, v_x, v_z) > 6 + 8 then raise exception 'Too far away'; end if;
  end if;
  if not (v_m.flags ? p_flag) then
    -- a cache is opened once, so it stays shut until all of its healing items fit: nothing in it is lost
    if (select coalesce(sum(n), 0) from vm_caches where cache = p_flag and vm_is_heal(item)) > vm_room_for(p_char, 'cons_bandage') then
      raise exception 'You can carry only % healing items', vm_heal_cap();
    end if;
    for v_r in select item, n from vm_caches where cache = p_flag loop
      v_got := vm_add_item(p_char, v_r.item, v_r.n);
      v_full := v_full + v_r.n - v_got;
      if v_got > 0 then v_drops := v_drops || jsonb_build_array(jsonb_build_object('item', v_r.item, 'n', v_got)); end if;
    end loop;
    update vm_members set flags = flags || jsonb_build_object(p_flag, true) where world_id = p_world and character_id = p_char;
  end if;
  return jsonb_build_object('items', vm_items_json(p_char), 'drops', v_drops, 'full', v_full,
                            'flags', (select flags from vm_members where world_id = p_world and character_id = p_char));
end $$;

-- Every boss has one health pool per world. The server checks the hitter stands in the arena,
-- computes the damage from their equipped weapon and level, throttles swings, and on the killing
-- blow marks the world, then pays every character who fought this fight (or stood in the arena)
-- exactly once: the rewards, the experience, the crowns and the boss's character flag.
create or replace function vm_boss_hit(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_heavy boolean, p_fire boolean,
                                       p_behind boolean, p_perched boolean, p_dizzy boolean, p_boss text default 'cookie') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_def vm_bosses; v_w vm_worlds; v_b jsonb; v_hp int; v_max int; v_fight int; v_d vm_item_defs; v_dmg double precision; v_last timestamptz;
        v_rec record; v_it jsonb; v_granted boolean := false; v_m vm_members; v_dead boolean := false; v_c vm_characters; v_power double precision;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  select * into v_def from vm_bosses where id = coalesce(p_boss, 'cookie');
  if not found then raise exception 'Unknown foe'; end if;
  select * into v_w from vm_worlds where id = p_world for update;
  v_m := vm_member(p_world, p_char);
  -- the hitter must be in the arena, by its last save (every few seconds while playing)
  if v_m.zone <> v_def.zone or v_m.last_seen < now() - interval '20 seconds' or v_m.x is null
     or vm_dist(v_m.x, v_m.z, v_def.x, v_def.z) > v_def.reach then
    raise exception '% is not within reach', v_def.name;
  end if;
  select * into v_c from vm_characters where id = p_char;
  v_b := coalesce(v_w.boss -> v_def.id, jsonb_build_object('hp', v_def.hp, 'max', v_def.hp, 'dead', false, 'fight', 1));
  v_hp := (v_b->>'hp')::int;
  v_max := (v_b->>'max')::int;
  v_fight := coalesce((v_b->>'fight')::int, 1);
  if p_fire then
    if v_c.mana_max <= 0 then raise exception 'You do not know Ember'; end if;
    if exists (select 1 from vm_boss_hits where character_id = p_char and world_id = p_world and boss = v_def.id and fire and at > now() - interval '900 milliseconds') then
      return jsonb_build_object('boss', v_def.id, 'hp', v_hp, 'max', v_max, 'dead', coalesce((v_b->>'dead')::boolean, false), 'dealt', 0, 'throttled', true);
    end if;
  end if;
  if coalesce((v_b->>'dead')::boolean, false) then
    return jsonb_build_object('boss', v_def.id, 'hp', 0, 'max', v_max, 'dead', true, 'dealt', 0, 'granted',
                              exists (select 1 from vm_grants where world_id = p_world and boss = v_def.id and character_id = p_char));
  end if;
  select max(at) into v_last from vm_boss_hits where character_id = p_char and world_id = p_world and boss = v_def.id;
  if v_last is not null and v_last > now() - interval '250 milliseconds' then
    return jsonb_build_object('boss', v_def.id, 'hp', v_hp, 'max', v_max, 'dead', false, 'dealt', 0, 'throttled', true);
  end if;
  v_power := 1 + 0.03 * (vm_level_of(v_c.xp) - 1);
  if p_fire then
    v_dmg := 21 * v_power;
  else
    select d.* into v_d from vm_items i join vm_item_defs d on d.id = i.def where i.character_id = p_char and i.equipped and d.slot = 'main' limit 1;
    if not found then select * into v_d from vm_item_defs where id = 'wpn_fists'; end if;
    v_dmg := coalesce(v_d.damage, 4) * v_power * (case when p_heavy then 1.6 else 1 end) * (0.92 + random() * 0.16)
             * (1 + coalesce((select m.dmg from vm_items i join vm_mods m on m.id = i.mod join vm_item_defs d on d.id = i.def
                               where i.character_id = p_char and i.equipped and d.slot = 'main' limit 1), 0));
    if p_heavy and p_behind and not p_perched then v_dmg := v_dmg * 1.3; end if;
    if p_perched then v_dmg := v_dmg * 0.5; end if;
  end if;
  if p_dizzy then v_dmg := v_dmg * 1.3; end if;
  -- the Black Knight's Oath: all five pieces worn
  if (select count(distinct i.def) from vm_items i where i.character_id = p_char and i.equipped
        and i.def in ('arm_bk_head', 'arm_bk_chest', 'arm_bk_hands', 'arm_bk_legs', 'arm_bk_feet')) = 5 then
    v_dmg := v_dmg * 1.15;
  end if;
  v_dmg := greatest(1, round(v_dmg));
  v_hp := greatest(0, v_hp - v_dmg::int);
  insert into vm_boss_hits (world_id, boss, character_id, fight, dmg, fire) values (p_world, v_def.id, p_char, v_fight, v_dmg::int, coalesce(p_fire, false));
  v_b := v_b || jsonb_build_object('hp', v_hp);
  if v_hp <= 0 then
    v_dead := true;
    v_b := v_b || jsonb_build_object('dead', true, 'hp', 0);
    update vm_worlds set boss = boss || jsonb_build_object(v_def.id, v_b), flags = flags || jsonb_build_object(v_def.flag, true), updated_at = now()
      where id = p_world;
    -- MP-13: a world that asked for the strict rule pays only the members who were present and contributed
    for v_rec in
      select character_id from (
        select distinct h.character_id from vm_boss_hits h where h.world_id = p_world and h.boss = v_def.id and h.fight = v_fight
        union
        select m.character_id from vm_members m
          where m.world_id = p_world and m.left_at is null and m.zone = v_def.zone and m.x is not null
            and m.last_seen > now() - interval '60 seconds' and vm_dist(m.x, m.z, v_def.x, v_def.z) <= v_def.reach
      ) f
      where v_w.boss_elig <> 'fight' or f.character_id in (select vm_boss_eligible(p_world, v_def.id, v_fight))
      order by character_id
    loop
      insert into vm_grants (world_id, boss, character_id) values (p_world, v_def.id, v_rec.character_id) on conflict do nothing;
      if found then
        for v_it in select * from jsonb_array_elements(v_def.rewards) loop
          perform vm_add_item(v_rec.character_id, v_it->>0, coalesce((v_it->>1)::int, 1));
        end loop;
        perform vm_add_xp(v_rec.character_id, v_def.xp);
        perform vm_add_item(v_rec.character_id, 'coin_crown', v_def.crowns);
        update vm_characters set flags = flags || jsonb_build_object(v_def.id, true), updated_at = now() where id = v_rec.character_id;
      end if;
    end loop;
    v_granted := exists (select 1 from vm_grants where world_id = p_world and boss = v_def.id and character_id = p_char);
  else
    update vm_worlds set boss = boss || jsonb_build_object(v_def.id, v_b), updated_at = now() where id = p_world;
  end if;
  return jsonb_build_object('boss', v_def.id, 'hp', v_hp, 'max', v_max, 'dead', v_dead, 'dealt', v_dmg::int, 'granted', v_granted)
         || case when v_dead then jsonb_build_object('character', vm_char_json(p_char)) else '{}'::jsonb end;
end $$;

-- The fight resets (a new fight number, full health) when everyone has fallen or left. Health
-- grows with the fighters standing in the arena: each one past the first adds `scale` of the base.
create or replace function vm_boss_reset(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_boss text default 'cookie') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_def vm_bosses; v_w vm_worlds; v_b jsonb; v_n int; v_max int; v_roster jsonb;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  select * into v_def from vm_bosses where id = coalesce(p_boss, 'cookie');
  if not found then raise exception 'Unknown foe'; end if;
  select * into v_w from vm_worlds where id = p_world for update;
  perform vm_member(p_world, p_char);
  v_b := coalesce(v_w.boss -> v_def.id, jsonb_build_object('hp', v_def.hp, 'max', v_def.hp, 'dead', false, 'fight', 0));
  if coalesce((v_b->>'dead')::boolean, false) then return v_w.boss; end if;
  -- a fight that is still being fought is not reset (a client with stale state may ask)
  if exists (select 1 from vm_boss_hits where world_id = p_world and boss = v_def.id and at > now() - interval '15 seconds') then return v_w.boss; end if;
  -- the roster is the members counted for the pool, kept on the boss so a flaky pool size can be diagnosed (#59)
  select count(*)::int,
         coalesce(jsonb_agg(jsonb_build_object('character', m.character_id, 'zone', m.zone, 'x', m.x, 'z', m.z, 'last_seen', m.last_seen)
                            order by m.character_id), '[]'::jsonb)
    into v_n, v_roster from vm_members m
    where m.world_id = p_world and m.left_at is null and m.zone = v_def.zone and m.x is not null
      and m.last_seen > now() - interval '20 seconds' and vm_dist(m.x, m.z, v_def.x, v_def.z) <= v_def.reach;
  v_n := least(4, greatest(1, v_n));
  v_max := round((v_def.hp * (1 + v_def.scale * (v_n - 1)))::numeric)::int;
  v_b := (v_b - 'stagger_at' - 'parry_at') || jsonb_build_object('hp', v_max, 'max', v_max, 'dead', false, 'fight', coalesce((v_b->>'fight')::int, 0) + 1, 'roster', v_roster);
  -- MP-30: a world that asked for the strict rule (veyrmarch.ff.mpB) runs the encounter system: the party is the
  -- members who have joined from inside the arena in the last 10 s (at least the one who asked), the size is locked
  -- in the boss JSON and the party table (Config A, data) sizes the health. Everyone else keeps the rule above.
  if v_w.boss_elig = 'fight' then
    select count(*)::int into v_n from vm_encounter_members e join vm_members m on m.world_id = e.world_id and m.character_id = e.character_id
      where e.world_id = p_world and e.boss = v_def.id and e.last_at > now() - interval '10 seconds' and vm_enc_here(m, v_def);
    v_n := least(4, greatest(1, v_n));
    v_max := round((v_def.hp * (vm_party(v_def.id, v_n) ->> 'hp')::numeric))::int;
    v_b := v_b || jsonb_build_object('hp', v_max, 'max', v_max, 'n_locked', v_n, 'dmg', (vm_party(v_def.id, v_n) ->> 'dmg')::numeric, 'lock_at', extract(epoch from now()), 'low_since', null, 'downscaled', false);
    update vm_encounter_members e set counted_fight = (v_b->>'fight')::int
      from vm_members m where e.world_id = p_world and e.boss = v_def.id and e.last_at > now() - interval '10 seconds'
       and m.world_id = e.world_id and m.character_id = e.character_id and vm_enc_here(m, v_def);
  end if;
  update vm_worlds set boss = boss || jsonb_build_object(v_def.id, v_b), updated_at = now() where id = p_world returning * into v_w;
  return v_w.boss;
end $$;

-- ------------------------------------------------------------------ MP-30: boss fights scale with the party
-- MP design §4.2. One encounter per boss: the party joins from inside the arena, the size is locked in the boss
-- JSON (`n_locked`, so a reload or a new runner keeps it), a member who walks in during the first 20 s raises it
-- by one (health scales proportionally, the fraction left is kept), and after that it is frozen. A member who leaves
-- or drops does not lower it; if fewer than n_locked - 1 stay for 30 s it comes down once, by one step.
-- Only worlds that asked for the strict rule (vm_boss_rules, veyrmarch.ff.mpB) use it. All additive.
alter table vm_bosses add column if not exists party jsonb;
create table if not exists vm_encounter_members (
  world_id uuid not null references vm_worlds on delete cascade, boss text not null,
  character_id uuid not null references vm_characters on delete cascade,
  joined_at timestamptz not null default now(), last_at timestamptz not null default now(), counted_fight int,
  primary key (world_id, boss, character_id)
);
do $$ declare t text; begin
  foreach t in array array['vm_encounter_members'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on %I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on %I from authenticated', t); end if;
  end loop;
end $$;

-- The party table for a boss at size n (design §4.2, Config A as data): boss.party if set, else vm_config 'party', else this.
create or replace function vm_party(p_boss text, p_n int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_n int := least(4, greatest(1, coalesce(p_n, 1))); v_c jsonb; v_d jsonb := '{"hp":[1.0,2.0,3.1,4.3],"dmg":[1.0,1.10,1.20,1.30],"poise":[1.0,1.6,2.2,2.8],"adds":[0,1,2,3],"revives":[0,2,2,3]}';
begin
  select party into v_c from vm_bosses where id = p_boss;
  v_c := coalesce(v_c, vm_cfg('party'), v_d);
  return jsonb_build_object('n', v_n,
    'hp', coalesce(v_c -> 'hp' ->> (v_n - 1), v_d -> 'hp' ->> (v_n - 1))::numeric,
    'dmg', coalesce(v_c -> 'dmg' ->> (v_n - 1), v_d -> 'dmg' ->> (v_n - 1))::numeric,
    'poise', coalesce(v_c -> 'poise' ->> (v_n - 1), v_d -> 'poise' ->> (v_n - 1))::numeric,
    'adds', coalesce(v_c -> 'adds' ->> (v_n - 1), v_d -> 'adds' ->> (v_n - 1))::int,
    'revives', coalesce(v_c -> 'revives' ->> (v_n - 1), v_d -> 'revives' ->> (v_n - 1))::int);
end $$;

-- Is this member, by their saved place, connected and inside the boss's arena? Internal.
create or replace function vm_enc_here(p_m vm_members, p_def vm_bosses) returns boolean
language sql stable set search_path = public as $$
  select p_m.left_at is null and p_m.zone = p_def.zone and p_m.x is not null and p_m.last_seen > now() - interval '10 seconds'
     and vm_dist(p_m.x, p_m.z, p_def.x, p_def.z) <= p_def.reach
$$;

-- "I am inside this boss's arena." Called by each client as it crosses in (and every few seconds while it stays).
-- The place is the one claimed, bounded by the saved place as for vm_down. Inside the 20 s grace a new participant
-- raises n_locked by one; after it the size is frozen. Answers the encounter so the client can follow the health.
create or replace function vm_encounter_join(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_boss text, p_x real, p_z real) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_def vm_bosses; v_w vm_worlds; v_b jsonb; v_dt double precision; v_age double precision; v_n int; v_fight int;
        v_cf int; v_counted boolean := false; v_max int; v_hp int; v_act int; v_low double precision; v_new int; v_chg boolean := false;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  select * into v_def from vm_bosses where id = coalesce(p_boss, 'cookie');
  if not found then raise exception 'Unknown foe'; end if;
  if p_x is null or p_z is null or v_m.x is null then raise exception 'You are not where you say'; end if;
  v_dt := greatest(extract(epoch from now() - v_m.pos_at), 0);
  if vm_dist(p_x, p_z, v_m.x, v_m.z) > 9.5 * v_dt + 8 then raise exception 'You are not where you say'; end if;
  select * into v_w from vm_worlds where id = p_world for update;
  v_b := v_w.boss -> v_def.id;
  if v_w.boss_elig <> 'fight' then return jsonb_build_object('ok', false, 'why', 'rules'); end if;
  if coalesce((v_b ->> 'dead')::boolean, false) then return jsonb_build_object('ok', false, 'why', 'dead'); end if;
  if v_m.zone <> v_def.zone or vm_dist(p_x, p_z, v_def.x, v_def.z) > v_def.reach then return jsonb_build_object('ok', false, 'why', 'away'); end if;
  insert into vm_encounter_members (world_id, boss, character_id) values (p_world, v_def.id, p_char)
    on conflict (world_id, boss, character_id) do update set last_at = now();
  if v_b is null or v_b -> 'n_locked' is null then return jsonb_build_object('ok', true, 'locked', false); end if;
  v_fight := coalesce((v_b ->> 'fight')::int, 0);
  v_n := (v_b ->> 'n_locked')::int;
  v_max := (v_b ->> 'max')::int;
  v_hp := (v_b ->> 'hp')::int;
  v_age := extract(epoch from now()) - coalesce((v_b ->> 'lock_at')::double precision, 0);
  select counted_fight into v_cf from vm_encounter_members where world_id = p_world and boss = v_def.id and character_id = p_char;
  if v_cf is distinct from v_fight then
    if v_age <= 20 and v_n < 4 then
      v_new := v_n + 1;
      v_counted := true;
      v_chg := true;
    end if;
    if v_age <= 20 then update vm_encounter_members set counted_fight = v_fight where world_id = p_world and boss = v_def.id and character_id = p_char; end if;
  end if;
  if not v_chg and v_age > 20 and v_n > 1 and not coalesce((v_b ->> 'downscaled')::boolean, false) then
    select count(*)::int into v_act from vm_encounter_members e join vm_members m on m.world_id = e.world_id and m.character_id = e.character_id
      where e.world_id = p_world and e.boss = v_def.id and e.counted_fight = v_fight and e.last_at > now() - interval '10 seconds' and vm_enc_here(m, v_def);
    if v_act < v_n - 1 then
      v_low := (v_b ->> 'low_since')::double precision;
      if v_low is null then v_b := v_b || jsonb_build_object('low_since', extract(epoch from now())); v_chg := true;
      elsif extract(epoch from now()) - v_low >= 30 then v_new := v_n - 1; v_b := v_b || jsonb_build_object('downscaled', true, 'low_since', null); v_chg := true; end if;
    elsif v_b ->> 'low_since' is not null then
      v_b := v_b || jsonb_build_object('low_since', null); v_chg := true;
    end if;
  end if;
  if v_new is not null and v_new <> v_n then
    v_max := round(v_def.hp * (vm_party(v_def.id, v_new) ->> 'hp')::numeric)::int;
    v_hp := greatest(1, round(v_hp::numeric * v_max / greatest((v_b ->> 'max')::int, 1))::int);
    v_b := v_b || jsonb_build_object('n_locked', v_new, 'max', v_max, 'hp', v_hp, 'dmg', (vm_party(v_def.id, v_new) ->> 'dmg')::numeric);
    v_n := v_new;
  end if;
  if v_chg then update vm_worlds set boss = boss || jsonb_build_object(v_def.id, v_b), updated_at = now() where id = p_world; end if;
  return jsonb_build_object('ok', true, 'locked', true, 'n_locked', v_n, 'max', v_max, 'hp', v_hp, 'fight', v_fight, 'counted', v_counted,
                            'frozen', v_age > 20, 'boss', v_b);
end $$;

-- ------------------------------------------------------------------ MP-32: four players cannot stun-lock a boss
-- MP design §4.5 and §2.3 B. The zone's runner, which holds the lease, asks before it staggers a boss on a parry: the
-- realm answers granted or denied and the runner staggers only on a granted one. Denied: the caller is not the
-- lease holder, the boss is not in a live fight, the parrying player is not in the arena (saved place, seen lately),
-- the blow they parried was sent more than 1.5 s ago (the runner reports its age), another call came within 0.3 s, or
-- the boss was staggered by a parry less than 8 s ago, whoever parried and whatever the party size. State lives in the
-- boss JSON (`stagger_at`, `parry_at`), so a reload or a new runner keeps it; a new fight clears it. No new table.
create or replace function vm_parry(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_boss text, p_by uuid, p_age int default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_def vm_bosses; v_w vm_worlds; v_b jsonb; v_lease jsonb; v_by vm_members; v_now double precision := extract(epoch from now()); v_last double precision;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  select * into v_def from vm_bosses where id = coalesce(p_boss, 'cookie');
  if not found then raise exception 'Unknown foe'; end if;
  select * into v_w from vm_worlds where id = p_world for update;
  v_lease := vm_lease_of(p_world, v_def.zone);
  if v_lease is null or (v_lease ->> 'ch')::uuid is distinct from p_char then
    return jsonb_build_object('ok', true, 'granted', false, 'why', 'lease');
  end if;
  v_b := v_w.boss -> v_def.id;
  if v_b is null or coalesce((v_b ->> 'dead')::boolean, false) or coalesce((v_b ->> 'hp')::numeric, 0) <= 0 then
    return jsonb_build_object('ok', true, 'granted', false, 'why', 'dead');
  end if;
  select * into v_by from vm_members where world_id = p_world and character_id = p_by and left_at is null;
  if not found or not vm_enc_here(v_by, v_def) then return jsonb_build_object('ok', true, 'granted', false, 'why', 'away'); end if;
  if p_age is null or p_age < 0 or p_age > 1500 then return jsonb_build_object('ok', true, 'granted', false, 'why', 'window'); end if;
  v_last := coalesce((v_b ->> 'parry_at')::double precision, 0);
  if v_now - v_last < 0.3 then return jsonb_build_object('ok', true, 'granted', false, 'why', 'rate'); end if;
  v_last := coalesce((v_b ->> 'stagger_at')::double precision, 0);
  if v_now - v_last < 8 then
    update vm_worlds set boss = boss || jsonb_build_object(v_def.id, v_b || jsonb_build_object('parry_at', v_now)) where id = p_world;
    return jsonb_build_object('ok', true, 'granted', false, 'why', 'immune', 'immune_s', round((8 - (v_now - v_last))::numeric, 1));
  end if;
  update vm_worlds set boss = boss || jsonb_build_object(v_def.id, v_b || jsonb_build_object('parry_at', v_now, 'stagger_at', v_now)) where id = p_world;
  return jsonb_build_object('ok', true, 'granted', true, 'immune_s', 8);
end $$;

create or replace function vm_died(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  -- you wake somewhere else: the next heartbeat must be at a wake point (see vm_heartbeat).
  -- Member before character (lock order).
  update vm_members set x = null, z = null where world_id = p_world and character_id = p_char and left_at is null;
  perform vm_lock_char(p_char);
  update vm_characters set deaths = deaths + 1, hp = max_hp, last_hp_at = clock_timestamp(),
    hp_heal_overflow = 0, updated_at = now() where id = p_char;
  return vm_char_json(p_char);
end $$;

-- Shops sell their stock for crowns at the counter (you stand within 6 m, plus the age of your
-- last saved position). Nothing is handed over unless every crown is there.
-- The enchanter sets one modifier on a piece you carry, for its price in materials, replacing any
-- it had. You stand at an enchanter's lectern; uniques take none.
create or replace function vm_enchant(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_uid text, p_mod text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_i vm_items; v_d vm_item_defs; v_mod vm_mods; v_c record;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  if v_m.x is null or not exists (select 1 from vm_stations s where s.kind = 'enchanter' and s.zone = v_m.zone
                                  and vm_dist(v_m.x, v_m.z, s.x, s.z) <= s.r + 8) then
    raise exception 'station';
  end if;
  select * into v_mod from vm_mods where id = p_mod;
  if not found then raise exception 'Unknown modifier'; end if;
  perform vm_lock_char(p_char);
  select * into v_i from vm_items where character_id = p_char and uid = p_uid;
  if not found then raise exception 'You do not have that'; end if;
  select * into v_d from vm_item_defs where id = v_i.def;
  if v_i.soulbound or v_d.soulbound or v_d.kind <> v_mod.on_kind or v_d.stack <> 1 or v_d.moveset like '%pick%' then
    raise exception 'That will not take it';
  end if;
  if v_i.mod = p_mod then raise exception 'It already has that'; end if;
  for v_c in select item, n from vm_mod_costs where mod = p_mod loop
    if vm_count(p_char, v_c.item) < v_c.n then raise exception 'materials'; end if;
  end loop;
  for v_c in select item, n from vm_mod_costs where mod = p_mod loop
    if not vm_take_item(p_char, v_c.item, v_c.n) then raise exception 'materials'; end if;
  end loop;
  update vm_items set mod = p_mod where character_id = p_char and uid = p_uid;
  return jsonb_build_object('items', vm_items_json(p_char), 'uid', p_uid, 'mod', p_mod);
end $$;

create or replace function vm_buy(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_shop text, p_item text, p_n int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_s vm_shops; v_price int; v_d vm_item_defs; v_cost int;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  select * into v_s from vm_shops where id = p_shop;
  if not found then raise exception 'No such shop'; end if;
  if v_m.zone <> v_s.zone or v_m.x is null or vm_dist(v_m.x, v_m.z, v_s.x, v_s.z) > 6 + 8 then raise exception 'Stand at the counter'; end if;
  select price into v_price from vm_shop_stock where shop = p_shop and item = p_item;
  select * into v_d from vm_item_defs where id = p_item;
  if v_price is null or v_price <= 0 or v_d.id is null or v_d.soulbound or v_d.kind = 'coin' then raise exception 'Not for sale here'; end if;
  if p_n is null or p_n < 1 or p_n > 20 then raise exception 'Buy between 1 and 20'; end if;
  v_cost := v_price * p_n;
  perform vm_lock_char(p_char);
  perform vm_need_room(p_char, p_item, p_n);
  if vm_count(p_char, 'coin_crown') < v_cost then raise exception 'You cannot afford that'; end if;
  perform vm_take_item(p_char, 'coin_crown', v_cost);
  perform vm_add_item(p_char, p_item, p_n);
  return jsonb_build_object('items', vm_items_json(p_char), 'crowns', vm_count(p_char, 'coin_crown'), 'item', p_item, 'n', p_n, 'cost', v_cost);
end $$;

-- A shop that buys pays 30% of an item's value (rounded down) for anything that is not
-- soulbound, a key or coin, and worth at least a crown that way. It takes from the exact stack you hand over.
create or replace function vm_sell(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_shop text, p_uid text, p_n int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_s vm_shops; v_i vm_items; v_d vm_item_defs; v_each int;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  select * into v_s from vm_shops where id = p_shop;
  if not found then raise exception 'No such shop'; end if;
  if not v_s.buys then raise exception 'They do not buy here'; end if;
  if v_m.zone <> v_s.zone or v_m.x is null or vm_dist(v_m.x, v_m.z, v_s.x, v_s.z) > 6 + 8 then raise exception 'Stand at the counter'; end if;
  perform vm_lock_char(p_char);
  select * into v_i from vm_items where character_id = p_char and uid = p_uid;
  if not found then raise exception 'You do not have that'; end if;
  select * into v_d from vm_item_defs where id = v_i.def;
  if v_i.soulbound or v_d.soulbound or v_d.kind in ('key', 'coin') then raise exception 'They will not buy that'; end if;
  if p_n is null or p_n < 1 or p_n > v_i.count then raise exception 'You do not have that many'; end if;
  v_each := floor(v_d.value * coalesce((vm_cfg('sell_rate') #>> '{}')::numeric, 0.3))::int;
  if v_each < 1 then raise exception 'Not worth a crown'; end if;
  perform vm_take_item(p_char, v_i.def, p_n, p_uid);
  perform vm_add_item(p_char, 'coin_crown', v_each * p_n);
  return jsonb_build_object('items', vm_items_json(p_char), 'crowns', vm_count(p_char, 'coin_crown'), 'item', v_i.def, 'n', p_n, 'paid', v_each * p_n);
end $$;

-- ------------------------------------------------------------------ shared party missions (GP-quests)
-- A quest whose def has "shared": true is a party mission: taking it gives it to every party member
-- who may have it, a step one member passes is passed for every member on that step, and each is
-- paid once from their own record. The party is the world's members seen in the last 40 seconds.
-- Records stay on each character, so saves and personal quests are untouched.
create or replace function vm_quest_mates(p_world uuid, p_char uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.character_id from vm_members m
  where m.world_id = p_world and m.left_at is null and m.character_id <> p_char
    and m.last_seen > now() - interval '40 seconds'
  order by m.character_id
$$;

-- May this character be given the quest: not already held or done, what it requires is done, level reached.
create or replace function vm_quest_can(p_char uuid, p_def jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select not (c.quests ? (p_def->>'id'))
       and not exists (select 1 from jsonb_array_elements_text(coalesce(p_def->'requires', '[]'::jsonb)) r
                       where not coalesce((c.quests->r->>'done')::boolean, false))
       and vm_level_of(c.xp) >= coalesce((p_def->>'level')::int, 1)
    from vm_characters c where c.id = p_char), false)
$$;

create or replace function vm_quest_pay(p_char uuid, p_def jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare v_it jsonb; v_gain int := greatest(0, coalesce((p_def->'rewards'->>'xp')::int, 0));
begin
  perform vm_add_xp(p_char, v_gain);
  perform vm_add_item(p_char, 'coin_crown', coalesce((p_def->'rewards'->>'crowns')::int, 0));
  for v_it in select * from jsonb_array_elements(coalesce(p_def->'rewards'->'items', '[]'::jsonb)) loop
    perform vm_add_item(p_char, v_it->>0, coalesce((v_it->>1)::int, 1));
  end loop;
  return v_gain;
end $$;

-- Quests are data (vm_quests, from data/quests.ts). 'start' takes one up; 'step' passes the
-- current step once its condition holds (checked here, not on the client), and the last step
-- pays the reward exactly once. A step also passes when a LATER flag, boss, cflag or level step
-- already holds, so a veteran is not sent back for what they have done.
create or replace function vm_quest(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_quest text, p_op text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_def jsonb; v_steps jsonb; v_c vm_characters; v_st jsonb; v_s int; v_step jsonb; v_skip boolean := false; v_warn boolean := false; v_req text; v_i int;
        v_it jsonb; v_gain int := 0; v_left int; v_id text; v_flag text;
        v_shared boolean; v_o uuid; v_ost jsonb; v_party int := 0;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  select def into v_def from vm_quests where id = p_quest;
  if v_def is null then raise exception 'Unknown quest'; end if;
  v_steps := coalesce(v_def->'steps', '[]'::jsonb);
  v_shared := coalesce((v_def->>'shared')::boolean, false);
  -- world, member, character: the start flag and flag/boss steps read and write the world
  perform 1 from vm_worlds where id = p_world for update;
  perform vm_member(p_world, p_char);
  perform vm_lock_char(p_char);
  select * into v_c from vm_characters where id = p_char;
  v_st := v_c.quests -> p_quest;
  -- a step a party member has just passed for this character: a request already on its way was
  -- meant for the step before, and must not pass the new one unseen
  if p_op = 'step' and v_shared and coalesce((v_st->>'at')::bigint, 0) > (extract(epoch from clock_timestamp()) * 1000)::bigint - 3000 then
    raise exception 'Not yet';
  end if;
  if p_op = 'start' then
    if v_st is not null then raise exception 'You already have that quest'; end if;
    for v_req in select jsonb_array_elements_text(coalesce(v_def->'requires', '[]'::jsonb)) loop
      if not coalesce((v_c.quests->v_req->>'done')::boolean, false) then raise exception 'Not yet: another quest comes first'; end if;
    end loop;
    -- the main road only advises a level; side work still asks for it
    if vm_level_of(v_c.xp) < coalesce((v_def->>'level')::int, 1) and coalesce((v_def->>'main')::boolean, false) then
      v_warn := true;
    elsif vm_level_of(v_c.xp) < coalesce((v_def->>'level')::int, 1) then
      raise exception 'You need to be level % for that', coalesce((v_def->>'level')::int, 1);
    end if;
    v_st := jsonb_build_object('s', 0, 'b', vm_quest_baseline(p_char, v_steps->0), 'done', false);
    update vm_characters set quests = quests || jsonb_build_object(p_quest, v_st), updated_at = now() where id = p_char;
    if v_shared then
      -- one takes it for the party: every member who may have it gets it (the world lock above orders these)
      for v_o in select vm_quest_mates(p_world, p_char) loop
        perform vm_lock_char(v_o);
        if vm_quest_can(v_o, v_def) then
          update vm_characters set quests = quests || jsonb_build_object(p_quest,
              jsonb_build_object('s', 0, 'b', vm_quest_baseline(v_o, v_steps->0), 'done', false)), updated_at = now() where id = v_o;
          v_party := v_party + 1;
        end if;
      end loop;
    end if;
    v_flag := nullif(v_def->>'startFlag', '');
    if v_flag is not null then
      update vm_worlds set flags = flags || jsonb_build_object(v_flag, true), updated_at = now() where id = p_world;
    end if;
  elsif p_op = 'step' then
    if v_st is null then raise exception 'You do not have that quest'; end if;
    if coalesce((v_st->>'done')::boolean, false) then raise exception 'That quest is done'; end if;
    v_s := coalesce((v_st->>'s')::int, 0);
    v_step := v_steps -> v_s;
    if v_step is not null then
      for v_i in v_s + 1 .. jsonb_array_length(v_steps) - 1 loop
        if (v_steps->v_i->>'k') in ('flag', 'boss', 'cflag', 'level') and vm_quest_met(p_world, p_char, v_steps->v_i, 0) then
          v_skip := true;
          exit;
        end if;
      end loop;
      if not v_skip then
        if not vm_quest_met(p_world, p_char, v_step, coalesce((v_st->>'b')::int, 0)) then raise exception 'not yet'; end if;
        if v_step->>'k' = 'give' then
          -- n of the first listed item you carry n of
          v_left := coalesce((v_step->>'n')::int, 1);
          foreach v_id in array string_to_array(v_step->>'item', '|') loop
            if vm_count(p_char, v_id) >= v_left then
              perform vm_take_item(p_char, v_id, v_left);
              v_left := 0;
              exit;
            end if;
          end loop;
          if v_left > 0 then raise exception 'not yet'; end if;
        end if;
      end if;
    end if;
    v_s := v_s + 1;
    if v_s >= jsonb_array_length(v_steps) then
      -- done is written under the character lock in the same transaction as the reward: paid once
      update vm_characters set quests = quests || jsonb_build_object(p_quest, jsonb_build_object('s', v_s, 'b', 0, 'done', true)), updated_at = now()
        where id = p_char;
      v_gain := greatest(0, coalesce((v_def->'rewards'->>'xp')::int, 0));
      perform vm_add_xp(p_char, v_gain);
      perform vm_add_item(p_char, 'coin_crown', coalesce((v_def->'rewards'->>'crowns')::int, 0));
      for v_it in select * from jsonb_array_elements(coalesce(v_def->'rewards'->'items', '[]'::jsonb)) loop
        perform vm_add_item(p_char, v_it->>0, coalesce((v_it->>1)::int, 1));
      end loop;
    else
      update vm_characters set quests = quests || jsonb_build_object(p_quest, jsonb_build_object('s', v_s, 'b', vm_quest_baseline(p_char, v_steps->v_s), 'done', false)),
                               updated_at = now()
        where id = p_char;
    end if;
    if v_shared then
      -- the step is passed for every member still on it; each is paid once, from their own record
      for v_o in select vm_quest_mates(p_world, p_char) loop
        perform vm_lock_char(v_o);
        select quests->p_quest into v_ost from vm_characters where id = v_o;
        if v_ost is null or coalesce((v_ost->>'done')::boolean, false) or coalesce((v_ost->>'s')::int, 0) <> v_s - 1 then continue; end if;
        if v_s >= jsonb_array_length(v_steps) then
          update vm_characters set quests = quests || jsonb_build_object(p_quest, jsonb_build_object('s', v_s, 'b', 0, 'done', true)), updated_at = now()
            where id = v_o;
          perform vm_quest_pay(v_o, v_def);
        else
          update vm_characters set quests = quests || jsonb_build_object(p_quest,
              jsonb_build_object('s', v_s, 'b', vm_quest_baseline(v_o, v_steps->v_s), 'done', false,
                                 'at', (extract(epoch from clock_timestamp()) * 1000)::bigint)), updated_at = now() where id = v_o;
        end if;
        v_party := v_party + 1;
      end loop;
    end if;
  else
    raise exception 'Unknown quest action';
  end if;
  select * into v_c from vm_characters where id = p_char;
  return jsonb_build_object('quests', v_c.quests, 'items', vm_items_json(p_char), 'xp', v_c.xp, 'xp_gained', v_gain,
                            'level', vm_level_of(v_c.xp), 'crowns', vm_count(p_char, 'coin_crown'),
                            'done', coalesce((v_c.quests->p_quest->>'done')::boolean, false), 'step', (v_c.quests->p_quest->>'s')::int,
                            'warn', v_warn, 'party', v_party, 'character', vm_char_json(p_char));
end $$;

-- What a member is owed on joining a party or hearing that its missions moved: every party
-- mission another member holds that this character may have, at the party's (lowest) step.
create or replace function vm_quest_sync(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_q record; v_got jsonb := '[]'::jsonb;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform 1 from vm_worlds where id = p_world for update;
  perform vm_member(p_world, p_char);
  perform vm_lock_char(p_char);
  for v_q in select q.id, q.def, min(coalesce((c.quests->q.id->>'s')::int, 0)) as s
             from vm_quests q join vm_characters c on c.id in (select vm_quest_mates(p_world, p_char))
             where coalesce((q.def->>'shared')::boolean, false) and c.quests ? q.id
               and not coalesce((c.quests->q.id->>'done')::boolean, false)
             group by q.id, q.def order by q.id loop
    if vm_quest_can(p_char, v_q.def) then
      update vm_characters set quests = quests || jsonb_build_object(v_q.id,
          jsonb_build_object('s', v_q.s, 'b', vm_quest_baseline(p_char, v_q.def->'steps'->v_q.s), 'done', false)), updated_at = now()
        where id = p_char;
      v_got := v_got || to_jsonb(v_q.id);
    end if;
  end loop;
  return jsonb_build_object('got', v_got, 'character', vm_char_json(p_char), 'items', vm_items_json(p_char));
end $$;

-- Fast travel: from any shrine you have found (standing by it), to any other you have found.
create or replace function vm_travel(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_shrine text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_t vm_shrines;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  select * into v_m from vm_members where world_id = p_world and character_id = p_char and left_at is null for update;
  if not found then raise exception 'Not in this world'; end if;
  select * into v_t from vm_shrines where id = p_shrine;
  if not found then raise exception 'Unknown shrine'; end if;
  if not vm_shrine_known(v_m.flags, v_t.id) then raise exception 'You have not found that shrine'; end if;
  if v_m.x is null or not exists (select 1 from vm_shrines s where s.zone = v_m.zone and vm_shrine_known(v_m.flags, s.id)
                                   and vm_dist(v_m.x, v_m.z, s.x, s.z) <= 6 + 8) then
    raise exception 'Travel from a shrine you have found';
  end if;
  update vm_members set zone = v_t.zone, x = v_t.x, z = v_t.z + 1.5, dungeon = (v_t.zone = 'castle'), pos_at = now(), last_seen = now()
    where world_id = p_world and character_id = p_char
    returning * into v_m;
  return jsonb_build_object('zone', v_m.zone, 'x', v_m.x, 'z', v_m.z);
end $$;

-- Resting at a shrine mends the character, every visit. Standing by it is enough (found now or earlier),
-- so the heal is saved before the first-visit flag lands and the next heartbeat cannot clamp it.
create or replace function vm_shrine_rest(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_shrine text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_t vm_shrines;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  select * into v_t from vm_shrines where id = p_shrine;
  if not found then raise exception 'Unknown shrine'; end if;
  select * into v_m from vm_members
    where world_id = p_world and character_id = p_char and left_at is null
      and last_seen > now() - interval '40 seconds' for update;
  if not found then raise exception 'Not active in this world'; end if;
  if v_m.zone <> v_t.zone or v_m.x is null or vm_dist(v_m.x, v_m.z, v_t.x, v_t.z) > 6 + 8 then raise exception 'Too far away'; end if;
  perform vm_lock_char(p_char);
  update vm_characters set hp = max_hp, last_hp_at = clock_timestamp(), hp_heal_overflow = 0, updated_at = now()
    where id = p_char;
  return jsonb_build_object('hp', (select hp from vm_characters where id = p_char));
end $$;

-- ------------------------------------------------------------------ data fixes (idempotent)
-- Health and breath follow the level (once the level table is seeded; entering a world also does this).
update vm_characters set max_hp = 100 + 9 * (vm_level_of(xp) - 1),
                         mana_max = case when mana_max > 0 then 30 + 2 * (vm_level_of(xp) - 1) else 0 end
  where vm_cfg('level_xp') is not null
    and (max_hp <> 100 + 9 * (vm_level_of(xp) - 1) or (mana_max > 0 and mana_max <> 30 + 2 * (vm_level_of(xp) - 1)));

-- PANTRY begin
-- HOME-02: the pantry shelf of an online world. A member builds one; everyone in the world sees its jars of potted meat,
-- and anyone standing at it may add a jar, take one, or put up a batch at its crock. Costs and the recipe are read from
-- the homestead tables (vm_home_piece_defs, vm_home_recipes), so single player and the realm share one set of numbers.
create table if not exists vm_pantries (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references vm_worlds on delete cascade,
  owner uuid not null references vm_characters on delete cascade,
  key text not null,
  i int not null, j int not null, turn int not null check (turn between 0 and 3),
  x double precision not null, z double precision not null,
  jars int not null default 0 check (jars between 0 and 12),
  created_at timestamptz not null default now(),
  unique (world_id, key), unique (world_id, owner)
);
alter table vm_pantries enable row level security;
revoke all on vm_pantries from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on vm_pantries from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke all on vm_pantries from authenticated; end if;
end $$;

create or replace function vm_pantry_json(p_world uuid, p_char uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'i', p.i, 'j', p.j, 'turn', p.turn, 'x', p.x, 'z', p.z,
    'jars', p.jars, 'mine', p.owner = p_char, 'by', c.name) order by p.created_at, p.id), '[]'::jsonb)
  from vm_pantries p join vm_characters c on c.id = p.owner where p.world_id = p_world
$$;

create or replace function vm_pantry_list(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  return vm_pantry_json(p_world, p_char);
end $$;

-- p_act: 'place' (p_i, p_j, p_turn), or 'remove', 'cook', 'deposit', 'withdraw' on shelf p_id.
create or replace function vm_pantry(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_act text,
  p_id uuid default null, p_i int default null, p_j int default null, p_turn int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_s vm_pantries; v_at record; v_r record; v_row record; v_n int; v_reach double precision; v_jar constant text := 'cons_home_preserve';
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  if v_m.x is null or v_m.zone is distinct from 'over' then raise exception 'Move closer to the shelf.'; end if;
  if vm_is_downed(v_m) then raise exception 'Not while you are down'; end if;
  perform vm_lock_char(p_char);
  -- the member row may be a moment old: allow what a sprint covers since, as vm_pickup does
  v_reach := 9.5 * least(extract(epoch from now() - v_m.pos_at), 2);

  if p_act = 'place' then
    -- one builder at a time in a world, so the limits below hold
    perform pg_advisory_xact_lock(hashtextextended('pantry' || p_world::text, 0));
    if p_i is null or p_j is null or p_turn is null or not vm_home_inside('pantry', p_i, p_j, p_turn) then raise exception 'That is beyond the edge of the world.'; end if;
    select x, z into v_at from vm_home_point('pantry', p_i, p_j, p_turn);
    if vm_dist(v_m.x, v_m.z, v_at.x, v_at.z) > 7 + v_reach then raise exception 'Move closer to that snap point.'; end if;
    if exists (select 1 from vm_pantries where world_id = p_world and owner = p_char) then raise exception 'You already keep a pantry shelf in this world.'; end if;
    if (select count(*) from vm_pantries where world_id = p_world) >= 8 then raise exception 'This world has all the pantry shelves it needs.'; end if;
    if exists (select 1 from vm_pantries where world_id = p_world and key = vm_home_key('pantry', p_i, p_j, p_turn)) then raise exception 'That snap point is occupied.'; end if;
    -- nobody may wall off a way through, a shrine or a town workplace
    if exists (select 1 from vm_portals where from_zone = 'over' and vm_dist(x, z, v_at.x, v_at.z) < r + 3)
       or exists (select 1 from vm_shrines where zone = 'over' and vm_dist(x, z, v_at.x, v_at.z) < 4)
       or exists (select 1 from vm_stations where zone = 'over' and vm_dist(x, z, v_at.x, v_at.z) < r + 1.5) then
      raise exception 'Too close to a way through or a workplace.';
    end if;
    for v_row in select c ->> 0 as id, (c ->> 1)::int as n from vm_home_piece_defs d, jsonb_array_elements(d.cost) c where d.kind = 'pantry' loop
      perform vm_take_item(p_char, v_row.id, v_row.n);
    end loop;
    insert into vm_pantries (world_id, owner, key, i, j, turn, x, z)
      values (p_world, p_char, vm_home_key('pantry', p_i, p_j, p_turn), p_i, p_j, p_turn, v_at.x, v_at.z);
    return jsonb_build_object('items', vm_items_json(p_char), 'shelves', vm_pantry_json(p_world, p_char));
  end if;

  -- two hands on the last jar take turns here
  select * into v_s from vm_pantries where id = p_id and world_id = p_world for update;
  if not found then raise exception 'That shelf is no longer there.'; end if;
  if vm_dist(v_m.x, v_m.z, v_s.x, v_s.z) > (case when p_act = 'remove' then 7 else 2.8 end) + v_reach then raise exception 'Move closer to the shelf.'; end if;

  if p_act = 'remove' then
    if v_s.owner <> p_char then raise exception 'Only the one who built this shelf can take it down.'; end if;
    if v_s.jars > 0 then raise exception 'Take the jars off the shelf first.'; end if;
    delete from vm_pantries where id = v_s.id;
    for v_row in select c ->> 0 as id, (c ->> 1)::int / 2 as n from vm_home_piece_defs d, jsonb_array_elements(d.cost) c where d.kind = 'pantry' loop
      perform vm_add_item(p_char, v_row.id, v_row.n);
    end loop;
  elsif p_act = 'cook' then
    select * into v_r from vm_home_recipes where out_item = v_jar;
    if v_s.jars + v_r.n > 12 then raise exception 'No room on the shelf.'; end if;
    for v_row in select item, n from vm_home_recipe_inputs where recipe = v_r.id order by item loop
      perform vm_take_item(p_char, v_row.item, v_row.n);
    end loop;
    update vm_pantries set jars = jars + v_r.n where id = v_s.id;
  elsif p_act = 'deposit' then
    if v_s.jars >= 12 then raise exception 'No room on the shelf.'; end if;
    perform vm_take_item(p_char, v_jar, 1);
    update vm_pantries set jars = jars + 1 where id = v_s.id;
  elsif p_act = 'withdraw' then
    if v_s.jars < 1 then raise exception 'The shelf is empty.'; end if;
    perform vm_need_room(p_char, v_jar, 1);
    v_n := vm_add_item(p_char, v_jar, 1);
    if v_n <> 1 then raise exception 'Your bag has no room for that item.'; end if;
    update vm_pantries set jars = jars - 1 where id = v_s.id;
  else
    raise exception 'Unknown act';
  end if;
  return jsonb_build_object('items', vm_items_json(p_char), 'shelves', vm_pantry_json(p_world, p_char));
end $$;
-- PANTRY end

-- ------------------------------------------------------------------ MP-60: trading and dropping between players
-- Nothing here moves an item on a client's word. A trade is a row both sides can see; each side sets what it
-- offers, any change bumps the version and clears both acceptances, and an acceptance must name the version it
-- saw. When both have accepted the same version, one transaction locks both characters (lower id first) and the
-- trade row, checks every offered stack again, takes from both and gives to both, and proves that the pair hold
-- exactly what they held before, per item. A replayed or simultaneous accept finds the trade already done.
-- A dropped item leaves the dropper at once and lies in vm_ground until one character claims it under a row lock.
-- Off until vm_config 'trading' is true (the UI lane turns it on); status and listing still answer when off.
create table if not exists vm_exchanges (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references vm_worlds on delete cascade,
  a uuid not null references vm_characters on delete cascade,
  b uuid not null references vm_characters on delete cascade,
  offer_a jsonb not null default '[]'::jsonb,
  offer_b jsonb not null default '[]'::jsonb,
  version int not null default 1,
  ok_a boolean not null default false,
  ok_b boolean not null default false,
  state text not null default 'open' check (state in ('open', 'done', 'cancelled', 'expired')),
  why text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '120 seconds',
  check (a <> b)
);
-- a character is in at most one open trade, on either side (vm_xchg_open also checks across the two columns)
create unique index if not exists vm_exchanges_open_a on vm_exchanges (a) where state = 'open';
create unique index if not exists vm_exchanges_open_b on vm_exchanges (b) where state = 'open';
create index if not exists vm_exchanges_world on vm_exchanges (world_id, created_at);
-- every item that changed hands or touched the ground, never updated or deleted by the functions below
create table if not exists vm_xchg_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  world_id uuid not null,
  kind text not null check (kind in ('trade', 'drop', 'pickup')),
  ref uuid not null,
  from_char uuid,
  to_char uuid,
  def text not null,
  n int not null check (n > 0),
  mod text
);
create index if not exists vm_xchg_log_ref on vm_xchg_log (ref);
create table if not exists vm_ground (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references vm_worlds on delete cascade,
  zone text not null,
  x real not null,
  z real not null,
  def text not null references vm_item_defs,
  count int not null check (count > 0),
  mod text,
  dropper uuid not null,
  dropped_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 minutes',
  claimed_by uuid,
  claimed_at timestamptz
);
create index if not exists vm_ground_live on vm_ground (world_id, zone) where claimed_at is null;
alter table vm_exchanges enable row level security;
alter table vm_xchg_log enable row level security;
alter table vm_ground enable row level security;

-- The local SoloBackend creates vm_solo_meta before loading this schema. Hosted realms keep their existing rules.
create or replace function vm_terrain_room(p_char uuid, p_def text, p_starter boolean) returns int
language sql stable security definer set search_path = public as $$
  select case
    when to_regclass('public.vm_solo_meta') is null then 1000000
    when not exists (select 1 from vm_item_defs where id = p_def and kind = 'mat') then 1000000
    when p_starter and p_def in ('mat_wood', 'mat_flint')
      and not exists (select 1 from vm_items where character_id = p_char and def in
        ('wpn_stone_knife', 'wpn_copper_sword', 'wpn_iron_sword', 'wpn_iron_axe', 'wpn_iron_mace',
         'wpn_iron_spear', 'wpn_steel_sword', 'wpn_steel_dagger', 'wpn_steel_greatsword', 'wpn_cookie_blade', 'wpn_smacko'))
      and (select coalesce(sum(count), 0) from vm_items where character_id = p_char and def = p_def)
        < case when p_def = 'mat_flint' then 2 else 1 end then 1
    else greatest(0, 40 - (select coalesce(sum(i.count), 0) from vm_items i join vm_item_defs d on d.id = i.def
      where i.character_id = p_char and d.kind = 'mat'))::int
  end
$$;

-- The ledger records no inventory sender for terrain yield; dropper still owns the pickup grace period.
create or replace function vm_terrain_overflow(p_m vm_members, p_def text, p_n int) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into vm_ground (world_id, zone, x, z, def, count, dropper)
    values (p_m.world_id, p_m.zone, p_m.x, p_m.z, p_def, p_n, p_m.character_id)
    returning id into v_id;
  insert into vm_xchg_log (world_id, kind, ref, def, n)
    values (p_m.world_id, 'drop', v_id, p_def, p_n);
end $$;

create or replace function vm_trading_on() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((vm_cfg('trading') #>> '{}')::boolean, false)
$$;

-- Both stand in the same zone of this world, seen lately, within reach of each other, and neither is downed.
-- Returns null when they may trade, else the reason. Internal.
create or replace function vm_xchg_blocker(p_world uuid, p_a uuid, p_b uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_a vm_members; v_b vm_members;
begin
  select * into v_a from vm_members where world_id = p_world and character_id = p_a and left_at is null;
  if not found then return 'gone'; end if;
  select * into v_b from vm_members where world_id = p_world and character_id = p_b and left_at is null;
  if not found then return 'gone'; end if;
  if now() - v_a.last_seen > interval '40 seconds' or now() - v_b.last_seen > interval '40 seconds' then return 'away'; end if;
  if vm_is_downed(v_a) or vm_is_downed(v_b) then return 'downed'; end if;
  if v_a.x is null or v_b.x is null or v_a.zone is distinct from v_b.zone or vm_dist(v_a.x, v_a.z, v_b.x, v_b.z) > 14 then return 'far'; end if;
  return null;
end $$;

-- One side's offer, checked against what that character holds now: [{uid, n}] in, the same with def and mod out.
-- Raises on anything that may not change hands. Internal; the caller holds the character lock.
create or replace function vm_xchg_check(p_char uuid, p_offer jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_e jsonb; v_uid text; v_n int; v_i vm_items; v_d vm_item_defs; v_out jsonb := '[]'::jsonb; v_seen text[] := '{}'; v_alt text;
begin
  if p_offer is null or jsonb_typeof(p_offer) <> 'array' then raise exception 'Bad offer'; end if;
  if jsonb_array_length(p_offer) > 8 then raise exception 'A trade holds at most 8 stacks a side'; end if;
  select alt_uid into v_alt from vm_characters where id = p_char;
  for v_e in select * from jsonb_array_elements(p_offer) loop
    if jsonb_typeof(v_e) <> 'object' or jsonb_typeof(v_e -> 'uid') is distinct from 'string'
       or jsonb_typeof(v_e -> 'n') is distinct from 'number' or (v_e ->> 'n') !~ '^[0-9]{1,6}$' then raise exception 'Bad offer'; end if;
    v_uid := v_e ->> 'uid';
    v_n := (v_e ->> 'n')::int;
    if v_uid = any (v_seen) then raise exception 'Bad offer'; end if;
    v_seen := v_seen || v_uid;
    select * into v_i from vm_items where character_id = p_char and uid = v_uid;
    if not found or v_n < 1 or v_n > v_i.count then raise exception 'You do not have that'; end if;
    select * into v_d from vm_item_defs where id = v_i.def;
    if v_i.soulbound or v_d.soulbound or v_d.kind = 'key' then raise exception '% cannot change hands', v_d.name; end if;
    if v_i.equipped or v_uid is not distinct from v_alt then raise exception 'Take % off first', v_d.name; end if;
    v_out := v_out || jsonb_build_object('uid', v_uid, 'n', v_n, 'def', v_i.def, 'mod', v_i.mod);
  end loop;
  return v_out;
end $$;

-- Hands p_n of an item to a character, keeping its enchantment: a plain stack merges as any gain does, an
-- enchanted piece arrives as its own row. Internal; never used for soulbound items, and the caller has
-- already checked the healing limit.
create or replace function vm_xchg_give(p_char uuid, p_def text, p_n int, p_mod text) returns void
language plpgsql security definer set search_path = public as $$
declare v_seq int;
begin
  if p_mod is null then
    if vm_put_item(p_char, p_def, p_n) <> p_n then raise exception 'Could not hand that over'; end if;
  else
    update vm_characters set seq = seq + 1 where id = p_char returning seq into v_seq;
    insert into vm_items (character_id, uid, def, count, mod) values (p_char, 'i' || v_seq, p_def, p_n, p_mod);
  end if;
end $$;

-- What the caller sees of a trade. Internal.
create or replace function vm_xchg_json(p_x vm_exchanges, p_char uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p_x.id, 'state', case when p_x.state = 'open' and p_x.expires_at < now() then 'expired' else p_x.state end,
    'why', p_x.why, 'version', p_x.version,
    'with', case when p_x.a = p_char then p_x.b else p_x.a end,
    'with_name', (select name from vm_characters where id = case when p_x.a = p_char then p_x.b else p_x.a end),
    'opened_by_me', p_x.a = p_char,
    'mine', case when p_x.a = p_char then p_x.offer_a else p_x.offer_b end,
    'theirs', case when p_x.a = p_char then p_x.offer_b else p_x.offer_a end,
    'my_ok', case when p_x.a = p_char then p_x.ok_a else p_x.ok_b end,
    'their_ok', case when p_x.a = p_char then p_x.ok_b else p_x.ok_a end,
    'expires_in', greatest(0, round(extract(epoch from p_x.expires_at - now()))::int))
$$;

-- Locks both characters of a trade (lower id first) and then the trade row, and lets it lapse if its time is up.
-- Every trade function goes through here, so two of them never wait on each other in a ring. Internal.
create or replace function vm_xchg_lock(p_xchg uuid, p_char uuid) returns vm_exchanges
language plpgsql security definer set search_path = public as $$
declare v_x vm_exchanges;
begin
  select * into v_x from vm_exchanges where id = p_xchg;
  if not found or p_char not in (v_x.a, v_x.b) then raise exception 'No such trade'; end if;
  perform vm_lock_char(least(v_x.a, v_x.b));
  perform vm_lock_char(greatest(v_x.a, v_x.b));
  select * into v_x from vm_exchanges where id = p_xchg for update;
  if v_x.state = 'open' and v_x.expires_at < now() then
    update vm_exchanges set state = 'expired', why = 'time', updated_at = now() where id = p_xchg returning * into v_x;
  end if;
  return v_x;
end $$;

-- Ask another player in reach to trade. The other side sees it in vm_xchg_status and answers by offering,
-- accepting or cancelling.
create or replace function vm_xchg_open(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_target uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_why text; v_x vm_exchanges;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  if not vm_trading_on() then raise exception 'Trading is not open yet'; end if;
  if p_target is null or p_target = p_char then raise exception 'Pick another player'; end if;
  if not exists (select 1 from vm_characters where id = p_target and not deleted) then raise exception 'Pick another player'; end if;
  perform vm_lock_char(least(p_char, p_target));
  perform vm_lock_char(greatest(p_char, p_target));
  v_why := vm_xchg_blocker(p_world, p_char, p_target);
  if v_why is not null then
    raise exception '%', case v_why when 'far' then 'Stand closer to trade' when 'downed' then 'Not while one of you is down' else 'They are not here' end;
  end if;
  update vm_exchanges set state = 'expired', why = 'time', updated_at = now()
   where state = 'open' and expires_at < now() and (a in (p_char, p_target) or b in (p_char, p_target));
  if exists (select 1 from vm_exchanges where state = 'open' and (a = p_char or b = p_char)) then raise exception 'You are already trading'; end if;
  if exists (select 1 from vm_exchanges where state = 'open' and (a = p_target or b = p_target)) then raise exception 'They are already trading'; end if;
  if (select count(*) from vm_exchanges where a = p_char and created_at > now() - interval '60 seconds') >= 6 then
    raise exception 'Too many trade requests, wait a moment';
  end if;
  insert into vm_exchanges (world_id, a, b) values (p_world, p_char, p_target) returning * into v_x;
  return jsonb_build_object('ok', true, 'trade', vm_xchg_json(v_x, p_char));
end $$;

-- Set everything the caller offers (replacing what it offered before). Any change clears both acceptances.
create or replace function vm_xchg_offer(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_xchg uuid, p_offer jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_x vm_exchanges; v_offer jsonb;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  if not vm_trading_on() then raise exception 'Trading is not open yet'; end if;
  v_x := vm_xchg_lock(p_xchg, p_char);
  if v_x.world_id <> p_world then raise exception 'No such trade'; end if;
  if v_x.state <> 'open' then return jsonb_build_object('ok', false, 'trade', vm_xchg_json(v_x, p_char)); end if;
  if v_x.version >= 200 then
    update vm_exchanges set state = 'cancelled', why = 'changes', updated_at = now() where id = p_xchg returning * into v_x;
    return jsonb_build_object('ok', false, 'trade', vm_xchg_json(v_x, p_char));
  end if;
  v_offer := vm_xchg_check(p_char, p_offer);
  update vm_exchanges set offer_a = case when a = p_char then v_offer else offer_a end,
                          offer_b = case when b = p_char then v_offer else offer_b end,
                          version = version + 1, ok_a = false, ok_b = false, updated_at = now(), expires_at = now() + interval '120 seconds'
   where id = p_xchg returning * into v_x;
  return jsonb_build_object('ok', true, 'trade', vm_xchg_json(v_x, p_char));
end $$;

-- Accept the trade as the caller saw it (p_version). When both have accepted the same version the items move,
-- all of them or none.
create or replace function vm_xchg_accept(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_xchg uuid, p_version int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_x vm_exchanges; v_why text; v_oa jsonb; v_ob jsonb; v_e jsonb; v_before jsonb; v_after jsonb; v_in int; v_out int;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  if not vm_trading_on() then raise exception 'Trading is not open yet'; end if;
  v_x := vm_xchg_lock(p_xchg, p_char);
  if v_x.world_id <> p_world then raise exception 'No such trade'; end if;
  if v_x.state <> 'open' then
    return jsonb_build_object('ok', v_x.state = 'done', 'trade', vm_xchg_json(v_x, p_char), 'items', vm_items_json(p_char));
  end if;
  if p_version is distinct from v_x.version then
    return jsonb_build_object('ok', false, 'why', 'changed', 'trade', vm_xchg_json(v_x, p_char));
  end if;
  update vm_exchanges set ok_a = ok_a or a = p_char, ok_b = ok_b or b = p_char, updated_at = now() where id = p_xchg returning * into v_x;
  if not (v_x.ok_a and v_x.ok_b) then return jsonb_build_object('ok', true, 'trade', vm_xchg_json(v_x, p_char)); end if;

  -- both accepted this version: check everything again, under the locks, then move
  v_why := vm_xchg_blocker(v_x.world_id, v_x.a, v_x.b);
  if v_why is null then
    begin
      v_oa := vm_xchg_check(v_x.a, v_x.offer_a);
      v_ob := vm_xchg_check(v_x.b, v_x.offer_b);
      if v_oa is distinct from v_x.offer_a or v_ob is distinct from v_x.offer_b then v_why := 'items'; end if;
    exception when raise_exception then v_why := 'items';
    end;
  end if;
  if v_why is null then
    -- the healing limit, for each receiver, counting what they hand away
    select coalesce(sum((e ->> 'n')::int), 0) into v_in from jsonb_array_elements(v_oa) e where vm_is_heal(e ->> 'def');
    select coalesce(sum((e ->> 'n')::int), 0) into v_out from jsonb_array_elements(v_ob) e where vm_is_heal(e ->> 'def');
    if (v_in > 0 and vm_heal_count(v_x.b) - v_out + v_in > vm_heal_cap()) or (v_out > 0 and vm_heal_count(v_x.a) - v_in + v_out > vm_heal_cap()) then v_why := 'full'; end if;
  end if;
  if v_why is not null then
    update vm_exchanges set state = 'cancelled', why = v_why, ok_a = false, ok_b = false, updated_at = now() where id = p_xchg returning * into v_x;
    return jsonb_build_object('ok', false, 'why', v_why, 'trade', vm_xchg_json(v_x, p_char), 'items', vm_items_json(p_char));
  end if;

  select coalesce(jsonb_object_agg(def, n), '{}'::jsonb) into v_before
    from (select def, sum(count) as n from vm_items where character_id in (v_x.a, v_x.b) group by def) t;
  for v_e in select * from jsonb_array_elements(v_oa) loop perform vm_take_item(v_x.a, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'uid'); end loop;
  for v_e in select * from jsonb_array_elements(v_ob) loop perform vm_take_item(v_x.b, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'uid'); end loop;
  for v_e in select * from jsonb_array_elements(v_oa) loop
    perform vm_xchg_give(v_x.b, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'mod');
    insert into vm_xchg_log (world_id, kind, ref, from_char, to_char, def, n, mod) values (v_x.world_id, 'trade', v_x.id, v_x.a, v_x.b, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'mod');
  end loop;
  for v_e in select * from jsonb_array_elements(v_ob) loop
    perform vm_xchg_give(v_x.a, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'mod');
    insert into vm_xchg_log (world_id, kind, ref, from_char, to_char, def, n, mod) values (v_x.world_id, 'trade', v_x.id, v_x.b, v_x.a, v_e ->> 'def', (v_e ->> 'n')::int, v_e ->> 'mod');
  end loop;
  select coalesce(jsonb_object_agg(def, n), '{}'::jsonb) into v_after
    from (select def, sum(count) as n from vm_items where character_id in (v_x.a, v_x.b) group by def) t;
  -- nothing made, nothing lost: a mismatch undoes the whole call
  if v_after is distinct from v_before then raise exception 'Trade did not balance'; end if;
  update vm_exchanges set state = 'done', updated_at = now() where id = p_xchg returning * into v_x;
  return jsonb_build_object('ok', true, 'trade', vm_xchg_json(v_x, p_char), 'items', vm_items_json(p_char));
end $$;

-- Either side walks away. Asking twice, or after the trade ended, changes nothing.
create or replace function vm_xchg_cancel(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_xchg uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_x vm_exchanges;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_x := vm_xchg_lock(p_xchg, p_char);
  if v_x.state = 'open' then
    update vm_exchanges set state = 'cancelled', why = 'cancelled', ok_a = false, ok_b = false, updated_at = now() where id = p_xchg returning * into v_x;
  end if;
  return jsonb_build_object('ok', true, 'trade', vm_xchg_json(v_x, p_char));
end $$;

-- The caller's open trade (or the one named, to learn how it ended), and whether trading is on. Reads only.
create or replace function vm_xchg_status(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_xchg uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_x vm_exchanges;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  perform vm_member(p_world, p_char);
  if p_xchg is not null then
    select * into v_x from vm_exchanges where id = p_xchg and world_id = p_world and p_char in (a, b);
  else
    select * into v_x from vm_exchanges where world_id = p_world and state = 'open' and expires_at >= now() and p_char in (a, b);
  end if;
  return jsonb_build_object('on', vm_trading_on(), 'trade', case when v_x.id is null then null else vm_xchg_json(v_x, p_char) end);
end $$;

-- Put p_n of one stack on the ground where the server last saw the caller. It leaves the pack at once.
create or replace function vm_drop(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_uid text, p_n int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_o jsonb; v_e jsonb; v_g vm_ground;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  if not vm_trading_on() then raise exception 'Trading is not open yet'; end if;
  if v_m.x is null then raise exception 'You are not in the world yet'; end if;
  if vm_is_downed(v_m) then raise exception 'Not while you are down'; end if;
  perform vm_lock_char(p_char);
  if p_uid is null or p_n is null or p_n < 1 or p_n > 999999 then raise exception 'You do not have that'; end if;
  v_o := vm_xchg_check(p_char, jsonb_build_array(jsonb_build_object('uid', p_uid, 'n', p_n)));
  v_e := v_o -> 0;
  delete from vm_ground where world_id = p_world and (expires_at < now() - interval '1 minute' or claimed_at < now() - interval '1 minute');
  if (select count(*) from vm_ground where world_id = p_world and dropper = p_char and claimed_at is null and expires_at >= now()) >= 12 then
    raise exception 'Pick up what you dropped first';
  end if;
  if (select count(*) from vm_ground where world_id = p_world and claimed_at is null and expires_at >= now()) >= 200 then
    raise exception 'The ground here is full';
  end if;
  perform vm_take_item(p_char, v_e ->> 'def', p_n, p_uid);
  insert into vm_ground (world_id, zone, x, z, def, count, mod, dropper) values (p_world, v_m.zone, v_m.x, v_m.z, v_e ->> 'def', p_n, v_e ->> 'mod', p_char)
    returning * into v_g;
  insert into vm_xchg_log (world_id, kind, ref, from_char, def, n, mod) values (p_world, 'drop', v_g.id, p_char, v_g.def, p_n, v_g.mod);
  return jsonb_build_object('ok', true, 'items', vm_items_json(p_char),
    'drop', jsonb_build_object('id', v_g.id, 'def', v_g.def, 'count', v_g.count, 'mod', v_g.mod, 'zone', v_g.zone, 'x', v_g.x, 'z', v_g.z));
end $$;

-- Take a dropped stack. One character gets it: the row is locked, and claimed before the item is handed over.
-- For its first 30 seconds only whoever dropped it may take it back; after 5 minutes it is gone.
create or replace function vm_pickup(p_player uuid, p_secret text, p_world uuid, p_char uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m vm_members; v_g vm_ground;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  if not vm_trading_on() and not exists (
    select 1 from vm_xchg_log where world_id = p_world and ref = p_id and kind = 'drop' and from_char is null
  ) then raise exception 'Trading is not open yet'; end if;
  if vm_is_downed(v_m) then raise exception 'Not while you are down'; end if;
  perform vm_lock_char(p_char);
  select * into v_g from vm_ground where id = p_id and world_id = p_world for update;
  if not found or v_g.claimed_at is not null or v_g.expires_at < now() then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if v_m.x is null or v_m.zone is distinct from v_g.zone
     or vm_dist(v_m.x, v_m.z, v_g.x, v_g.z) > 6 + 9.5 * least(extract(epoch from now() - v_m.pos_at), 2) then
    return jsonb_build_object('ok', false, 'why', 'far');
  end if;
  if v_g.dropper <> p_char and now() < v_g.dropped_at + interval '30 seconds' then
    return jsonb_build_object('ok', false, 'why', 'grace', 'wait', ceil(extract(epoch from v_g.dropped_at + interval '30 seconds' - now()))::int);
  end if;
  if vm_room_for(p_char, v_g.def) < v_g.count then return jsonb_build_object('ok', false, 'why', 'full'); end if;
  update vm_ground set claimed_by = p_char, claimed_at = now() where id = p_id and claimed_at is null;
  if not found then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  perform vm_xchg_give(p_char, v_g.def, v_g.count, v_g.mod);
  insert into vm_xchg_log (world_id, kind, ref, from_char, to_char, def, n, mod) values (p_world, 'pickup', v_g.id, v_g.dropper, p_char, v_g.def, v_g.count, v_g.mod);
  return jsonb_build_object('ok', true, 'items', vm_items_json(p_char), 'got', jsonb_build_object('def', v_g.def, 'count', v_g.count, 'mod', v_g.mod));
end $$;

-- What lies on the ground in the caller's zone. Reads only; the broadcast a client sends is only a hint to ask.
create or replace function vm_ground_near(p_player uuid, p_secret text, p_world uuid, p_char uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_m vm_members;
begin
  perform vm_own_char(p_player, p_secret, p_char);
  v_m := vm_member(p_world, p_char);
  return jsonb_build_object('on', vm_trading_on(), 'ground', coalesce((
    select jsonb_agg(jsonb_build_object('id', g.id, 'def', g.def, 'count', g.count, 'mod', g.mod, 'x', g.x, 'z', g.z, 'mine', g.dropper = p_char,
      'zone', g.zone,
      'terrain', exists (select 1 from vm_xchg_log where world_id = g.world_id and ref = g.id and kind = 'drop' and from_char is null),
      'free_in', greatest(0, ceil(extract(epoch from g.dropped_at + interval '30 seconds' - now()))::int),
      'gone_in', greatest(0, ceil(extract(epoch from g.expires_at - now()))::int)) order by g.dropped_at)
    from (select * from vm_ground where world_id = p_world and zone = v_m.zone and claimed_at is null and expires_at >= now() order by dropped_at limit 200) g), '[]'::jsonb));
end $$;

-- ------------------------------------------------------------------ privileges
do $$
declare f record; api text[] := array['vm_register','vm_profile','vm_create_character','vm_import_character','vm_delete_character','vm_character',
  'vm_create_world','vm_join','vm_enter','vm_heartbeat','vm_leave','vm_gather','vm_craft','vm_equip','vm_use','vm_trade','vm_loot',
  'vm_world_flag','vm_char_flag','vm_member_flag','vm_boss_hit','vm_boss_reset','vm_died','vm_leave_world','vm_kick','vm_rest','vm_delete_world','vm_enchant',
  'vm_quest','vm_quest_sync','vm_buy','vm_sell','vm_travel','vm_shrine_rest','vm_mine','vm_claim_runner','vm_peer_sessions','vm_mob_engage','vm_mob_killed','vm_mob_reward','vm_boss_rules','vm_down','vm_revive_start','vm_revive_finish','vm_revive_cancel','vm_down_status','vm_encounter_join','vm_parry','vm_content',
  'vm_xchg_open','vm_xchg_offer','vm_xchg_accept','vm_xchg_cancel','vm_xchg_status','vm_drop','vm_pickup','vm_ground_near',
  'vm_talent','vm_mark_note','vm_progress_sync',
  'vm_pantry_list','vm_pantry'];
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
