/**
 * Visible HUD helper – linen bolt label, wire-ready.
 * Formats a human-readable linen quantity for the visible UI layer.
 */

/**
 * Return a display label for the given number of linen bolts.
 * The value is floored; zero or negative yields "No linen".
 */
export function linenLabel(bolts: number): string {
  const n = Math.floor(bolts);

  if (n <= 0) {
    return "No linen";
  }

  if (n === 1) {
    return "1 bolt of linen";
  }

  return `${n} bolts of linen`;
}
