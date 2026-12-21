// Visible HUD helper – wire-ready arrow count label.

/**
 * Return a human-readable label for the number of visible arrows.
 *
 * - count <= 0  → "No arrows"
 * - count === 1 → "1 arrow"
 * - count > 1   → "<floor(count)> arrows"
 */
export function arrowCountLabel(count: number): string {
  if (count <= 0) return "No arrows";
  const n = Math.floor(count);
  if (n === 1) return "1 arrow";
  return `${n} arrows`;
}
