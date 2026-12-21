// Visible HUD helper – sleep status label, wire-ready.

/**
 * Returns a human-readable sleep label for the given value.
 * Input is clamped to the 0–100 range before evaluation.
 *
 * Thresholds:
 *   75+  → Rested
 *   40+  → Tired
 *   15+  → Weary
 *   <15  → Exhausted
 */
export function sleepLabel(value: number): string {
  const clamped = Math.max(0, Math.min(100, value));

  if (clamped >= 75) return "Rested";
  if (clamped >= 40) return "Tired";
  if (clamped >= 15) return "Weary";
  return "Exhausted";
}
