/**
 * pine-label.ts — visible HUD helper, wire-ready.
 * Formats a human-readable label for the number of visible pines.
 */

/**
 * Return a display label for the given pine count (floored to an integer).
 * At or below zero → "No pines", exactly one → "1 pine", else "N pines".
 */
export function pineLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No pines";
  }

  if (n === 1) {
    return "1 pine";
  }

  return `${n} pines`;
}
