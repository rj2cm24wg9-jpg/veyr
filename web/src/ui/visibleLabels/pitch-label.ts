/**
 * pitch-label — visible HUD helper, wire-ready.
 * Formats a pitch-pot count into a human-readable label.
 */

/**
 * Return a visible label describing the number of pots of pitch.
 * The raw value is floored before evaluation.
 */
export function pitchLabel(pots: number): string {
  const n = Math.floor(pots);

  if (n <= 0) {
    return "No pitch";
  }

  if (n === 1) {
    return "1 pot of pitch";
  }

  return `${n} pots of pitch`;
}
