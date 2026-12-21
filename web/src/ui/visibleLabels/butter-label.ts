/**
 * Visible HUD helper – butter label, wire-ready.
 * Returns a human-readable string describing pats of butter.
 */

/**
 * Format a butter-pat count for the visible HUD.
 * The raw value is floored before labelling.
 */
export function butterLabel(rawPats: number): string {
  const pats = Math.floor(rawPats);

  if (pats <= 0) {
    return "No butter";
  }

  if (pats === 1) {
    return "1 pat of butter";
  }

  return `${pats} pats of butter`;
}
