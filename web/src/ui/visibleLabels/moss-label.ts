/**
 * Visible HUD helper — moss label, wire-ready.
 * Formats a human-readable moss-clump count for the visible overlay.
 */

/**
 * Return a display label for the given number of moss clumps.
 * The input is floored to an integer before formatting.
 */
export function mossLabel(clumps: number): string {
  const n = Math.floor(clumps);

  if (n <= 0) {
    return "No moss";
  }

  if (n === 1) {
    return "1 clump of moss";
  }

  return `${n} clumps of moss`;
}
