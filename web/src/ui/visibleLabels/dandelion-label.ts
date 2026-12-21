/**
 * dandelion-label.ts — visible HUD helper, wire-ready.
 * Produces a human-readable label for the number of visible dandelions.
 */

/**
 * Return a formatted dandelion count string.
 * The raw count is floored before labelling.
 */
export function dandelionLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No dandelions";
  }

  if (n === 1) {
    return "1 dandelion";
  }

  return `${n} dandelions`;
}
