/**
 * Visible HUD helper for elm counts, wire-ready.
 * Formats a floored elm count into a human-readable label.
 */

export function elmLabel(count: number): string {
  const floored = Math.floor(count);

  if (floored <= 0) {
    return "No elms";
  }

  if (floored === 1) {
    return "1 elm";
  }

  return `${floored} elms`;
}
