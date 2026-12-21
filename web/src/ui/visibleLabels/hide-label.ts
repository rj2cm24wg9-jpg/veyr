/**
 * Visible HUD helper, wire-ready.
 * Formats a hide count into a human-readable label.
 */

export function hideLabel(count: number): string {
  const floored = Math.floor(count);

  if (floored <= 0) {
    return "No hides";
  }

  if (floored === 1) {
    return "1 hide";
  }

  return `${floored} hides`;
}
