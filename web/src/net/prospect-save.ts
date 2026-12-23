import type { Query } from "./solo-db-port";
import type { StackJson } from "./realm.ts";
import { Excavation } from "../game/world/excavation.ts";
import { STARTER_PATCH, starterProtection } from "../game/world/excavationProtection.ts";
import { listen, readStakes, STAKE_COST, STAKE_GAP, STAKE_TIER, STAKE_UNLOCK, stakeIssue, type Stake } from "../game/world/prospect.ts";
import { loadExcavation } from "./excavation-save.ts";

const field = (world: string) => "prospect.v1." + world;
const REACH = 2.5;
const flat = () => 0;
const guarded = starterProtection(flat);

async function ground(db: Query, world: string) {
  const cut = new Excavation(flat, STARTER_PATCH, guarded);
  cut.restore(await loadExcavation(db, world));
  return cut;
}

async function stakesOf(db: Query, world: string, cut: Excavation): Promise<Stake[]> {
  const { rows: [row] } = await db.query<{ v: string }>("select v from vm_solo_meta where k = $1", [field(world)]);
  try { return row ? readStakes(cut, JSON.parse(row.v)) : []; } catch { return []; }
}

const write = (db: Query, world: string, stakes: Stake[]) =>
  db.query("insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v", [field(world), JSON.stringify(stakes.map((s) => [s.x, s.z, s.pocket]))]);

const forged = async (db: Query, char: string) =>
  (await db.query<{ n: number }>("select coalesce((craft_counts ->> $2)::int, 0) as n from vm_characters where id = $1", [char, STAKE_UNLOCK])).rows[0]?.n > 0;

export type Prospect = { unlocked: boolean; stakes: Stake[] };
/** The stakes stand in the world for everyone who plays it; knowing how to set one is each character's own. */
export async function loadProspect(db: Query, char: string, world: string): Promise<Prospect> {
  return { unlocked: await forged(db, char), stakes: await stakesOf(db, world, await ground(db, world)) };
}

async function standing(db: Query, char: string, world: string) {
  await db.query("select vm_lock_char($1)", [char]);
  const { rows: [at] } = await db.query<{ x: number | null; z: number | null; zone: string; tier: number }>(
    `select m.x, m.z, m.zone, (select coalesce(max(d.tier), 0) from vm_items i join vm_item_defs d on d.id = i.def
       where i.character_id = m.character_id and i.equipped and d.slot = 'main' and d.moveset like '%pick%')::int as tier
     from vm_members m where m.world_id = $1 and m.character_id = $2 and m.left_at is null`, [world, char]);
  if (!at || at.zone !== "over" || at.x === null || at.z === null) throw new Error("Too far from the starter cut");
  return { x: at.x, z: at.z, tier: at.tier };
}

export type Planted = { items: StackJson[]; stakes: Stake[]; planted: Stake };
/** Hammers a stake in and hears its answer. Run in a transaction: the wood and the stake are one save. */
export async function plantStake(db: Query, char: string, world: string, x: number, z: number): Promise<Planted> {
  const at = await standing(db, char, world);
  if (!(await forged(db, char))) throw new Error("Forge a Copper Pick of your own first");
  if (at.tier < STAKE_TIER) throw new Error("Equip a Copper Pick or better");
  if (!(Math.hypot(at.x - x, at.z - z) <= REACH)) throw new Error("Too far away");
  const cut = await ground(db, world);
  const stakes = await stakesOf(db, world, cut);
  // two decimals, as saved: what the player reads now is what they read after a reload
  const px = Math.round(x * 100) / 100, pz = Math.round(z * 100) / 100;
  const issue = stakeIssue(cut, stakes, px, pz);
  if (issue) throw new Error(issue);
  await db.query("select vm_take_item($1, $2, $3)", [char, STAKE_COST.id, STAKE_COST.n]);
  const planted = { x: px, z: pz, pocket: listen(cut, px, pz, at.tier) };
  stakes.push(planted);
  await write(db, world, stakes);
  const { rows: [bag] } = await db.query<{ items: StackJson[] }>("select vm_items_json($1) as items", [char]);
  return { items: bag.items, stakes, planted };
}

/** Pulls up the stake standing here. The split wood is not worth keeping. */
export async function pullStake(db: Query, char: string, world: string, x: number, z: number): Promise<Stake[]> {
  const at = await standing(db, char, world);
  const stakes = await stakesOf(db, world, await ground(db, world));
  const i = stakes.findIndex((s) => Math.hypot(s.x - x, s.z - z) < STAKE_GAP / 2);
  if (i < 0) throw new Error("No stake stands there");
  if (Math.hypot(at.x - x, at.z - z) > REACH) throw new Error("Too far away");
  stakes.splice(i, 1);
  await write(db, world, stakes);
  return stakes;
}
