/**
 * Visible HUD helper, wire-ready.
 * Produces a human-readable forge temperature label.
 */

/**
 * Return a forge label for the given temperature in celsius.
 * Values at or below zero yield "Forge cold".
 * Positive values are floored and formatted as "Forge NC".
 */
export function forgeLabel(celsius: number): string {
  const floored = Math.floor(celsius);

  if (floored <= 0) {
    return "Forge cold";
  }

  return `Forge ${floored}C`;
}
