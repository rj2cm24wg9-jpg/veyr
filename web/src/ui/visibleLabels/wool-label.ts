/**
 * Visible HUD helper for wool bale counts, wire-ready.
 */

/**
 * Return a human-readable wool label for the given bale count.
 * The value is floored before formatting.
 */
export function woolLabel(bales: number): string {
  const n = Math.floor(bales);

  if (n <= 0) {
    return "No wool";
  }

  if (n === 1) {
    return "1 bale of wool";
  }

  return `${n} bales of wool`;
}
