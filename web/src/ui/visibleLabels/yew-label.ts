/**
 * Visible HUD helper for yew tree counts, wire-ready.
 * Produces a human-readable label for the number of visible yews.
 */

/**
 * Return a display label for the given yew count.
 * The count is floored; values at or below zero yield "No yews".
 */
export function yewLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No yews";
  }

  if (n === 1) {
    return "1 yew";
  }

  return `${n} yews`;
}
