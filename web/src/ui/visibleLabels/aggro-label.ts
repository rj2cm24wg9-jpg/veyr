/**
 * Visible HUD helper – aggro label, wire-ready.
 * Returns a human-readable string describing how many enemies
 * are currently hunting the player.
 */

/**
 * Build an aggro label from a raw enemy count.
 * The count is floored; values below 1 produce an empty string.
 */
export function aggroLabel(count: number): string {
  const n = Math.floor(count);

  if (n < 1) {
    return "";
  }

  if (n === 1) {
    return "1 enemy hunting you";
  }

  return `${n} enemies hunting you`;
}
