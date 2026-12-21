/**
 * Visible HUD helper for firewood display, wire-ready.
 * Formats a floored log count into a human-readable label.
 */

/**
 * Return a visible label describing the player's firewood supply.
 * The raw count is floored before formatting.
 */
export function firewoodLabel(logs: number): string {
  const floored = Math.floor(logs);

  if (floored <= 0) {
    return "No firewood";
  }

  if (floored === 1) {
    return "1 log";
  }

  return `${floored} logs`;
}
