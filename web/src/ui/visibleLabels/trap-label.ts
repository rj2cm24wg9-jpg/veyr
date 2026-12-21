/**
 * Visible HUD helper – trap label, wire-ready.
 *
 * Returns a human-readable label describing how many traps
 * are currently set, suitable for on-screen display.
 */

export function trapLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No traps set";
  }

  if (n === 1) {
    return "1 trap set";
  }

  return `${n} traps set`;
}
