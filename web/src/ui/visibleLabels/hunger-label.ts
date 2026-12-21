/**
 * Visible HUD helper – hunger label, wire-ready.
 *
 * Maps a hunger value (0–100, clamped) to a human-readable label.
 *   75+  → "Well fed"
 *   40+  → "Peckish"
 *   15+  → "Hungry"
 *   <15  → "Starving"
 */

export function hungerLabel(raw: number): string {
  const value = Math.max(0, Math.min(100, raw));

  if (value >= 75) return "Well fed";
  if (value >= 40) return "Peckish";
  if (value >= 15) return "Hungry";
  return "Starving";
}
