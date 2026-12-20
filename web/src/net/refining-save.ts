import type { Transaction } from "@electric-sql/pglite";
import type { StackJson } from "./realm.ts";

export const isRefiningCraft = (id: unknown) => id === "recipe_steel" || id === "recipe_steel_dagger";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readRefiningIntent(raw: string | null): { request: string; nextCrafts: number } | undefined {
  if (!raw) return;
  try {
    const v = JSON.parse(raw);
    if (typeof v?.request === "string" && UUID.test(v.request) && Number.isSafeInteger(v.nextCrafts) && v.nextCrafts > 0)
      return { request: v.request, nextCrafts: v.nextCrafts };
  } catch { /* no valid pending intent */ }
}

type CraftResult = { items: StackJson[]; made: string; crafts: number };

export async function refineOnce(
  tx: Pick<Transaction, "query">,
  args: Record<string, unknown>,
  request: string,
  craft: () => Promise<CraftResult>,
) {
  const { p_player, p_secret, p_char, p_world, p_recipe } = args;
  if (!isRefiningCraft(p_recipe) || !UUID.test(request)) throw new Error("Invalid refining request.");
  const key = `refining.v1.${p_char}.${request}`;
  const intent = JSON.stringify([p_world, p_recipe]);
  await tx.query("select vm_own_char($1,$2,$3)", [p_player, p_secret, p_char]);
  await tx.query("select vm_lock_char($1)", [p_char]);
  const { rows: [prior] } = await tx.query<{ v: string }>("select v from vm_solo_meta where k = $1", [key]);
  if (prior) {
    const { intent: savedIntent, made } = JSON.parse(prior.v) as { intent: string; made: string };
    if (savedIntent !== intent) throw new Error("Refining request already used.");
    const { rows: [bag] } = await tx.query<Pick<CraftResult, "items" | "crafts">>(
      "select vm_items_json(id) as items, crafts from vm_characters where id = $1", [p_char],
    );
    return { ...bag, made };
  }
  const result = await craft();
  await tx.query("insert into vm_solo_meta (k, v) values ($1,$2)", [key, JSON.stringify({ intent, made: result.made })]);
  return result;
}
