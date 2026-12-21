/**
 * Visible HUD helper – bramble count label, wire-ready.
 * Formats a floored bramble count into a human-readable string
 * for on-screen display.
 */

export function brambleLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No brambles";
  }

  if (n === 1) {
    return "1 bramble";
  }

  return `${n} brambles`;
}
