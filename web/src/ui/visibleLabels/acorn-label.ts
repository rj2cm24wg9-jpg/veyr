/**
 * Visible HUD helper — wire-ready.
 * Produces a human-readable label for a visible acorn count.
 */

/**
 * Return a display label for the given acorn count.
 * The count is floored to an integer before formatting.
 */
export function acornLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No acorns";
  }

  if (n === 1) {
    return "1 acorn";
  }

  return `${n} acorns`;
}
