// Visible HUD helper – wire-ready durability label.

/**
 * Return a human-readable durability string.
 *
 * Percentage is floored and clamped to 0–100.
 * Returns "Broken" when current <= 0 or max <= 0.
 */
export function durabilityLabel(current: number, max: number): string {
  if (current <= 0 || max <= 0) {
    return "Broken";
  }

  const pct = Math.min(Math.floor((current / max) * 100), 100);
  return `${pct}%`;
}
