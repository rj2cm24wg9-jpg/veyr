/** What X does on the open crafting card. Menu face buttons are fixed in
 *  padMenu: X presses the detail button, A presses the focused control,
 *  B leaves. Rebinding play actions does not move those. */
export type CraftPadAct = "craft" | "equip" | "wear" | "upgrade" | "none";

/**
 * Controller line for the crafting card. Empty when the player is not on
 * a controller, so a keyboard or a phone keeps the card as it was.
 * Quantity is only named when there is more than one to make. Y steps it from anywhere on the card.
 */
export function craftPadGuide(pad: boolean, act: CraftPadAct, quantity: boolean): string {
  if (!pad) return "";
  const parts: string[] = [];
  if (act === "craft") parts.push("X crafts");
  else if (act === "equip") parts.push("X equips");
  else if (act === "wear") parts.push("X wears it");
  else if (act === "upgrade") parts.push("X upgrades");
  if (quantity && act === "craft") parts.push("Y adds one more");
  parts.push("B goes back");
  return `${parts.join(". ")}.`;
}
