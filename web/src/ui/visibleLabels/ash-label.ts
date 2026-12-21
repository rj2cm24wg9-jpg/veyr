/**
 * Visible HUD helper for ash pile labels, wire-ready.
 * Returns a human-readable string describing the amount of visible ash.
 */

/**
 * Format a count of ash piles into a display label.
 * The input is floored to the nearest integer before formatting.
 */
export function ashLabel(piles: number): string {
  const count = Math.floor(piles);

  if (count <= 0) {
    return "No ash";
  }

  if (count === 1) {
    return "1 pile of ash";
  }

  return `${count} piles of ash`;
}
