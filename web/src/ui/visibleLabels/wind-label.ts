/**
 * Visible HUD helper – wind speed label, wire-ready.
 * Converts a numeric wind speed into a human-readable category
 * suitable for on-screen display.
 */

export function windLabel(speed: number): string {
  if (speed < 1) {
    return "Calm";
  }
  if (speed < 3) {
    return "Light breeze";
  }
  if (speed < 7) {
    return "Fresh wind";
  }
  if (speed < 12) {
    return "Strong wind";
  }
  return "Gale";
}
