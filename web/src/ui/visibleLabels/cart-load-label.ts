/**
 * Visible HUD helper – cart load label, wire-ready.
 *
 * Formats the current / maximum cart load for on-screen display.
 */

/**
 * Build a human-readable cart-load string "Cart C/M".
 *
 * @param current - raw current load (floored, then clamped 0..max)
 * @param max     - raw maximum capacity (floored, at least 1)
 * @returns formatted label
 */
export function cartLoadLabel(current: number, max: number): string {
  const flooredMax = Math.max(1, Math.floor(max));
  const flooredCurrent = Math.floor(current);
  const clamped = Math.max(0, Math.min(flooredCurrent, flooredMax));

  return `Cart ${clamped}/${flooredMax}`;
}
