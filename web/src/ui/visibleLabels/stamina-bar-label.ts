// Visible stamina HUD helper, wire-ready.

/**
 * Build a stamina bar label string like "30 / 60".
 * `current` is clamped to 0..max. If max <= 0 returns "0 / 0".
 */
export function staminaBarLabel(current: number, max: number): string {
  if (max <= 0) return "0 / 0";
  const clamped = Math.max(0, Math.min(current, max));
  return `${clamped} / ${max}`;
}

/**
 * Return stamina as a 0..1 fraction suitable for a progress bar.
 * If max <= 0 returns 0.
 */
export function staminaBarFraction(current: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(current / max, 1));
}
