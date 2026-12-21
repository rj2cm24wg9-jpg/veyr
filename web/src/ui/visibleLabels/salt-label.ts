/**
 * Visible HUD helper – salt label, wire-ready.
 * Converts a pinch count into a human-readable salt description.
 */

/**
 * Return a display-ready salt label for the given pinch count.
 * The value is floored; zero or negative yields "No salt".
 */
export function saltLabel(pinches: number): string {
  const n = Math.floor(pinches);

  if (n <= 0) {
    return "No salt";
  }

  if (n === 1) {
    return "1 pinch of salt";
  }

  return `${n} pinches of salt`;
}
