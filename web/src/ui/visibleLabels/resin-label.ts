/**
 * Visible HUD helper – resin label, wire-ready.
 * Formats a human-readable resin count for the on-screen display.
 */

/**
 * Return a display-friendly label for the given number of resin lumps.
 * The value is floored before formatting.
 */
export function resinLabel(lumps: number): string {
  const count = Math.floor(lumps);

  if (count <= 0) {
    return "No resin";
  }

  if (count === 1) {
    return "1 lump of resin";
  }

  return `${count} lumps of resin`;
}
