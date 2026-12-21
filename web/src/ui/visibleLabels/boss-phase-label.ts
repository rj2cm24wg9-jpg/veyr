/**
 * Visible HUD helper for boss encounter phase labels.
 * Returns a human-readable string describing the current boss phase.
 * Wire-ready for direct rendering in overlay UI.
 */

/**
 * Build a display label for the current boss phase.
 * The phase value is clamped to the range [1, total].
 * When the clamped phase reaches total, "Final phase" is returned.
 */
export function bossPhaseLabel(phase: number, total: number): string {
  const clamped = Math.max(1, Math.min(phase, total));

  if (clamped >= total) {
    return "Final phase";
  }

  return `Phase ${clamped} of ${total}`;
}
