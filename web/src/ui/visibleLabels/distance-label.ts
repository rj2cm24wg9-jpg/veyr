/**
 * Visible HUD helper – formats a distance in metres for on-screen display.
 * Wire-ready: pure function, no side-effects.
 */

/**
 * Format a distance value as a human-readable label.
 *
 * - Negative values are clamped to 0.
 * - Under 1 000 m → rounded integer with "m" suffix, e.g. "42 m".
 * - 1 000 m and above → one-decimal km with "km" suffix, e.g. "1.2 km".
 */
export function distanceLabel(metres: number): string {
  const clamped = Math.max(0, metres);

  if (clamped < 1000) {
    return `${Math.round(clamped)} m`;
  }

  return `${(clamped / 1000).toFixed(1)} km`;
}
