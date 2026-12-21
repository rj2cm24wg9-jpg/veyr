/**
 * Visible HUD helper for shell counts, wire-ready.
 * Produces a human-readable label describing the number of visible shells.
 */

/**
 * Return a display label for the given shell count.
 * The count is floored to an integer before evaluation.
 */
export function shellLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No shells";
  }

  if (n === 1) {
    return "1 shell";
  }

  return `${n} shells`;
}
