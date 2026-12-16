import type { Transaction } from "@electric-sql/pglite";
import { isRawFood } from "../game/systems/hunger.ts";
import type { StackJson } from "./realm.ts";

type Query = Pick<Transaction, "query">;

/**
 * SURVIVAL-01: eat one raw or gathered food from the bag, in the single-player save. Meals go through
 * vm_use like any consumable; raw food is a material that vm_use leaves alone, so it is taken here with
 * the save's own vm_take_item, inside one locked transaction: one call removes exactly one, or fails.
 */
export async function eatRawFood(db: Query, char: string, id: string, uid?: string) {
  if (!isRawFood(id)) throw new Error("That is not something to eat raw.");
  await db.query("select vm_lock_char($1)", [char]);
  const { rows: [took] } = await db.query<{ ok: boolean }>("select vm_take_item($1, $2, 1, $3) as ok", [char, id, uid ?? null]);
  if (!took?.ok) throw new Error("You do not have that.");
  const { rows: [after] } = await db.query<{ items: StackJson[] }>("select vm_items_json($1) as items", [char]);
  return { items: after.items, eaten: id };
}
