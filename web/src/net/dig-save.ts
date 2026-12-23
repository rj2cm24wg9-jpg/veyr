import { ORE_ROOM } from "../game/data/strata.ts";
import { LOAD_LIMIT } from "../game/rules.ts";
import type { Query } from "./solo-db-port";
import type { StackJson } from "./realm.ts";
import type { DigSave } from "../game/world/digField.ts";

/** Digging in the single-player save: one row for each 32 m square of a world's land. */
const field = (world: string, region = "") => `excavation.v2.${world}.${region}`;
/** Rubble is left lying while the pack still has this much room, so the ore under it can be carried home. */
export { ORE_ROOM };

/** `starter` goes in first: every part saved since then already says what became of its blocks. */
export type GroundSave = { parts: unknown[]; starter: unknown };
export type GroundChange = {
  region: string; save: DigSave; x: number; z: number;
  /** Pick power the block needs; 0 is bare hands. */
  tier: number;
  give?: { id: string; n: number; rubble: boolean };
  take?: readonly (readonly [string, number])[];
};
export type GroundResult = { items: StackJson[]; got: number; dropped: number };

const parse = (v: string | undefined) => { try { return v === undefined ? undefined : JSON.parse(v) as unknown; } catch { return undefined; } };

export async function loadGround(db: Query, world: string): Promise<GroundSave> {
  const { rows } = await db.query<{ v: string }>("select v from vm_solo_meta where starts_with(k, $1) order by k", [field(world)]);
  // the first starter cut had its own row; it is read, never written, so an older build still finds it
  const { rows: [old] } = await db.query<{ v: string }>("select v from vm_solo_meta where k = $1", ["excavation.v1." + world]);
  return { parts: rows.map((r) => parse(r.v)), starter: parse(old?.v) };
}

/** One block changed. Run in a transaction: the hole and what came out of it are saved together or not at all. */
export async function changeGround(db: Query, char: string, world: string, c: GroundChange): Promise<GroundResult> {
  await db.query("select vm_lock_char($1)", [char]);
  if (c.tier > 0) {
    const { rows: [held] } = await db.query<{ tier: number }>(
      `select coalesce(max(d.tier), 0)::int as tier from vm_items i join vm_item_defs d on d.id = i.def
         where i.character_id = $1 and i.equipped and d.slot = 'main' and d.moveset like '%pick%'`, [char]);
    if (held.tier < c.tier) throw new Error("Equip a stronger pick.");
  }
  for (const [id, n] of c.take ?? []) {
    const { rows: [{ ok }] } = await db.query<{ ok: boolean }>("select vm_take_item($1, $2, $3) as ok", [char, id, n]);
    if (ok === false) throw new Error("You have none left.");
  }
  await db.query("insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v", [field(world, c.region), JSON.stringify(c.save)]);
  let got = 0, dropped = 0;
  if (c.give) {
    const { id, n, rubble } = c.give;
    ({ rows: [{ got }] } = await db.query<{ got: number }>(
      "select vm_add_item($1, $2, least($3::int, greatest(0, vm_terrain_room($1, $2, false) - $4::int))) as got", [char, id, n, rubble ? ORE_ROOM : 0]));
    dropped = n - got;
    if (dropped > 0) {
      // a day, not the five minutes of a dropped sword: what was dug and left is not thrown away.
      // rubble heaps up on the pile already there instead of littering the floor with one marker a block
      const { rows: [pile] } = await db.query<{ id: string }>(
        `update vm_ground set count = count + $5, dropped_at = now(), expires_at = now() + interval '1 day'
           where id = (select id from vm_ground where world_id = $1 and dropper = $2 and zone = 'over' and def = $3 and mod is null
             and claimed_at is null and expires_at > now() and count + $5 <= $7::int and abs(x - $4::real) < 4 and abs(z - $6::real) < 4 limit 1)
           returning id`, [world, char, id, c.x, dropped, c.z, LOAD_LIMIT - ORE_ROOM]);
      const drop = pile ?? (await db.query<{ id: string }>(
        "insert into vm_ground (world_id, zone, x, z, def, count, dropper, expires_at) values ($1, 'over', $2, $3, $4, $5, $6, now() + interval '1 day') returning id", [world, c.x, c.z, id, dropped, char])).rows[0];
      await db.query("insert into vm_xchg_log (world_id, kind, ref, def, n) values ($1, 'drop', $2, $3, $4)", [world, drop.id, id, dropped]);
    }
  }
  const { rows: [bag] } = await db.query<{ items: StackJson[] }>("select vm_items_json($1) as items", [char]);
  return { items: bag.items, got, dropped };
}
