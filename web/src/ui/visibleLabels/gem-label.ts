/**
 * gem-label.ts — visible HUD helper, wire-ready.
 * Produces a human-readable label for the player's gem count.
 */

/**
 * Return a display-friendly gem label for the given count.
 * The count is floored before evaluation.
 */
export function gemLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No gems";
  }

  if (n === 1) {
    return "1 gem";
  }

  return `${n} gems`;
}
