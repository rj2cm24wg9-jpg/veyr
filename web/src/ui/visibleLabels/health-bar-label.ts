/**
 * Visible HUD helper – wire-ready, pure functions.
 */

/** Format a health label like "72 / 100", clamping current to [0, max]. */
export function healthBarLabel(current: number, max: number): string {
  if (max <= 0) return "0 / 0";
  const clamped = Math.max(0, Math.min(current, max));
  return `${clamped} / ${max}`;
}

/** Return health as a 0..1 fraction, clamping to that range. */
export function healthBarFraction(current: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(current / max, 1));
}
