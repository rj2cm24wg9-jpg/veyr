import type { Query } from "./solo-db-port";
import type { StackJson } from "./realm";
import type { Earth, Change } from "../game/systems/earthworks";

async function read(db: Query, key: string) {
  const { rows } = await db.query<{ v: string }>("select v from vm_solo_meta where k = $1", [key]);
  return rows.length ? JSON.parse(rows[0].v) : undefined;
}

export async function loadEarth(db: Query, world: string, char: string): Promise<Earth> {
  const meta = await read(db, "earth.v1." + world);
  const soil = await read(db, "soil.v1." + world + "." + char) ?? 0;
  if (!Number.isSafeInteger(soil) || soil < 0 || (meta && (!Number.isSafeInteger(meta.revision)
      || meta.revision < 0 || !Array.isArray(meta.stoneCells)))) throw new Error("Invalid earthworks save");
  return { soil, revision: meta?.revision ?? 0, stoneCells: meta?.stoneCells ?? [] };
}

// Called inside the single-player save queue and a single PGlite transaction.
export async function commitEarth(db: Query, world: string, char: string, plan: () => Change | string) {
  await db.query("select vm_lock_char($1)", [char]);
  const before = await loadEarth(db, world, char);
  const change = plan();
  if (typeof change === "string") throw new Error(change);
  const { earth, removed, stoneDelta } = change;
  if (before.revision + 1 !== earth.revision) throw new Error("Terrain changed. Re-enter the world.");
  if (stoneDelta < 0) await db.query("select vm_take_item($1,'mat_stone',$2)", [char, -stoneDelta]);
  if (stoneDelta > 0) {
    const { rows } = await db.query<{ n: number }>("select vm_terrain_room($1,'mat_stone',false) n", [char]);
    if (rows[0].n < stoneDelta) throw new Error("Backpack full");
    const result = await db.query<{ n: number }>("select vm_put_item($1,'mat_stone',$2) n", [char, stoneDelta]);
    if (result.rows[0].n !== stoneDelta) throw new Error("Stone recovery failed");
  }
  const write = (k: string, v: unknown) => db.query("insert into vm_solo_meta (k,v) values ($1,$2) on conflict (k) do update set v=excluded.v", [k, JSON.stringify(v)]);
  await write("excavation.v1." + world, removed);
  await write("earth.v1." + world, { revision: earth.revision, stoneCells: earth.stoneCells });
  await write("soil.v1." + world + "." + char, earth.soil);
  const bag = await db.query<{ items: StackJson[] }>("select vm_items_json($1) items", [char]);
  return { change, items: bag.rows[0].items };
}
