/** Visible chip when salvage returns no materials. */
export const SALVAGE_EMPTY_TEXT = "Nothing comes back";

/**
 * Guidance for an empty salvage return list.
 * Half of each cost, rounded down, drops a cost of 1, so a piece
 * priced entirely in ones (a torch post) lists no returns.
 * Placing, or a salvage that returns something, stays "".
 * A non-finite count is not an empty list.
 */
export function salvageEmptyText(removing: boolean, returns: number): string {
  if (!removing) return "";
  if (!Number.isFinite(returns) || returns > 0) return "";
  return SALVAGE_EMPTY_TEXT;
}
