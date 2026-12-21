/**
 * Visible HUD helper – wire-ready.
 * Builds a loot-prompt label such as "[E] Take Rope ×3".
 */

export function lootPromptLabel(
  itemName: string,
  qty: number,
  key: string = "E",
): string {
  if (!itemName) return "";
  const suffix = qty > 1 ? ` ×${qty}` : "";
  return `[${key}] Take ${itemName}${suffix}`;
}
