/**
 * Visible HUD helper – flint label, wire-ready.
 * Returns a human-readable string describing the player's flint count.
 */

/**
 * Build a display label for the current flint amount.
 * The raw value is floored before formatting.
 */
export function flintLabel(pieces: number): string {
  const count = Math.floor(pieces);

  if (count <= 0) {
    return "No flint";
  }

  if (count === 1) {
    return "1 piece of flint";
  }

  return `${count} pieces of flint`;
}
