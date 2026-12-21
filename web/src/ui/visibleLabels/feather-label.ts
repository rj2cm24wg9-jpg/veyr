/**
 * Visible HUD helper, wire-ready.
 * Produces a human-readable label for a feather count.
 */

export function featherLabel(count: number): string {
  const floored = Math.floor(count);

  if (floored <= 0) {
    return "No feathers";
  }

  if (floored === 1) {
    return "1 feather";
  }

  return `${floored} feathers`;
}
