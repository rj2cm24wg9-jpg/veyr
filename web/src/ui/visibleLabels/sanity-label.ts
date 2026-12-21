/**
 * Visible HUD helper for sanity status labels, wire-ready.
 * Returns a human-readable string describing the player's mental state
 * based on current and maximum sanity values.
 */

export function sanityLabel(current: number, max: number): string {
  if (max <= 0 || current >= max) {
    return "Mind steady";
  }

  if (current <= 0) {
    return "Madness";
  }

  const percent = Math.floor((current / max) * 100);

  if (percent <= 20) {
    return "Mind fraying";
  }

  return `Sanity ${percent}%`;
}
