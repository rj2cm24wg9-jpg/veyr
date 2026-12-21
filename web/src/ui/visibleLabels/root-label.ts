/**
 * Visible HUD helper for displaying root counts, wire-ready.
 * Returns a human-readable label for the number of visible roots.
 */

/**
 * Build a display label for the given root count.
 * The count is floored before evaluation.
 */
export function rootLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No roots";
  }

  if (n === 1) {
    return "1 root";
  }

  return `${n} roots`;
}
