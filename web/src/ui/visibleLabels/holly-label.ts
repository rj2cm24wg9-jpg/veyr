/**
 * Visible HUD helper for holly count labels, wire-ready.
 */

/**
 * Return a human-readable label for the given number of visible hollies.
 * The count is floored before evaluation.
 */
export function hollyLabel(count: number): string {
  const floored = Math.floor(count);

  if (floored <= 0) {
    return "No hollies";
  }

  if (floored === 1) {
    return "1 holly";
  }

  return `${floored} hollies`;
}
