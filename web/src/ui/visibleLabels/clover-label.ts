/**
 * Visible HUD helper for clover patch counts, wire-ready.
 * Returns a human-readable label describing the number of
 * visible clover patches on the current map tile.
 */

/**
 * Build a display label for the given clover patch count.
 * The count is floored before formatting.
 */
export function cloverLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No clover";
  }

  if (n === 1) {
    return "1 clover patch";
  }

  return `${n} clover patches`;
}
