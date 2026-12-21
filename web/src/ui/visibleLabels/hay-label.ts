/**
 * Visible HUD helper for hay bale labels, wire-ready.
 */

/**
 * Return a human-readable label for the given number of hay bales.
 * The value is floored before formatting.
 */
export function hayLabel(bales: number): string {
  const n = Math.floor(bales);

  if (n <= 0) {
    return "No hay";
  }

  if (n === 1) {
    return "1 bale of hay";
  }

  return `${n} bales of hay`;
}
