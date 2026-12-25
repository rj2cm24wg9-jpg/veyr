import { hotbarCount } from "./hotbarCount.ts";

/**
 * Tooltip for one backpack pocket button.
 * The pocket draws the item and, above one, a count. Equipped and a last
 * consumable are state on the item. The title names the item, the count,
 * and that state. An empty pocket says so. Common rarity is the unmarked
 * case, so it is left off.
 */
export function pocketButtonTitle(item: {
  name: string;
  count: number;
  equipped?: boolean;
  kind?: string;
  rarity?: string;
} | null | undefined): string {
  if (!item) return "Empty pocket";
  const n = item.count;
  const countable = Number.isFinite(n) && n >= 1;
  let title = item.name;
  if (countable) title += ` ×${n}`;
  if (hotbarCount({ kind: item.kind ?? "", count: n }).last) title += " \u2014 last one";
  if (item.rarity && item.rarity !== "common") title += `, ${item.rarity}`;
  if (item.equipped) title += ", equipped";
  return title;
}
