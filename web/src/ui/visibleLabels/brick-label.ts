/**
 * Visible HUD helper for brick count labels, wire-ready.
 */

/**
 * Return a human-readable label for the given visible brick count.
 * The count is floored before evaluation.
 */
export function brickLabel(count: number): string {
  const floored = Math.floor(count);

  if (floored <= 0) {
    return "No bricks";
  }

  if (floored === 1) {
    return "1 brick";
  }

  return `${floored} bricks`;
}
