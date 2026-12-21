/**
 * Visible HUD helper – soot label, wire-ready.
 * Formats a human-readable label for visible soot piles.
 */

/**
 * Return a display label describing the number of soot piles.
 * The input is floored to an integer before evaluation.
 */
export function sootLabel(piles: number): string {
  const n = Math.floor(piles);

  if (n <= 0) {
    return "No soot";
  }

  if (n === 1) {
    return "1 pile of soot";
  }

  return `${n} piles of soot`;
}
