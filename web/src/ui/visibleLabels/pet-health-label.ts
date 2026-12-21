/**
 * Visible HUD helper for companion health display, wire-ready.
 * Formats the pet's current health into a human-readable label
 * suitable for on-screen rendering.
 */

/**
 * Return a visible companion health label.
 * If current health is at or below zero, returns "Companion down".
 * Otherwise returns "Companion N%" where N is the floored percentage
 * clamped to a maximum of 100.
 */
export function petHealthLabel(current: number, max: number): string {
  if (current <= 0) {
    return "Companion down";
  }

  const raw = (current / max) * 100;
  const clamped = Math.min(raw, 100);
  const percent = Math.floor(clamped);

  return `Companion ${percent}%`;
}
