/**
 * Visible HUD helper, wire-ready.
 * Formats a human-readable label for the amount of heather visible.
 */

/**
 * Return a display label for the given number of heather sprigs.
 * The count is floored before evaluation.
 */
export function heatherLabel(sprigs: number): string {
  const count = Math.floor(sprigs);

  if (count <= 0) {
    return "No heather";
  }

  if (count === 1) {
    return "1 sprig of heather";
  }

  return `${count} sprigs of heather`;
}
