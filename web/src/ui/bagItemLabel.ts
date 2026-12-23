/** Bag grid button name: stack count, rarity and equipped are drawn
 *  (count badge, coloured border, "E"), so say them too. */
export function bagItemLabel(i: { name: string; count: number; equipped: boolean; rarity: string }): string {
  let label = i.name;
  if (i.count > 1) label += ` ×${i.count}`;
  if (i.rarity !== "common") label += `, ${i.rarity}`;
  if (i.equipped) label += ", equipped";
  return label;
}
