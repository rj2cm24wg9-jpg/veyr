/**
 * Visible HUD helper for pottery count labels, wire-ready.
 * Formats a floored pot count into a human-readable string.
 */

/**
 * Return a display label for the given pottery count.
 * The value is floored before formatting.
 */
export function potteryLabel(pots: number): string {
  const count = Math.floor(pots);

  if (count <= 0) {
    return "No pottery";
  }

  if (count === 1) {
    return "1 pot";
  }

  return `${count} pots`;
}
