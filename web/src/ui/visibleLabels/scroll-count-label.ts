/**
 * Visible HUD helper for scroll count labels, wire-ready.
 */

/**
 * Return a human-readable label for the given visible scroll count.
 * The count is floored before formatting.
 */
export function scrollCountLabel(count: number): string {
  const floored = Math.floor(count);

  if (floored <= 0) {
    return "No scrolls";
  }

  if (floored === 1) {
    return "1 scroll";
  }

  return `${floored} scrolls`;
}
