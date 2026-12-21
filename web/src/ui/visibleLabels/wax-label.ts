/**
 * Visible HUD helper – wax-label, wire-ready.
 * Formats a human-readable label for the current wax block count.
 */

/**
 * Return a display string describing the number of wax blocks.
 * The input is floored to an integer before formatting.
 */
export function waxLabel(blocks: number): string {
  const n = Math.floor(blocks);

  if (n <= 0) {
    return "No wax";
  }

  if (n === 1) {
    return "1 block of wax";
  }

  return `${n} blocks of wax`;
}
