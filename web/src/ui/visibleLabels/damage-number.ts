// Visible HUD helper – wire-ready combat and time-of-day labels.

/**
 * Format a damage value as a rounded integer string.
 * Negative and zero values clamp to "0". If `crit` is true, appends "!".
 */
export function formatDamageNumber(n: number, crit?: boolean): string {
  const clamped = n > 0 ? Math.ceil(n) : 0;
  return crit ? `${clamped}!` : `${clamped}`;
}

/**
 * Return a human-readable time-of-day label for the given hour (0–23).
 *   5–7   → Dawn
 *   8–17  → Day
 *   18–20 → Dusk
 *   else  → Night
 */
export function timeOfDayLabel(hour: number): string {
  if (hour >= 5 && hour <= 7) return "Dawn";
  if (hour >= 8 && hour <= 17) return "Day";
  if (hour >= 18 && hour <= 20) return "Dusk";
  return "Night";
}
