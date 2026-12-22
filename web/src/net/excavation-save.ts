import type { Query } from "./solo-db-port";
import type { StackJson } from "./realm.ts";
import { ORES } from "../game/data/mining.ts";
import { BLOCK_WIDTH, Excavation, type Block } from "../game/world/excavation.ts";
import { blockYield, oreAt } from "../game/world/excavationOre.ts";
import { STARTER_PATCH, starterProtection } from "../game/world/excavationProtection.ts";

const field = (world: string) => "excavation.v1." + world;
/** The same allowance vm_mine gives a seam: its reach and a little for the last step. */
const REACH = 3.3;
const flat = () => 0;
// Protection covers whole columns, all eight layers from the surface down, so the ground's height does not matter here.
const guarded = starterProtection(flat);

export async function loadExcavation(db: Query, world: string): Promise<unknown> {
  const { rows: [row] } = await db.query<{ v: string }>("select v from vm_solo_meta where k = $1", [field(world)]);
  try { return row ? JSON.parse(row.v) : undefined; } catch { return undefined; }
}

export type Dug = { items: StackJson[]; item: string; got: number; dropped: number };

/** Takes one block out of the starter cut and pays for it. Run in a transaction: the hole and its yield are saved together. */
export async function digExcavation(db: Query, char: string, world: string, block: Block): Promise<Dug> {
  await db.query("select vm_lock_char($1)", [char]);
  const { rows: [at] } = await db.query<{ x: number | null; z: number | null; zone: string; tier: number }>(
    `select m.x, m.z, m.zone, (select coalesce(max(d.tier), 0) from vm_items i join vm_item_defs d on d.id = i.def
       where i.character_id = m.character_id and i.equipped and d.slot = 'main' and d.moveset like '%pick%')::int as tier
     from vm_members m where m.world_id = $1 and m.character_id = $2 and m.left_at is null`, [world, char]);
  if (!at || at.zone !== "over" || at.x === null || at.z === null) throw new Error("Too far from the rock");
  const off = (p: number, i: number) => Math.max(i * BLOCK_WIDTH - p, 0, p - (i + 1) * BLOCK_WIDTH);
  if (Math.hypot(off(at.x, block[0]), off(at.z, block[1])) > REACH) throw new Error("Too far from the rock");
  const ore = oreAt(block);
  if (at.tier < ORES[ore].tier) throw new Error("Equip a stronger pick");
  const cut = new Excavation(flat, STARTER_PATCH, guarded);
  cut.restore(await loadExcavation(db, world));
  const issue = cut.issue(block);
  if (issue) throw new Error(issue);
  cut.cut(block);
  await db.query("insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v", [field(world), JSON.stringify(cut.snapshot())]);
  const [item, n] = blockYield(ore);
  const { rows: [{ got }] } = await db.query<{ got: number }>("select vm_add_item($1, $2, least($3::int, vm_terrain_room($1, $2, false))) as got", [char, item, n]);
  if (got < n) await db.query("select vm_terrain_overflow(m, $3, $4) from vm_members m where m.world_id = $1 and m.character_id = $2 and m.left_at is null", [world, char, item, n - got]);
  const { rows: [bag] } = await db.query<{ items: StackJson[] }>("select vm_items_json($1) as items", [char]);
  return { items: bag.items, item, got, dropped: n - got };
}
