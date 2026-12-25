/** Visible reason when every chest slot already holds a stack. */
export const CHEST_FULL_TEXT = "Chest full";

/** How high one kind stacks in a chest. The realm refuses another at this count. */
export const CHEST_STACK_MAX = 99;

/**
 * True when the stored count has reached the slot limit (count >= limit).
 * A non-finite reading is not full, so a bad number does not lock the bag.
 */
export function chestFull(count: number, limit: number): boolean {
  if (!Number.isFinite(count) || !Number.isFinite(limit)) return false;
  return count >= limit;
}

/**
 * True when a full chest cannot take this kind.
 * A kind already stacked below the cap still fits: the realm stacks that
 * kind up to 99, so a full chest must not disable it. A kind that is not
 * there needs a free slot. A stack already at the cap is not room either.
 * A non-finite count is not a stack that can take more.
 * A free slot refuses nothing here.
 */
export function depositBlocked(full: boolean, stored?: number): boolean {
  if (!full) return false;
  if (typeof stored !== "number" || !Number.isFinite(stored) || stored <= 0) return true;
  return stored >= CHEST_STACK_MAX;
}

/**
 * Tail for a Store button's name. Empty when this deposit can still go in,
 * so the caller's busy wording stays where it is and this only adds ", chest full".
 */
export function depositLabelSuffix(blocked: boolean): string {
  return blocked ? ", chest full" : "";
}
