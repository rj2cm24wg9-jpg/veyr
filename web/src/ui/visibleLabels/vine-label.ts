/**
 * Visible HUD helper – vine count label, wire-ready.
 * Formats a floored vine count into a human-readable string
 * for the on-screen heads-up display.
 */

/**
 * Return a display label for the given vine count.
 * The count is floored before evaluation.
 */
export function vineLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No vines";
  }

  if (n === 1) {
    return "1 vine";
  }

  return `${n} vines`;
}
