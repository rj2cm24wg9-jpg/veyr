/**
 * Hover text for one pack pocket.
 * The pocket shows the item and, above one, a count. Equipped and a last
 * consumable are state on the data. The title names the item, the count,
 * and that state. Common rarity is already the unmarked case, so it is left off.
 */
export function packSlotTitle(item: {
  name: string;
  count: number;
  equipped?: boolean;
  kind?: string;
  rarity?: string;
}): string {
  const n = item.count;
  const countable = Number.isFinite(n) && n >= 1;
  let title = item.name;
  if (countable) title += ` ×${n}`;
  if (item.kind === "consumable" && n === 1) title += " — last one";
  if (item.rarity && item.rarity !== "common") title += `, ${item.rarity}`;
  if (item.equipped) title += ", equipped";
  return title;
}
