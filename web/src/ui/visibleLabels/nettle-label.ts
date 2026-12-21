/**
 * Visible HUD helper for nettle counts, wire-ready.
 */

/**
 * Return a human-readable label for the given nettle count.
 * The count is floored before evaluation.
 */
export function nettleLabel(count: number): string {
  const floored = Math.floor(count);

  if (floored <= 0) {
    return "No nettles";
  }

  if (floored === 1) {
    return "1 nettle";
  }

  return `${floored} nettles`;
}
