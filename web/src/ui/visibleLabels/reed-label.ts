/**
 * Visible HUD helper – wire-ready.
 * Produces a human-readable label for the number of visible reeds.
 */

/**
 * Return a display label for the given reed count (floored to an integer).
 * Counts at or below zero yield "No reeds".
 */
export function reedLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No reeds";
  }

  if (n === 1) {
    return "1 reed";
  }

  return `${n} reeds`;
}
