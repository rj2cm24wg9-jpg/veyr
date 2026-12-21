/**
 * Visible HUD helper – reputation label, wire-ready.
 * Maps a rounded reputation value to a human-readable tier name.
 */

function tierName(value: number): string {
  if (value >= 50) return "Honoured";
  if (value >= 10) return "Trusted";
  if (value >= -9) return "Neutral";
  if (value >= -49) return "Distrusted";
  return "Reviled";
}

export function reputationLabel(value: number): string {
  return `${tierName(value)} (${value})`;
}
