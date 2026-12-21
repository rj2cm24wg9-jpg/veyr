/**
 * banner-label.ts — visible HUD helper, wire-ready.
 * Produces a human-readable label for the current banner level.
 */

/**
 * Return a display label for the given banner level.
 * The level is floored to an integer. Values at or below zero
 * yield "No banner raised"; positive values yield "Banner level N".
 */
export function bannerLabel(level: number): string {
  const floored = Math.floor(level);

  if (floored <= 0) {
    return "No banner raised";
  }

  return `Banner level ${floored}`;
}
