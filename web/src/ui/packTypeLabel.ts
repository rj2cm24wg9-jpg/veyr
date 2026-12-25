/**
 * Type word for one backpack hover card.
 * The detail pane names every kind. The card listed damage, defence and
 * food and left the type off. These words match that pane.
 */
const TYPE_LABEL: Record<string, string> = {
  weapon: "Weapon",
  armour: "Armour",
  consumable: "Consumable",
  mat: "Material",
  key: "Quest item",
  trinket: "Trinket",
  coin: "Currency",
};

/**
 * Visible type for a pack card.
 * A blank kind draws nothing, so the card does not grow an empty row.
 * An unknown kind stays readable as given, the same fallback the detail uses.
 */
export function packTypeLabel(kind: string): string {
  if (!kind) return "";
  return TYPE_LABEL[kind] ?? kind;
}
