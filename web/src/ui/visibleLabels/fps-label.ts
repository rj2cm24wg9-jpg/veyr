/**
 * Visible HUD helper — frames-per-second label, wire-ready.
 * Formats a numeric FPS value for on-screen display.
 */

/** Format an FPS value as a floored, non-negative integer label. */
export function fpsLabel(fps: number): string {
  const clamped = Math.max(0, Math.floor(fps));
  return `${clamped} FPS`;
}
