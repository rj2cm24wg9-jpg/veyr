/**
 * Visible HUD helper for clay quantity labels.
 * Wire-ready display string for the clay resource counter.
 */

/**
 * Return a human-readable label for the given amount of clay lumps.
 * The input is floored to an integer before formatting.
 */
export function clayLabel(lumps: number): string {
  const count = Math.floor(lumps);

  if (count <= 0) {
    return "No clay";
  }

  if (count === 1) {
    return "1 lump of clay";
  }

  return `${count} lumps of clay`;
}
