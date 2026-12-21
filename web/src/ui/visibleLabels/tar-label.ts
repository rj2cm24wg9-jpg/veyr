/**
 * Visible HUD helper for tar quantity labels, wire-ready.
 */

/**
 * Return a human-readable label for the given number of tar pots.
 * The value is floored before formatting.
 */
export function tarLabel(pots: number): string {
  const floored = Math.floor(pots);

  if (floored <= 0) {
    return "No tar";
  }

  if (floored === 1) {
    return "1 pot of tar";
  }

  return `${floored} pots of tar`;
}
