/**
 * Visible HUD helper – berry count label, wire-ready.
 * Formats a floored berry count into a human-readable string
 * suitable for on-screen display.
 */

/**
 * Return a display label for the given berry count.
 * The count is floored before evaluation.
 */
export function berryLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No berries";
  }

  if (n === 1) {
    return "1 berry";
  }

  return `${n} berries`;
}
