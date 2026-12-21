/**
 * level-label.ts — Visible HUD helper, wire-ready.
 * Formats a numeric level into a display-ready label string.
 */

/**
 * Return a visible level label such as "Level 12".
 * The raw value is floored and clamped to a minimum of 1.
 */
export function levelLabel(level: number): string {
  const floored = Math.floor(level);
  const clamped = Math.max(1, floored);
  return `Level ${clamped}`;
}
