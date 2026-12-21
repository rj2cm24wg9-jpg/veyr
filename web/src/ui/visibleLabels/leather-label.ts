/**
 * Visible HUD helper for leather quantity labels.
 * Wire-ready display string for the leather resource.
 */

/**
 * Return a human-readable label for the given number of leather hides.
 * The value is floored before formatting.
 */
export function leatherLabel(hides: number): string {
  const floored = Math.floor(hides);

  if (floored <= 0) {
    return "No leather";
  }

  if (floored === 1) {
    return "1 hide of leather";
  }

  return `${floored} hides of leather`;
}
