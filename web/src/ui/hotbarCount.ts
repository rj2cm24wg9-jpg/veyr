/** Stack badge for one hotbar slot. */

export type HotbarCount = {
  /** Visible "×N", or null when the slot should show no count. */
  text: string | null;
  /** The slot holds the last of a consumable. */
  last: boolean;
  /** Spoken after the item name. Empty when there is nothing extra to say. */
  phrase: string;
};

const NONE: HotbarCount = { text: null, last: false, phrase: "" };

/**
 * What the hotbar prints and says for a stack.
 * More than one always shows, for any kind. Exactly one consumable shows ×1
 * and is announced as the last one. A single weapon or tool stays blank.
 */
export function hotbarCount(slot: { kind: string; count: number }): HotbarCount {
  const n = slot.count;
  if (!Number.isFinite(n) || n < 1) return NONE;
  if (slot.kind === "consumable" && n === 1) return { text: "×1", last: true, phrase: ", the last one" };
  if (n > 1) return { text: `×${n}`, last: false, phrase: ` ×${n}` };
  return NONE;
}
