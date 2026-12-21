/**
 * Visible HUD helper for breath status, wire-ready.
 * Returns a human-readable label describing the player's current breath level.
 */

/**
 * Produce a visible breath label from the current and maximum breath values.
 */
export function breathLabel(current: number, max: number): string {
  if (max <= 0 || current >= max) {
    return "Breath full";
  }

  if (current <= 0) {
    return "Drowning";
  }

  const percent = Math.floor((current / max) * 100);

  if (percent <= 20) {
    return "Breath low";
  }

  return `Breath ${percent}%`;
}
