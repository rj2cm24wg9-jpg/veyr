/**
 * Visible HUD helper – boat health label, wire-ready.
 * Returns a human-readable string for the current boat health percentage.
 */

/**
 * Produce a visible boat-health label from a raw percent value.
 * The value is clamped to 0..100 and floored to an integer.
 * Zero means the boat is wrecked; otherwise "Boat N%".
 */
export function boatHealthLabel(rawPercent: number): string {
  const clamped = Math.max(0, Math.min(100, rawPercent));
  const floored = Math.floor(clamped);

  if (floored === 0) {
    return "Boat wrecked";
  }

  return `Boat ${floored}%`;
}
