/**
 * Visible HUD helper – crit-chance label, wire-ready.
 *
 * Formats a crit-chance probability for on-screen display.
 */

/**
 * Return a formatted crit-chance label such as "Crit 50%".
 *
 * @param chance - raw probability in the 0..1 range (clamped if out of bounds)
 */
export function critChanceLabel(chance: number): string {
  const clamped = Math.min(1, Math.max(0, chance));
  const percent = Math.floor(clamped * 100);
  return `Crit ${percent}%`;
}
