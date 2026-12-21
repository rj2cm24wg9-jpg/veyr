// Visible HUD helper – boss health label, wire-ready.

/**
 * Build a display string for a boss's current health.
 *
 * `current` is clamped to the range 0..max and the percentage is rounded
 * to the nearest integer.
 *
 * @returns e.g. `"Cookie — 450 / 900 (50%)"`
 */
export function bossHpLabel(name: string, current: number, max: number): string {
  const clamped = Math.max(0, Math.min(current, max));
  const percent = Math.round((clamped / max) * 100);
  return `${name} — ${clamped} / ${max} (${percent}%)`;
}
