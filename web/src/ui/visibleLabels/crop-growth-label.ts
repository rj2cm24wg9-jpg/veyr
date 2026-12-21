/**
 * Visible HUD helper for crop growth labels, wire-ready.
 * Displays current crop growth percentage or a ready indicator.
 */

/**
 * Return a human-readable crop growth label.
 * @param percent - raw growth percentage, clamped to 0..100 and floored.
 */
export function cropGrowthLabel(percent: number): string {
  const clamped = Math.max(0, Math.min(100, percent));
  const floored = Math.floor(clamped);

  if (floored >= 100) {
    return "Crop ready";
  }

  return `Crop ${floored}% grown`;
}
