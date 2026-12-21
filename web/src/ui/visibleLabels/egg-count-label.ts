/**
 * egg-count-label.ts — Visible HUD helper, wire-ready.
 * Formats an egg count into a human-readable label for on-screen display.
 */

/**
 * Return a visible label describing the number of eggs.
 * The count is floored before formatting.
 */
export function eggCountLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No eggs";
  }

  if (n === 1) {
    return "1 egg";
  }

  return `${n} eggs`;
}
