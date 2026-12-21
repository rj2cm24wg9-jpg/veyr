// Visible HUD helper, wire-ready.

/**
 * Returns a human-readable visibility label for the given
 * distance in metres.
 */
export function visibilityLabel(metres: number): string {
  if (metres < 10) {
    return "Blind";
  }
  if (metres < 50) {
    return "Poor visibility";
  }
  if (metres < 100) {
    return "Hazy";
  }
  return "Clear";
}
