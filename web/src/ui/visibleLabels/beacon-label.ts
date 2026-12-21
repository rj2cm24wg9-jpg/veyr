/**
 * Visible HUD helper – beacon label, wire-ready.
 *
 * Produces a human-readable label describing a beacon's
 * current state for on-screen display.
 */

/**
 * Return a display label for a beacon.
 * @param lit   - whether the beacon is currently lit
 * @param metres - distance in metres (floored to integer, minimum 0)
 */
export function beaconLabel(lit: boolean, metres: number): string {
  if (!lit) {
    return "Beacon dark";
  }

  const floored = Math.max(0, Math.floor(metres));
  return `Beacon lit, ${floored}m`;
}
