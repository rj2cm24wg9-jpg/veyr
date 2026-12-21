/**
 * Visible HUD helper – plank count label, wire-ready.
 * Returns a human-readable string describing the number of visible planks.
 */

export function plankLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No planks";
  }

  if (n === 1) {
    return "1 plank";
  }

  return `${n} planks`;
}
