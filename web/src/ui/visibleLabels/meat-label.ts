/**
 * Visible HUD helper – meat label, wire-ready.
 * Produces a human-readable label for a given number of meat cuts.
 */

/**
 * Return a display label describing the number of meat cuts.
 * The input is floored to the nearest integer before evaluation.
 */
export function meatLabel(cuts: number): string {
  const n = Math.floor(cuts);

  if (n <= 0) {
    return "No meat";
  }

  if (n === 1) {
    return "1 cut of meat";
  }

  return `${n} cuts of meat`;
}
