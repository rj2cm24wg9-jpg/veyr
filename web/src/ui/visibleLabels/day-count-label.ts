/**
 * Visible HUD helper – day-count label, wire-ready.
 *
 * Formats a numeric day value into a display string such as "Day 5".
 * The raw value is floored and clamped to a minimum of 1.
 */

/**
 * Return a visible day-count label for the given day number.
 * The value is floored to an integer and clamped so it is never below 1.
 */
export function dayCountLabel(day: number): string {
  const floored = Math.floor(day);
  const clamped = Math.max(1, floored);
  return `Day ${clamped}`;
}
