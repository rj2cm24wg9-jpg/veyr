/**
 * Visible HUD helper for twig counts, wire-ready.
 * Returns a human-readable label for the number of visible twigs.
 */

/**
 * Build a display label for the given twig count.
 * The count is floored to an integer before evaluation.
 */
export function twigLabel(count: number): string {
  const floored = Math.floor(count);

  if (floored <= 0) {
    return "No twigs";
  }

  if (floored === 1) {
    return "1 twig";
  }

  return `${floored} twigs`;
}
