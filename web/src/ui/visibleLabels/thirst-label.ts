/**
 * Visible HUD helper for thirst status, wire-ready.
 * Returns a human-readable label describing the player's current thirst level.
 */

export function thirstLabel(current: number, max: number): string {
  if (max <= 0 || current >= max) {
    return "Thirst quenched";
  }

  if (current <= 0) {
    return "Parched";
  }

  const percent = Math.floor((current / max) * 100);

  if (percent <= 20) {
    return "Thirst low";
  }

  return `Thirst ${percent}%`;
}
