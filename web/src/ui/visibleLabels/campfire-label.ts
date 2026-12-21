/**
 * Visible HUD helper – campfire time-remaining label, wire-ready.
 *
 * Formats the seconds remaining on a campfire into a short
 * human-readable string for the in-game overlay.
 */

/**
 * Return a visible campfire label.
 * At or below 0 the fire is out; otherwise show floored seconds left.
 */
export function campfireLabel(seconds: number): string {
  if (seconds <= 0) {
    return "Campfire out";
  }
  return `Campfire ${Math.floor(seconds)}s left`;
}
