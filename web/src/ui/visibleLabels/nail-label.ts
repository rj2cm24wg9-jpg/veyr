/**
 * Visible HUD helper for nail counts, wire-ready.
 * Formats a floored nail count into a human-readable label.
 */

/**
 * Return a display label for the given nail count.
 * The count is floored to an integer before formatting.
 */
export function nailLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No nails";
  }

  if (n === 1) {
    return "1 nail";
  }

  return `${n} nails`;
}
