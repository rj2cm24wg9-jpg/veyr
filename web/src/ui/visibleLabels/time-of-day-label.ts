// Visible HUD helper – time-of-day label, wire-ready.

/**
 * Return a human-readable time-of-day label for the given hour.
 * The hour is floored and wrapped modulo 24 before classification.
 */
export function timeOfDayLabel(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;

  if (h < 5) return "Midnight";
  if (h < 8) return "Dawn";
  if (h < 12) return "Morning";
  if (h < 17) return "Midday";
  if (h < 21) return "Dusk";
  return "Night";
}
