/**
 * Visible HUD helper for rowan tree labels, wire-ready.
 * Formats a floored rowan count into a human-readable string.
 */

export function rowanLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No rowans";
  }

  if (n === 1) {
    return "1 rowan";
  }

  return `${n} rowans`;
}
