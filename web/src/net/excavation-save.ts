import type { Query } from "./solo-db-port";
import { type Block, BLOCK_WIDTH, BUILT_OVER, builtOver, Excavation } from "../game/world/excavation.ts";
import { STARTER_PATCH, starterProtection } from "../game/world/excavationProtection.ts";
import { SEAM_REACH, pickFor, ORES } from "../game/data/mining.ts";
import { breaksRock, rockAt, rockYield } from "../game/world/geology.ts";
import { piecePoint } from "../game/systems/homestead.ts";
import { loadHomestead } from "./homestead-save.ts";
import type { StackJson } from "./realm.ts";

export const excavationKey = (world: string) => "excavation.v1." + world;
const flat = () => 0;
// The protected ground is whole columns, so it is the same on level ground as on the real slope the client digs in.
const protection = starterProtection(flat);

export type Excavated = { edits: Block[]; items: StackJson[]; drops: [string, number][]; spilled: boolean };

/**
 * One block out of the Old Cut, in the single-player save: the edit and what it gives are written together or not at
 * all, so a block can never pay twice or vanish unpaid. What the bag has no room for lands on the ground at your feet,
 * as it does from an ore seam. Runs inside a transaction (see solo.ts).
 */
export async function excavateBlock(db: Query, char: string, world: string, block: Block): Promise<Excavated> {
  await db.query("select vm_lock_char($1)", [char]);
  const { rows: [actor] } = await db.query<{ x: number | null; z: number | null; zone: string; fresh: boolean; tier: number }>(
    `select m.x, m.z, m.zone, coalesce(m.pos_at > now() - interval '10 seconds', false) as fresh,
       (select coalesce(max(d.tier), 0)::int from vm_items i join vm_item_defs d on d.id = i.def
         where i.character_id = $1 and i.equipped and d.slot = 'main' and d.moveset like '%pick%') as tier
     from vm_members m where m.character_id = $1 and m.world_id = $2 and m.left_at is null`, [char, world]);
  if (!actor) throw new Error("Not in this world");
  const x = (block[0] + 0.5) * BLOCK_WIDTH, z = (block[1] + 0.5) * BLOCK_WIDTH;
  // the reach is to the face; the block's middle is up to half its diagonal further
  if (actor.zone !== "over" || actor.x === null || actor.z === null || !actor.fresh
    || Math.hypot(actor.x - x, actor.z - z) > SEAM_REACH + BLOCK_WIDTH * Math.SQRT1_2 + 0.3) throw new Error("Too far from the rock");
  const rock = rockAt(block);
  if (!breaksRock(rock, actor.tier)) throw new Error(`Equip a ${pickFor(ORES[rock].tier)} or better.`);

  const { rows: [saved] } = await db.query<{ v: string }>("select v from vm_solo_meta where k = $1", [excavationKey(world)]);
  const field = new Excavation(flat, STARTER_PATCH, protection);
  try { field.restore(saved && JSON.parse(saved.v)); } catch { /* an unreadable cut starts intact, as it does on load */ }
  const issue = field.issue(block);
  if (issue) throw new Error(issue);
  // the ground belongs to the world, the homesteads on it to its characters: none may be left hanging
  const { rows: members } = await db.query<{ id: string }>("select character_id as id from vm_members where world_id = $1", [world]);
  for (const { id } of members) if (builtOver(block, (await loadHomestead(db, id)).pieces.map(piecePoint))) throw new Error(BUILT_OVER);
  field.cut(block);
  const edits = field.snapshot();
  await db.query("insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v", [excavationKey(world), JSON.stringify(edits)]);

  const drops: [string, number][] = [];
  let spilled = false;
  for (const [id, n] of rockYield(rock)) {
    const { rows: [{ got }] } = await db.query<{ got: number }>("select vm_add_item($1, $2, least($3::int, vm_terrain_room($1, $2, false))) as got", [char, id, n]);
    if (got > 0) drops.push([id, got]);
    if (got < n) {
      spilled = true;
      await db.query("select vm_terrain_overflow(m, $3, $4::int) from vm_members m where m.character_id = $1 and m.world_id = $2 and m.left_at is null", [char, world, id, n - got]);
    }
  }
  const { rows: [after] } = await db.query<{ items: StackJson[] }>("select vm_items_json($1) as items", [char]);
  return { edits, items: after.items, drops, spilled };
}
