/**
 * Visible HUD helper for fern count labels, wire-ready.
 */

/**
 * Return a human-readable label for the given visible fern count.
 * The count is floored before formatting.
 */
export function fernLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No ferns";
  }

  if (n === 1) {
    return "1 fern";
  }

  return `${n} ferns`;
}
