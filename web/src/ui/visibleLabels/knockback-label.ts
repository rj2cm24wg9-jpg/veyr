/**
 * Visible HUD helper – knockback label, wire-ready.
 * Converts a raw knockback power value into a human-readable label
 * for display in the game UI.
 */

export function knockbackLabel(power: number): string {
  const floored = Math.floor(power);

  if (floored <= 0) {
    return "No knockback";
  }

  if (floored >= 5) {
    return "Heavy knockback";
  }

  return `Knockback ${floored}`;
}
