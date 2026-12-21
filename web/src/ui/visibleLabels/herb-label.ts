/**
 * herb-label.ts
 * Visible HUD helper for herb count display, wire-ready.
 */

/**
 * Return a human-readable label for the given herb count.
 * The count is floored; values at or below zero yield "No herbs".
 */
export function herbLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No herbs";
  }

  if (n === 1) {
    return "1 herb";
  }

  return `${n} herbs`;
}
