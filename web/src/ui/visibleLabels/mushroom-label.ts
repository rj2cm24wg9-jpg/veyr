/**
 * Visible HUD helper – mushroom count label, wire-ready.
 */

/**
 * Return a human-readable label for the given visible mushroom count.
 * The count is floored before evaluation.
 */
export function mushroomLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No mushrooms";
  }

  if (n === 1) {
    return "1 mushroom";
  }

  return `${n} mushrooms`;
}
