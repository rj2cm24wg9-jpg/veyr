/**
 * Visible HUD helper – bark strip label, wire-ready.
 * Formats a human-readable label for the number of bark strips.
 */

export function barkLabel(strips: number): string {
  const n = Math.floor(strips);

  if (n <= 0) {
    return "No bark";
  }

  if (n === 1) {
    return "1 strip of bark";
  }

  return `${n} strips of bark`;
}
