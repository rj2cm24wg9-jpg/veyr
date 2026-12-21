// Visible HUD helper – 8-point compass label, wire-ready.

const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

/**
 * Return the 8-point compass label for the given heading in degrees.
 * 0 → N, 90 → E, etc.  Rounds to the nearest 45° and wraps negatives / ≥360.
 */
export function compassLabel(degrees: number): string {
  const normalized = ((degrees % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return POINTS[index];
}
