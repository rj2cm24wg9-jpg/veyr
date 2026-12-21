// Visible HUD helper, wire-ready.

/**
 * Format a countdown value as m:ss.
 * Negative values are clamped to 0; fractional seconds are floored.
 */
export function countdownLabel(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
