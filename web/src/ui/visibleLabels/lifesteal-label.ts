/**
 * Visible HUD helper – lifesteal label, wire-ready.
 *
 * Converts a lifesteal fraction into a human-readable HUD string.
 */

export function lifestealLabel(fraction: number): string {
  if (fraction <= 0) {
    return "No lifesteal";
  }

  const clamped = Math.min(fraction, 1);
  const percent = Math.floor(clamped * 100);

  return `Lifesteal ${percent}%`;
}
