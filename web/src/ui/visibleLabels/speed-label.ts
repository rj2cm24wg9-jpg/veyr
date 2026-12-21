// Visible HUD helper – wire-ready.

/**
 * Convert a speed in metres-per-second to a human-readable km/h label.
 * Negative values are clamped to zero.
 */
export function speedLabel(metresPerSecond: number): string {
  const clamped = Math.max(0, metresPerSecond);
  const kmh = Math.round(clamped * 3.6);
  return `${kmh} km/h`;
}
