/**
 * Visible HUD helper – wire-ready.
 * Produces a human-readable label for a count of visible willows.
 */

/**
 * Return a display label for the given willow count.
 * The count is floored before evaluation.
 */
export function willowLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No willows";
  }

  if (n === 1) {
    return "1 willow";
  }

  return `${n} willows`;
}
