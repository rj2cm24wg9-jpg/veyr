/**
 * Visible HUD helper – corruption label, wire-ready.
 * Converts a corruption percentage into a human-readable string
 * for display on the in-game overlay.
 */

export function corruptionLabel(percent: number): string {
  const clamped = Math.max(0, Math.min(100, percent));
  const floored = Math.floor(clamped);

  if (floored === 0) {
    return "Uncorrupted";
  }
  if (floored >= 50) {
    return "Heavily corrupted";
  }
  return `Corruption ${floored}%`;
}
