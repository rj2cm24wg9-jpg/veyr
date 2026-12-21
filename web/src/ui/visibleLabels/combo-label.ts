/**
 * combo-label — visible HUD helper, wire-ready.
 *
 * Produces a human-readable combo string for the on-screen
 * hit-counter label. Hits are floored to the nearest integer.
 * Returns an empty string when the floored count is below 2.
 */

/**
 * Return a displayable combo label for the given hit count.
 */
export function comboLabel(hits: number): string {
  const floored = Math.floor(hits);

  if (floored < 2) {
    return "";
  }

  return `${floored} hit combo`;
}
