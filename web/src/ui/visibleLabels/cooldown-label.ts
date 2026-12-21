/**
 * Visible HUD helper – formats a cooldown duration for display, wire-ready.
 */

export function cooldownLabel(seconds: number): string {
  if (seconds <= 0) {
    return "Ready";
  }

  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  }

  const totalSeconds = Math.floor(seconds);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}
