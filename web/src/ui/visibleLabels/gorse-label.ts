/**
 * Visible HUD helper, wire-ready.
 * Produces a human-readable label for a gorse bush count.
 */

/**
 * Return a display label for the given gorse count.
 * The count is floored to an integer before evaluation.
 */
export function gorseLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No gorse";
  }

  if (n === 1) {
    return "1 gorse bush";
  }

  return `${n} gorse bushes`;
}
