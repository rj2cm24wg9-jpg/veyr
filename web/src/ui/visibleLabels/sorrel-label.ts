/**
 * Visible HUD helper for sorrel leaf counts, wire-ready.
 * Returns a human-readable label describing the number of
 * sorrel leaves currently visible on screen.
 */

/**
 * Build a display label for the given sorrel leaf count.
 * The count is floored to the nearest integer before formatting.
 */
export function sorrelLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No sorrel";
  }

  if (n === 1) {
    return "1 sorrel leaf";
  }

  return `${n} sorrel leaves`;
}
