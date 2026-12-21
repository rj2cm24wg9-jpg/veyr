/**
 * Visible HUD helper – flour label, wire-ready.
 * Returns a human-readable string describing the amount of flour.
 */

export function flourLabel(sacks: number): string {
  const floored = Math.floor(sacks);

  if (floored <= 0) {
    return "No flour";
  }

  if (floored === 1) {
    return "1 sack of flour";
  }

  return `${floored} sacks of flour`;
}
