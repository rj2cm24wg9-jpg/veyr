/** Visible reason when every chest slot already holds a stack. */
export const CHEST_FULL_TEXT = "Chest full";

/**
 * True when the stored count has reached the slot limit (count >= limit).
 * A non-finite reading is not full, so a bad number does not lock the bag.
 */
export function chestFull(count: number, limit: number): boolean {
  if (!Number.isFinite(count) || !Number.isFinite(limit)) return false;
  return count >= limit;
}

/**
 * Tail for a Store button's name. Empty while a slot is free, so the
 * caller's busy wording stays where it is and this only adds ", chest full".
 */
export function depositLabelSuffix(full: boolean): string {
  return full ? ", chest full" : "";
}
