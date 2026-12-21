/**
 * seed-label.ts — visible HUD helper, wire-ready.
 * Formats a human-readable label for the current seed count.
 */

/**
 * Return a display string for the given seed count (floored to an integer).
 * At or below zero → "No seeds"; one → "1 seed"; otherwise "N seeds".
 */
export function seedLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No seeds";
  }

  if (n === 1) {
    return "1 seed";
  }

  return `${n} seeds`;
}
