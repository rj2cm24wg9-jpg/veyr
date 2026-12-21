/**
 * Visible HUD helper – dodge chance label, wire-ready.
 * Formats a 0‥1 dodge probability as a floored-percent string.
 */

/**
 * Return a display-ready dodge-chance label.
 * @param chance Raw dodge probability (clamped to 0‥1).
 */
export function dodgeChanceLabel(chance: number): string {
  const clamped = Math.min(1, Math.max(0, chance));
  const percent = Math.floor(clamped * 100);
  return `Dodge ${percent}%`;
}
