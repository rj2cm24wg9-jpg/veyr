/**
 * Visible HUD helper for rune charge labels, wire-ready.
 * Formats a human-readable string describing the current
 * charge state of a rune for on-screen display.
 */

/**
 * Build a visible rune-charge label.
 * @param current - raw current charge count
 * @param max - raw maximum charge count
 * @returns formatted label string
 */
export function runeChargeLabel(current: number, max: number): string {
  const m = Math.max(1, Math.floor(max));
  const c = Math.max(0, Math.min(m, Math.floor(current)));

  if (c === 0) {
    return "Rune spent";
  }

  return `Rune ${c}/${m} charges`;
}
