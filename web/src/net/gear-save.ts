import type { Query } from "./solo-db-port";
import type { StackJson } from "./realm.ts";

/**
 * Takes one worn or held item off in the single-player save. The realm's own vm_equip only ever swaps one item for
 * another, so this sets the flag here, inside one locked transaction. The item itself stays in the bag.
 */
export async function unequipItem(db: Query, char: string, uid: string) {
  await db.query("select vm_lock_char($1)", [char]);
  await db.query("update vm_items set equipped = false where character_id = $1::uuid and uid = $2", [char, uid]);
  const { rows: [after] } = await db.query<{ items: StackJson[] }>("select vm_items_json($1) as items", [char]);
  return { items: after.items };
}
