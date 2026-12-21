/**
 * Visible HUD helper for bracken frond counts, wire-ready.
 * Produces a human-readable label describing the number of
 * visible bracken fronds on screen.
 */

/**
 * Return a display label for the given bracken frond count.
 * The count is floored before evaluation.
 */
export function brackenLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No bracken";
  }

  if (n === 1) {
    return "1 bracken frond";
  }

  return `${n} bracken fronds`;
}
