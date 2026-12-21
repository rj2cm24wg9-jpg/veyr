// Visible HUD helper – carry-weight label, wire-ready.

/** Clamp `v` into the range [lo, hi]. */
function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Format the player's carry-weight for the HUD.
 * Current is clamped to [0, max]; if max <= 0 everything resolves to zero.
 * Returns e.g. "42.3 / 80 kg".
 */
export function carryWeightLabel(current: number, max: number): string {
  if (max <= 0) {
    return "0.0 / 0 kg";
  }
  const clamped = clamp(current, 0, max);
  return `${clamped.toFixed(1)} / ${max} kg`;
}

/**
 * Fraction of carry-weight used, clamped to [0, 1].
 * Returns 0 when max <= 0.
 */
export function carryWeightFraction(current: number, max: number): number {
  if (max <= 0) {
    return 0;
  }
  return clamp(current / max, 0, 1);
}
