/**
 * Visible HUD helper for hazelnut counts, wire-ready.
 * Returns a human-readable label for the given number of visible hazelnuts.
 */

export function hazelnutLabel(count: number): string {
  const floored = Math.floor(count);

  if (floored <= 0) {
    return "No hazelnuts";
  }

  if (floored === 1) {
    return "1 hazelnut";
  }

  return `${floored} hazelnuts`;
}
