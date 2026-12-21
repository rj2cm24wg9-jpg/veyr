/**
 * Visible HUD helper – threat level label, wire-ready.
 * Maps a numeric threat level to a human-readable string
 * for on-screen display.
 */

/**
 * Return a visible threat label for the given level (floored to integer).
 */
export function threatLabel(level: number): string {
  const floored = Math.floor(level);

  if (floored <= 0) {
    return "Safe";
  }
  if (floored <= 2) {
    return "Low threat";
  }
  if (floored <= 4) {
    return "Dangerous";
  }
  return "Deadly";
}
