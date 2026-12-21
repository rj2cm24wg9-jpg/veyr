/**
 * Visible HUD helper for tallow block counts, wire-ready.
 * Returns a human-readable label describing the current tallow amount.
 */

/**
 * Produce a display label for the given number of tallow blocks.
 * The value is floored before evaluation.
 *
 * @param blocks - raw (possibly fractional) block count
 * @returns formatted tallow label string
 */
export function tallowLabel(blocks: number): string {
  const floored = Math.floor(blocks);

  if (floored <= 0) {
    return "No tallow";
  }

  if (floored === 1) {
    return "1 block of tallow";
  }

  return `${floored} blocks of tallow`;
}
