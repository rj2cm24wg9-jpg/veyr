// Visible HUD helper – XP progress label, wire-ready.

/**
 * Build a human-readable XP progress string.
 *
 * `current` is clamped to the range 0 … `needed` so the label never
 * shows impossible values.  Percentage is rounded to the nearest integer.
 */
export function xpProgressLabel(
  level: number,
  current: number,
  needed: number,
): string {
  const clamped = Math.max(0, Math.min(current, needed));
  const percent = needed === 0 ? 100 : Math.round((clamped / needed) * 100);
  return `Level ${level} \u2014 ${clamped} / ${needed} XP (${percent}%)`;
}
