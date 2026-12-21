/**
 * bone-label.ts — Visible HUD helper, wire-ready.
 * Produces a human-readable label for the number of visible bones.
 */

/**
 * Return a display label for the given bone count.
 * The count is floored; values at or below zero yield "No bones".
 */
export function boneLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No bones";
  }

  if (n === 1) {
    return "1 bone";
  }

  return `${n} bones`;
}
