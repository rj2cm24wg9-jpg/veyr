/**
 * Visible HUD helper – stealth detection label, wire-ready.
 *
 * Maps a numeric detection level (0‥1+) to a human-readable
 * stealth status string for on-screen display.
 */

export function stealthLabel(detection: number): string {
  if (detection < 0.5) {
    return "Hidden";
  }
  if (detection < 1) {
    return "Suspected";
  }
  return "Spotted";
}
