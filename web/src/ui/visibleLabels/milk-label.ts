/**
 * Visible HUD helper – milk label, wire-ready.
 * Formats a litres value into a human-readable milk quantity string.
 */

/**
 * Return a display-ready milk label for the given litre amount.
 * The value is floored before formatting.
 */
export function milkLabel(litres: number): string {
  const floored = Math.floor(litres);

  if (floored <= 0) {
    return "No milk";
  }

  if (floored === 1) {
    return "1 litre of milk";
  }

  return `${floored} litres of milk`;
}
