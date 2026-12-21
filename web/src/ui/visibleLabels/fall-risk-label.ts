/**
 * Visible HUD helper – fall-risk label, wire-ready.
 * Returns a human-readable severity string for a given drop distance.
 */

export function fallRiskLabel(metres: number): string {
  if (metres < 3) {
    return "Safe drop";
  }
  if (metres < 8) {
    return "Risky drop";
  }
  if (metres < 15) {
    return "Dangerous drop";
  }
  return "Deadly drop";
}
