/**
 * Visible HUD helper for block damage labels, wire-ready.
 * Converts a block fraction into a human-readable damage label.
 */

/**
 * Return a visible label describing how much damage is blocked.
 *
 * @param fraction - damage block fraction (0 = none, 1 = all)
 */
export function blockLabel(fraction: number): string {
  if (fraction <= 0) {
    return "Cannot block";
  }

  if (fraction >= 1) {
    return "Blocks all damage";
  }

  const percent = Math.floor(fraction * 100);
  return `Blocks ${percent}% damage`;
}
