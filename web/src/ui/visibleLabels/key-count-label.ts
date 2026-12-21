/**
 * Visible HUD helper for key-count labels, wire-ready.
 * Formats a floored numeric count into a human-readable
 * key summary string for on-screen display.
 */

/**
 * Return a human-readable label for the given key count.
 * The count is floored before formatting.
 */
export function keyCountLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No keys";
  }

  if (n === 1) {
    return "1 key";
  }

  return `${n} keys`;
}
