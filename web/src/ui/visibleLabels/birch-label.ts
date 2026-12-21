/**
 * Visible HUD helper – wire-ready.
 * Produces a human-readable label for a count of visible birch trees.
 */

/**
 * Return a formatted birch-count string.
 * The raw count is floored before evaluation.
 */
export function birchLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No birches";
  }

  if (n === 1) {
    return "1 birch";
  }

  return `${n} birches`;
}
