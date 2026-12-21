/**
 * Visible HUD helper – enchant level label, wire-ready.
 *
 * Converts a numeric enchant level into a human-readable
 * string suitable for display in the game UI overlay.
 */

/**
 * Return a visible label for the given enchant level.
 * The level is floored to an integer before evaluation.
 */
export function enchantLevelLabel(level: number): string {
  const floored = Math.floor(level);

  if (floored <= 0) {
    return "Not enchanted";
  }

  return `Enchanted +${floored}`;
}
