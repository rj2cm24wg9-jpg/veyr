/**
 * Visible HUD helper – chestnut count label, wire-ready.
 * Formats a floored chestnut count into a human-readable string
 * for on-screen display.
 */

export function chestnutLabel(count: number): string {
  const floored = Math.floor(count);

  if (floored <= 0) {
    return "No chestnuts";
  }

  if (floored === 1) {
    return "1 chestnut";
  }

  return `${floored} chestnuts`;
}
