/**
 * Visible HUD helper for thistle counts, wire-ready.
 * Formats a floored thistle count into a human-readable label.
 */

/**
 * Return a display label for the given visible thistle count.
 * The count is floored to an integer before formatting.
 */
export function thistleLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No thistles";
  }

  if (n === 1) {
    return "1 thistle";
  }

  return `${n} thistles`;
}
