/**
 * lantern-label.ts — visible HUD helper, wire-ready.
 *
 * Produces a human-readable label describing the remaining
 * burn time of a lantern for the in-game heads-up display.
 */

/**
 * Return a display string for the lantern timer.
 *
 * @param seconds - remaining burn time in seconds
 * @returns "Lantern out" when expired, otherwise "Lantern Ns left"
 */
export function lanternLabel(seconds: number): string {
  if (seconds <= 0) {
    return "Lantern out";
  }

  const rounded = Math.ceil(seconds);
  return `Lantern ${rounded}s left`;
}
