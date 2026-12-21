/**
 * Visible HUD helper – oak-label, wire-ready.
 * Produces a human-readable label for a count of visible oaks.
 */

/**
 * Return a display label for the given oak count.
 * The count is floored; values at or below zero yield "No oaks".
 */
export function oakLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No oaks";
  }

  if (n === 1) {
    return "1 oak";
  }

  return `${n} oaks`;
}
