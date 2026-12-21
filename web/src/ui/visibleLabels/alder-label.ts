/**
 * alder-label.ts — visible HUD helper, wire-ready.
 * Produces a human-readable label for the number of visible alders.
 */

/**
 * Return a display label for the given alder count.
 * The count is floored before evaluation.
 */
export function alderLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No alders";
  }

  if (n === 1) {
    return "1 alder";
  }

  return `${n} alders`;
}
