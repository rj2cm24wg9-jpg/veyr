/**
 * Visible HUD helper for spruce count labels, wire-ready.
 */

/**
 * Return a human-readable label for the given visible spruce count.
 * The count is floored before evaluation.
 */
export function spruceLabel(count: number): string {
  const floored = Math.floor(count);

  if (floored <= 0) {
    return "No spruces";
  }

  if (floored === 1) {
    return "1 spruce";
  }

  return `${floored} spruces`;
}
