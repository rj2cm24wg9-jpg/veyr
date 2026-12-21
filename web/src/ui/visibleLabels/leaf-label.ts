/**
 * leaf-label.ts — visible HUD helper, wire-ready.
 * Produces a human-readable label for the number of visible leaves.
 */

/**
 * Return a formatted leaf-count label.
 * The raw count is floored before evaluation.
 */
export function leafLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No leaves";
  }

  if (n === 1) {
    return "1 leaf";
  }

  return `${n} leaves`;
}
