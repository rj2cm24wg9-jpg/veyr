/**
 * cheese-label.ts — visible HUD helper, wire-ready.
 * Produces a human-readable cheese-wheel count for the visible label layer.
 */

/**
 * Return a display-friendly label for the given number of cheese wheels.
 * The input is floored to an integer before evaluation.
 */
export function cheeseLabel(wheels: number): string {
  const count = Math.floor(wheels);

  if (count <= 0) {
    return "No cheese";
  }

  if (count === 1) {
    return "1 wheel of cheese";
  }

  return `${count} wheels of cheese`;
}
