/**
 * Visible HUD helper – roof health label, wire-ready.
 * Returns a human-readable string describing current roof condition.
 */

/**
 * Format roof health as a visible label.
 * @param percent - raw health value; clamped to 0..100 and floored.
 * @returns "Roof leaking" when 0, otherwise "Roof N%".
 */
export function roofHealthLabel(percent: number): string {
  const clamped = Math.max(0, Math.min(100, percent));
  const floored = Math.floor(clamped);

  if (floored === 0) {
    return "Roof leaking";
  }

  return `Roof ${floored}%`;
}
