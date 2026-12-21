/**
 * Visible HUD helper for party size display, wire-ready.
 * Formats the current / max party count into a readable label.
 */

/**
 * Return a visible party-size label.
 * If current >= max the party is full; otherwise show "Party C/M" (both floored).
 */
export function partySizeLabel(current: number, max: number): string {
  if (current >= max) {
    return "Party full";
  }
  return `Party ${Math.floor(current)}/${Math.floor(max)}`;
}
