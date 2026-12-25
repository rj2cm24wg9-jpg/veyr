/** Accessible name and tooltip for the first-loop action button.
 * The button still prints "Open crafting", "Put it on" or "Equip it".
 * This names that action, and the piece when the card or the bag already knows it.
 * Craft reads the made item from a "Make a …" title. Wear and equip use the
 * spare armour or the sheathed weapon, and ignore the other piece. */
export function firstLoopActLabel(step: {
  act: "craft" | "wear" | "equip";
  title: string;
  /** armour still in the bag */
  wear?: string | null;
  /** weapon in the bag while the hands are empty */
  equip?: string | null;
}): string {
  if (step.act === "craft") {
    const made = /^Make a\s+(.+)$/.exec(step.title.trim())?.[1].trim() ?? "";
    return made ? `Open crafting to make a ${made}` : "Open crafting";
  }
  const name = (step.act === "wear" ? step.wear : step.equip)?.trim() ?? "";
  if (step.act === "wear") return name ? `Put on ${name}` : "Put it on";
  return name ? `Equip ${name}` : "Equip it";
}
