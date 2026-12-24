/** Recovery above this clears the spent ember bar. Zero, so only a fully spent pool (ember <= 0) is spent. */
export const EMBER_SPENT_CLEAR = 0;

/** HUD-only. A pool with no maximum is never spent, and any ember above the clear line is back to normal. */
export function emberSpent(v: number, max: number): boolean {
  if (max <= 0) return false;
  return v <= EMBER_SPENT_CLEAR;
}
